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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const syncAudioCtxRef = useRef<AudioContext | null>(null);
  const syncBufferCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const syncSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const nextPcmTimeRef = useRef<number>(0);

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
  }, [recalibrateSync]);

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

  const stopScheduledTrack = useCallback(() => {
    if (syncSourceRef.current) {
      try {
        syncSourceRef.current.stop();
        syncSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      syncSourceRef.current = null;
    }
  }, []);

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
        syncAudioCtxRef.current?.resume().catch(() => {});
        nextPcmTimeRef.current = 0;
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
      // Sin tono grave de 110Hz: espera en silencio la señal real de /dj/emitir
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

  const stopDjReceiver = useCallback(() => {
    if (djChannelRef.current) {
      supabase.removeChannel(djChannelRef.current);
      djChannelRef.current = null;
    }
    stopScheduledTrack();
    nextPcmTimeRef.current = 0;
    setDjLive(false);
  }, [supabase, stopScheduledTrack]);

  // Receptor PCM16 en tiempo real desde /dj/emitir (funciona en iOS Safari, Android Chrome y PC)
  useEffect(() => {
    if (!enPista) {
      stopDjReceiver();
      return;
    }

    const ch = supabase.channel('eko-dj-live');

    ch.on('broadcast', { event: 'pcm-chunk' }, ({ payload }) => {
      if (!enPistaRef.current || !payload?.b64) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!syncAudioCtxRef.current) {
          syncAudioCtxRef.current = new AudioCtx();
        }
        const ctx = syncAudioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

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
        const targetJitter = Math.max(0.06, 0.14 - nudgeSec);

        // Si se quedó atrás o se acumuló demasiado buffer, re-ancla suavemente al borde en vivo
        if (nextPcmTimeRef.current < now + 0.02 || nextPcmTimeRef.current > now + 0.65) {
          nextPcmTimeRef.current = now + targetJitter;
        }

        src.start(nextPcmTimeRef.current);
        nextPcmTimeRef.current += buf.duration;

        setDjLive(true);
        setAudioStatus('EN_VIVO');
      } catch {
        // ignora paquete corrupto
      }
    });

    ch.on('broadcast', { event: 'sync-play-at' }, async ({ payload }) => {
      if (!enPistaRef.current || !payload?.audioUrl || !payload?.startAtServerMs) return;
      try {
        stopScheduledTrack();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!syncAudioCtxRef.current) {
          syncAudioCtxRef.current = new AudioCtx();
        }
        const ctx = syncAudioCtxRef.current;
        await ctx.resume();

        const url = String(payload.audioUrl);
        let buf = syncBufferCacheRef.current.get(url);
        if (!buf) {
          const res = await fetch(url, { cache: 'force-cache' });
          if (!res.ok) return;
          buf = await ctx.decodeAudioData(await res.arrayBuffer());
          syncBufferCacheRef.current.set(url, buf);
        }

        const outLatency = getAudioOutputLatencySec(ctx);
        setBtLatencyMs(Math.round(outLatency * 1000));
        const nowServer = getServerNow(syncRefs.current.clockOffsetMs);
        const mediaOffsetSec = Number(payload.mediaOffsetSec || 0);
        const nudgeSec = syncRefs.current.manualNudgeMs / 1000;
        const delaySec = (Number(payload.startAtServerMs) - nowServer) / 1000 - outLatency - nudgeSec;

        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        syncSourceRef.current = src;

        if (delaySec >= 0) {
          src.start(ctx.currentTime + delaySec, Math.max(0, Math.min(buf.duration - 0.05, mediaOffsetSec)));
        } else {
          const elapsed = mediaOffsetSec + Math.abs(delaySec);
          if (elapsed < buf.duration) {
            src.start(0, elapsed);
          }
        }
        setDjLive(true);
        setAudioStatus('EN_VIVO');
      } catch {
        // ignore
      }
    });

    ch.on('broadcast', { event: 'sync-pause' }, () => {
      stopScheduledTrack();
    });

    ch.on('broadcast', { event: 'dj-stop' }, () => {
      stopScheduledTrack();
      nextPcmTimeRef.current = 0;
      setDjLive(false);
      setAudioStatus('CONECTANDO');
    });

    ch.subscribe();
    djChannelRef.current = ch;

    return () => {
      stopDjReceiver();
    };
  }, [enPista, supabase, stopDjReceiver, stopScheduledTrack]);

  const toggleAudio = useCallback(async () => {
    if (enPista) {
      if (startedAtRef.current) {
        unsyncedDeltaRef.current += Math.floor((Date.now() - startedAtRef.current) / 1000);
        startedAtRef.current = null;
      }
      setEnPista(false);
      setAudioStatus('INACTIVO');
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      audioRef.current?.pause();
      stopScheduledTrack();
      nextPcmTimeRef.current = 0;
      await flushProgress();
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!syncAudioCtxRef.current) {
        syncAudioCtxRef.current = new AudioCtx();
      }
      await syncAudioCtxRef.current.resume();
      setBtLatencyMs(Math.round(getAudioOutputLatencySec(syncAudioCtxRef.current) * 1000));
    } catch {
      // ignore
    }

    setEnPista(true);
    startedAtRef.current = Date.now();
    await startStream();

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'EKO · Pista en vivo',
        artist: 'D3KO Club',
        album: 'Modo Enfoque',
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (enPistaRef.current) toggleAudio();
      });
    }
  }, [enPista, stopScheduledTrack, flushProgress, startStream]);

  const forzarReconexion = useCallback(async () => {
    setReconexiones((r) => r + 1);
    nextPcmTimeRef.current = 0;
    await recalibrateSync();
    await startStream();
    alignLiveEdge();
  }, [recalibrateSync, startStream, alignLiveEdge]);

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

      {children}

      {enPista && pathname !== '/eko' && (
        <div className="fixed bottom-24 md:bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#C9F72D]/60 bg-black/95 px-4 py-2 text-xs text-[#EBF1FF] shadow-lg backdrop-blur">
          <Headphones className="h-4 w-4 text-[#C9F72D]" />
          <span className="font-bold text-[#C9F72D]">EKO {mm}:{ss}</span>
          <span className="text-[10px] text-[#EBF1FF]/60">{djLive ? 'DJ EN VIVO' : audioStatus}</span>
          <button
            type="button"
            onClick={toggleAudio}
            className="rounded-full bg-white/10 p-1.5 hover:bg-white/20"
            title="Pausar EKO"
          >
            {enPista ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
          <Link
            href="/eko"
            className="rounded-full bg-[#C9F72D] px-2.5 py-1 text-[10px] font-bold text-black"
          >
            Volver
          </Link>
        </div>
      )}
    </EkoContext.Provider>
  );
}
