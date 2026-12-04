'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import {
  calibrateEkoClock,
  computeSyncPlaybackRate,
  getAudioOutputLatencySec,
  getServerNow,
} from '@/lib/eko-sync';
import { Headphones, Pause, Play } from 'lucide-react';

export type AudioStatus =
  | 'INACTIVO'
  | 'CONECTANDO'
  | 'EN_VIVO'
  | 'RECONECTANDO'
  | 'MODO_PRUEBA'
  | 'ERROR';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

// WAV de 8 segundos con dither inaudible (-84 dB, no ceros puros) para que iOS/Android mantengan viva la sesión al bloquear pantalla
function createKeepAliveWavBlobUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate * 8;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  for (let i = 0; i < numSamples; i++) {
    view.setInt16(44 + i * 2, i % 2 === 0 ? 2 : -2, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

interface EkoContextValue {
  eventoId: string | null;
  streamUrl: string | null;
  minutosPorTicket: number;
  enPista: boolean;
  audioStatus: AudioStatus;
  audioError: string | null;
  reconexiones: number;
  segundosTotales: number;
  tickets: number;
  syncRttMs: number;
  btLatencyMs: number;
  manualNudgeMs: number;
  transportKind: 'ESPERA' | 'WEBRTC' | 'PCM' | 'STREAM';
  iceState: string;
  toggleAudio: () => Promise<void>;
  forzarReconexion: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setTicketsLocal: (n: number) => void;
  adjustSyncNudge: (deltaMs: number) => void;
  resetSyncNudge: () => void;
  recalibrateSync: () => Promise<void>;
}

const EkoContext = createContext<EkoContextValue | null>(null);

export function useEkoAudio() {
  const ctx = useContext(EkoContext);
  if (!ctx) throw new Error('useEkoAudio debe usarse dentro de EkoAudioProvider');
  return ctx;
}

function base64ToFloat32(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  const fade = Math.min(96, Math.floor(float32.length / 8));
  for (let i = 0; i < fade; i++) {
    const g = i / fade;
    float32[i] *= g;
    float32[float32.length - 1 - i] *= g;
  }
  return float32;
}

export function EkoAudioProvider({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const pathname = usePathname();

  const [eventoId, setEventoId] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [minutosPorTicket, setMinutosPorTicket] = useState<number>(15);
  const [enPista, setEnPista] = useState(false);
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('INACTIVO');
  const [audioError, setAudioError] = useState<string | null>(null);
  const [reconexiones, setReconexiones] = useState(0);
  const [segundosBase, setSegundosBase] = useState(0);
  const [segundosPendientes, setSegundosPendientes] = useState(0);
  const [tickets, setTickets] = useState(0);

  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [syncRttMs, setSyncRttMs] = useState(0);
  const [btLatencyMs, setBtLatencyMs] = useState(0);
  const [manualNudgeMs, setManualNudgeMs] = useState(0);
  const [transportKind, setTransportKind] = useState<'ESPERA' | 'WEBRTC' | 'PCM' | 'STREAM'>('ESPERA');
  const [iceState, setIceState] = useState<string>('idle');

  const [listenerId] = useState(() => `ls-${Math.random().toString(36).slice(2, 9)}`);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rtcAudioRef = useRef<HTMLAudioElement | null>(null);
  const keepAliveAudioRef = useRef<HTMLAudioElement | null>(null);
  const silentUrlRef = useRef<string | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const rtcConnectedRef = useRef<boolean>(false);
  const [rtcActive, setRtcActive] = useState(false);

  const syncAudioCtxRef = useRef<AudioContext | null>(null);
  const nextPcmTimeRef = useRef<number>(0);
  const lastSeqRef = useRef<number>(0);
  const ignorePacketsUntilRef = useRef<number>(0);

  const startedAtRef = useRef<number | null>(null);
  const unsyncedDeltaRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enPistaRef = useRef(false);
  enPistaRef.current = enPista;
  const djChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [djLive, setDjLive] = useState(false);

  const syncRefs = useRef({ clockOffsetMs, btLatencyMs, manualNudgeMs });
  syncRefs.current = { clockOffsetMs, btLatencyMs, manualNudgeMs };

  const recalibrateSync = useCallback(async () => {
    const cal = await calibrateEkoClock(5);
    setClockOffsetMs(cal.offsetMs);
    setSyncRttMs(cal.rttMs);
    if (syncAudioCtxRef.current) {
      setBtLatencyMs(Math.round(getAudioOutputLatencySec(syncAudioCtxRef.current) * 1000));
    }
  }, []);

  useEffect(() => {
    recalibrateSync();
    return () => {
      if (silentUrlRef.current) URL.revokeObjectURL(silentUrlRef.current);
    };
  }, [recalibrateSync]);

  const startKeepAliveAnchor = useCallback(async () => {
    if (!keepAliveAudioRef.current) return;
    try {
      if (!silentUrlRef.current) {
        silentUrlRef.current = createKeepAliveWavBlobUrl();
      }
      const el = keepAliveAudioRef.current;
      el.src = silentUrlRef.current;
      el.loop = true;
      el.volume = 0.05;
      el.muted = false;
      await el.play().catch(() => {});
    } catch {
      // ignore
    }
  }, []);

  const stopKeepAliveAnchor = useCallback(() => {
    keepAliveAudioRef.current?.pause();
  }, []);

  const alignLiveEdge = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audio.paused || audio.buffered.length === 0) return;
    const liveEnd = audio.buffered.end(audio.buffered.length - 1);
    const btSec = syncRefs.current.btLatencyMs / 1000;
    const nudgeSec = syncRefs.current.manualNudgeMs / 1000;
    const targetTime = Math.max(0, liveEnd - 0.18 + btSec + nudgeSec);
    const driftSec = targetTime - audio.currentTime;

    if (Math.abs(driftSec) > 0.38) {
      audio.currentTime = Math.min(liveEnd - 0.04, targetTime);
      audio.playbackRate = 1.0;
    } else {
      audio.playbackRate = computeSyncPlaybackRate(driftSec);
    }
  }, []);

  const adjustSyncNudge = useCallback(
    (deltaMs: number) => {
      setManualNudgeMs((prev) => {
        const next = Math.max(-400, Math.min(400, prev + deltaMs));
        syncRefs.current.manualNudgeMs = next;
        return next;
      });
      alignLiveEdge();
    },
    [alignLiveEdge]
  );

  const resetSyncNudge = useCallback(() => {
    setManualNudgeMs(0);
    syncRefs.current.manualNudgeMs = 0;
    alignLiveEdge();
  }, [alignLiveEdge]);

  const refreshSession = useCallback(async () => {
    const { data: ev } = await supabase
      .from('eventos')
      .select('id, eko_stream_url, eko_minutos_por_ticket')
      .eq('estado', 'ACTIVO')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ev) return;
    setEventoId(ev.id);
    setStreamUrl(ev.eko_stream_url || null);
    setMinutosPorTicket(ev.eko_minutos_por_ticket || 15);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: ses } = await supabase.rpc('obtener_o_crear_eko_sesion', {
      p_evento_id: ev.id,
    });
    if (ses) {
      const s = ses as { tiempo_enfoque_seg: number; tickets_ruleta: number };
      setSegundosBase(s.tiempo_enfoque_seg || 0);
      setTickets(s.tickets_ruleta || 0);
    }
  }, [supabase]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const flushProgress = useCallback(async () => {
    if (!eventoId) return;
    let delta = unsyncedDeltaRef.current;
    if (enPistaRef.current && startedAtRef.current) {
      const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
      if (elapsed > 0) {
        delta += elapsed;
        startedAtRef.current = Date.now();
      }
    }
    if (delta <= 0) return;
    unsyncedDeltaRef.current = 0;

    const { data, error } = await supabase.rpc('registrar_progreso_eko', {
      p_evento_id: eventoId,
      p_segundos_delta: delta,
    });
    if (!error && data) {
      const res = data as { tiempo_enfoque_seg: number; tickets_ruleta: number };
      setSegundosBase(res.tiempo_enfoque_seg);
      setSegundosPendientes(0);
      setTickets(res.tickets_ruleta);
    }
  }, [eventoId, supabase]);

  useEffect(() => {
    if (!enPista) return;
    const tick = setInterval(() => {
      if (startedAtRef.current) {
        const diff = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSegundosPendientes(unsyncedDeltaRef.current + diff);
      }
    }, 1000);

    const sync = setInterval(() => {
      flushProgress();
    }, 30000);

    const onVis = () => {
      if (document.visibilityState === 'visible' && startedAtRef.current) {
        const diff = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setSegundosPendientes(unsyncedDeltaRef.current + diff);
        ignorePacketsUntilRef.current = Date.now() + 350;
        nextPcmTimeRef.current = 0;
        lastSeqRef.current = 0;
        if (rtcAudioRef.current && rtcAudioRef.current.srcObject && rtcAudioRef.current.paused) {
          rtcAudioRef.current.play().catch(() => {});
        }
        alignLiveEdge();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(tick);
      clearInterval(sync);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enPista, flushProgress, alignLiveEdge]);

  const startStream = useCallback(async () => {
    setAudioError(null);
    if (!streamUrl) {
      setAudioStatus('CONECTANDO');
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    setAudioStatus('CONECTANDO');
    audio.volume = 1;
    audio.muted = false;
    audio.src = streamUrl;
    audio.load();
    try {
      await audio.play();
      setTransportKind('STREAM');
      setAudioStatus('EN_VIVO');
    } catch (err: unknown) {
      setAudioStatus('ERROR');
      setAudioError(
        err instanceof Error ? err.message : 'El navegador bloqueó el audio. Toca de nuevo.'
      );
    }
  }, [streamUrl]);

  const scheduleReconnect = useCallback(() => {
    if (!enPistaRef.current || !streamUrl) return;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    setAudioStatus('RECONECTANDO');
    setReconexiones((r) => r + 1);
    reconnectTimerRef.current = setTimeout(() => {
      if (enPistaRef.current) {
        startStream();
      }
    }, 2500);
  }, [streamUrl, startStream]);

  const closeRtc = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (rtcAudioRef.current) {
      rtcAudioRef.current.pause();
      rtcAudioRef.current.srcObject = null;
    }
    rtcConnectedRef.current = false;
    setRtcActive(false);
    setIceState('closed');
  }, []);

  const stopDjReceiver = useCallback(() => {
    if (djChannelRef.current) {
      djChannelRef.current.send({
        type: 'broadcast',
        event: 'rtc-leave',
        payload: { listenerId },
      });
      supabase.removeChannel(djChannelRef.current);
      djChannelRef.current = null;
    }
    closeRtc();
    nextPcmTimeRef.current = 0;
    lastSeqRef.current = 0;
    setDjLive(false);
    setTransportKind('ESPERA');
  }, [supabase, listenerId, closeRtc]);

  useEffect(() => {
    if (!enPista) {
      stopDjReceiver();
      return;
    }

    const ch = supabase.channel('eko-dj-live', { config: { broadcast: { self: false } } });

    const requestRtc = () => {
      setIceState('requesting');
      ch.send({
        type: 'broadcast',
        event: 'rtc-join',
        payload: { listenerId },
      });
    };

    ch.on('broadcast', { event: 'dj-online' }, () => {
      if (enPistaRef.current) requestRtc();
    });

    ch.on('broadcast', { event: 'rtc-offer' }, async ({ payload }) => {
      if (!enPistaRef.current || payload?.listenerId !== listenerId || !payload?.sdp) return;
      closeRtc();

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;
      setIceState('negotiating');

      pc.ontrack = (ev) => {
        const stream = ev.streams[0] || new MediaStream([ev.track]);
        if (rtcAudioRef.current) {
          rtcAudioRef.current.srcObject = stream;
          rtcAudioRef.current.volume = 1;
          rtcAudioRef.current.muted = false;
          rtcAudioRef.current
            .play()
            .then(() => {
              rtcConnectedRef.current = true;
              setRtcActive(true);
              setDjLive(true);
              setTransportKind('WEBRTC');
              setAudioStatus('EN_VIVO');
            })
            .catch(() => {
              setAudioError('Toca Play en el reproductor incrustado abajo para iniciar el audio.');
            });
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          ch.send({
            type: 'broadcast',
            event: 'rtc-ice',
            payload: { listenerId, from: 'listener', candidate: ev.candidate.toJSON() },
          });
        }
      };

      pc.oniceconnectionstatechange = () => {
        setIceState(pc.iceConnectionState);
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          rtcConnectedRef.current = true;
          setRtcActive(true);
          setDjLive(true);
          setTransportKind('WEBRTC');
          setAudioStatus('EN_VIVO');
        } else if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          rtcConnectedRef.current = false;
          setRtcActive(false);
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await ch.send({
          type: 'broadcast',
          event: 'rtc-answer',
          payload: { listenerId, sdp: pc.localDescription },
        });
      } catch {
        closeRtc();
      }
    });

    ch.on('broadcast', { event: 'rtc-ice' }, async ({ payload }) => {
      if (payload?.from !== 'dj' || payload?.listenerId !== listenerId || !payload?.candidate) return;
      try {
        await pcRef.current?.addIceCandidate(new RTCIceCandidate(payload.candidate));
      } catch {
        // ignore
      }
    });

    ch.on('broadcast', { event: 'pcm-chunk' }, ({ payload }) => {
      if (!enPistaRef.current || rtcConnectedRef.current || !payload?.b64) return;
      if (Date.now() < ignorePacketsUntilRef.current) return;

      if (typeof payload.serverTs === 'number') {
        const ageMs = getServerNow(syncRefs.current.clockOffsetMs) - payload.serverTs;
        if (ageMs > 1400) return;
      }

      const seq = Number(payload.seq || 0);
      if (seq > 0 && lastSeqRef.current > 0 && seq <= lastSeqRef.current) {
        if (lastSeqRef.current - seq < 50) return;
      }
      if (seq > 0) lastSeqRef.current = seq;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!syncAudioCtxRef.current) {
          syncAudioCtxRef.current = new AudioCtx();
        }
        const ctx = syncAudioCtxRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});

        const sr = Number(payload.sr || 24000);
        const samples = base64ToFloat32(String(payload.b64));
        if (samples.length === 0) return;

        const buf = ctx.createBuffer(1, samples.length, sr);
        buf.getChannelData(0).set(samples);

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);

        const now = ctx.currentTime;
        const nudgeSec = syncRefs.current.manualNudgeMs / 1000;
        const targetJitter = Math.max(0.25, 0.45 - nudgeSec);

        if (nextPcmTimeRef.current < now + 0.03 || nextPcmTimeRef.current > now + 1.35) {
          nextPcmTimeRef.current = now + targetJitter;
        }

        src.start(nextPcmTimeRef.current);
        nextPcmTimeRef.current += buf.duration;

        setDjLive(true);
        setTransportKind('PCM');
        setAudioStatus('EN_VIVO');
      } catch {
        // ignore
      }
    });

    ch.on('broadcast', { event: 'dj-stop' }, () => {
      closeRtc();
      nextPcmTimeRef.current = 0;
      lastSeqRef.current = 0;
      setDjLive(false);
      setTransportKind('ESPERA');
      setAudioStatus('CONECTANDO');
    });

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        requestRtc();
      }
    });
    djChannelRef.current = ch;

    return () => {
      stopDjReceiver();
    };
  }, [enPista, supabase, listenerId, closeRtc, stopDjReceiver]);

  const toggleAudio = useCallback(async () => {
    if (enPista) {
      if (startedAtRef.current) {
        unsyncedDeltaRef.current += Math.floor((Date.now() - startedAtRef.current) / 1000);
        startedAtRef.current = null;
      }
      setEnPista(false);
      setAudioStatus('INACTIVO');
      setTransportKind('ESPERA');
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      audioRef.current?.pause();
      stopKeepAliveAnchor();
      closeRtc();
      nextPcmTimeRef.current = 0;
      lastSeqRef.current = 0;
      await flushProgress();
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!syncAudioCtxRef.current) {
        syncAudioCtxRef.current = new AudioCtx();
      }
      await syncAudioCtxRef.current.resume();
      setBtLatencyMs(Math.round(getAudioOutputLatencySec(syncAudioCtxRef.current) * 1000));
    } catch {
      // ignore
    }

    await startKeepAliveAnchor();
    if (rtcAudioRef.current) {
      rtcAudioRef.current.volume = 1;
      rtcAudioRef.current.muted = false;
    }

    ignorePacketsUntilRef.current = 0;
    nextPcmTimeRef.current = 0;
    lastSeqRef.current = 0;

    setEnPista(true);
    startedAtRef.current = Date.now();
    await startStream();

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'EKO · Cabina en vivo',
        artist: 'D3KO Club',
        album: 'Audio en vivo',
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('play', () => {
        rtcAudioRef.current?.play().catch(() => {});
        keepAliveAudioRef.current?.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (enPistaRef.current) toggleAudio();
      });
    }
  }, [enPista, stopKeepAliveAnchor, closeRtc, flushProgress, startKeepAliveAnchor, startStream]);

  const forzarReconexion = useCallback(async () => {
    setReconexiones((r) => r + 1);
    ignorePacketsUntilRef.current = Date.now() + 250;
    nextPcmTimeRef.current = 0;
    lastSeqRef.current = 0;
    await recalibrateSync();
    await startKeepAliveAnchor();
    djChannelRef.current?.send({
      type: 'broadcast',
      event: 'rtc-join',
      payload: { listenerId },
    });
    await startStream();
    alignLiveEdge();
  }, [recalibrateSync, startKeepAliveAnchor, listenerId, startStream, alignLiveEdge]);

  const segundosTotales = segundosBase + segundosPendientes;
  const mm = String(Math.floor(segundosTotales / 60)).padStart(2, '0');
  const ss = String(segundosTotales % 60).padStart(2, '0');

  return (
    <EkoContext.Provider
      value={{
        eventoId,
        streamUrl,
        minutosPorTicket,
        enPista,
        audioStatus,
        audioError,
        reconexiones,
        segundosTotales,
        tickets,
        syncRttMs,
        btLatencyMs,
        manualNudgeMs,
        transportKind,
        iceState,
        toggleAudio,
        forzarReconexion,
        refreshSession,
        setTicketsLocal: setTickets,
        adjustSyncNudge,
        resetSyncNudge,
        recalibrateSync,
      }}
    >
      <audio
        ref={audioRef}
        playsInline
        preload="none"
        onPlaying={() => {
          setAudioStatus('EN_VIVO');
          alignLiveEdge();
        }}
        onWaiting={() => enPistaRef.current && setAudioStatus('RECONECTANDO')}
        onStalled={scheduleReconnect}
        onError={scheduleReconnect}
        className="hidden"
      />
      {/* Ancla WAV con dither inaudible para mantener viva la sesión de audio del OS al bloquear pantalla */}
      <audio ref={keepAliveAudioRef} playsInline loop style={{ position: 'fixed', width: 1, height: 1, opacity: 0.001, pointerEvents: 'none' }} />

      {children}

      {/* Reproductor WebRTC nativo incrustado y visible (NO display:none) para que iOS/Android mantengan audio al bloquear pantalla */}
      <div
        className={
          enPista
            ? 'fixed bottom-24 md:bottom-5 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border border-[#C9F72D]/60 bg-black/95 px-4 py-2.5 text-xs text-[#EBF1FF] shadow-lg backdrop-blur w-[min(92vw,360px)]'
            : 'fixed -top-40 left-0 opacity-0 pointer-events-none'
        }
      >
        <div className="flex w-full items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Headphones className="h-4 w-4 text-[#C9F72D]" />
            <span className="font-bold text-[#C9F72D]">EKO {mm}:{ss}</span>
            <span className="text-[10px] text-[#EBF1FF]/70">
              {rtcActive ? 'WEBRTC · LLAMADA' : djLive ? 'PCM RESPALDO' : audioStatus}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleAudio}
              className="rounded-full bg-white/10 p-1.5 hover:bg-white/20"
              title="Pausar EKO"
            >
              {enPista ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            {pathname !== '/eko' && (
              <Link
                href="/eko"
                className="rounded-full bg-[#C9F72D] px-2.5 py-1 text-[10px] font-bold text-black"
              >
                Volver
              </Link>
            )}
          </div>
        </div>
        <audio
          ref={rtcAudioRef}
          controls
          playsInline
          autoPlay
          className="h-8 w-full"
        />
      </div>
    </EkoContext.Provider>
  );
}
