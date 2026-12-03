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
  toggleAudio: () => Promise<void>;
  forzarReconexion: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setTicketsLocal: (n: number) => void;
}

const EkoContext = createContext<EkoContextValue | null>(null);

export function useEkoAudio() {
  const ctx = useContext(EkoContext);
  if (!ctx) throw new Error('useEkoAudio debe usarse dentro de EkoAudioProvider');
  return ctx;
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

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const webAudioRef = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const unsyncedDeltaRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enPistaRef = useRef(false);
  enPistaRef.current = enPista;
  const djChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const mediaSourceRef = useRef<MediaSource | null>(null);
  const sourceBufferRef = useRef<SourceBuffer | null>(null);
  const chunkQueueRef = useRef<Uint8Array[]>([]);
  const djInitializedRef = useRef(false);
  const [djLive, setDjLive] = useState(false);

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

  // Reloj basado en timestamps reales (no se congela al bloquear pantalla)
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
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      clearInterval(tick);
      clearInterval(sync);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enPista, flushProgress]);

  const stopTestTone = useCallback(() => {
    if (webAudioRef.current) {
      try {
        webAudioRef.current.osc.stop();
        webAudioRef.current.ctx.close();
      } catch {
        // ignore
      }
      webAudioRef.current = null;
    }
  }, []);

  const startTestTone = useCallback(() => {
    stopTestTone();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 110; // tono ambiente suave para validar audio móvil
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    webAudioRef.current = { ctx, osc, gain };
    setAudioStatus('MODO_PRUEBA');
  }, [stopTestTone]);

  const startStream = useCallback(async () => {
    setAudioError(null);
    if (!streamUrl) {
      startTestTone();
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    setAudioStatus('CONECTANDO');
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
  }, [streamUrl, startTestTone]);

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
    chunkQueueRef.current = [];
    djInitializedRef.current = false;
    sourceBufferRef.current = null;
    if (mediaSourceRef.current) {
      try {
        if (mediaSourceRef.current.readyState === 'open') {
          mediaSourceRef.current.endOfStream();
        }
      } catch {
        // ignore
      }
      mediaSourceRef.current = null;
    }
    setDjLive(false);
  }, [supabase]);

  // Escucha transmisión en vivo de cabina DJ (/dj/emitir) vía Supabase Realtime Broadcast
  useEffect(() => {
    if (!enPista) {
      stopDjReceiver();
      return;
    }

    const decodeB64 = (b64: string) => {
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return arr;
    };

    const flushQueue = () => {
      const sb = sourceBufferRef.current;
      if (!sb || sb.updating || chunkQueueRef.current.length === 0) return;
      const next = chunkQueueRef.current.shift();
      if (!next) return;
      try {
        sb.appendBuffer(next as unknown as BufferSource);
      } catch {
        // ignorar chunk corrupto o fuera de orden
      }
    };

    const ensureMediaSource = (mimeType: string) => {
      if (mediaSourceRef.current) return;
      if (typeof window === 'undefined' || !('MediaSource' in window)) return;
      if (!MediaSource.isTypeSupported(mimeType)) return;
      const audio = audioRef.current;
      if (!audio) return;

      stopTestTone();
      const ms = new MediaSource();
      mediaSourceRef.current = ms;
      audio.src = URL.createObjectURL(ms);
      ms.addEventListener('sourceopen', () => {
        try {
          const sb = ms.addSourceBuffer(mimeType);
          sourceBufferRef.current = sb;
          sb.addEventListener('updateend', flushQueue);
          flushQueue();
          audio.play().catch(() => {});
          setAudioStatus('EN_VIVO');
        } catch {
          // fallback si el navegador rechaza el codec
        }
      });
    };

    const ch = supabase.channel('eko-dj-live');
    ch.on('broadcast', { event: 'audio-chunk' }, ({ payload }) => {
      if (!enPistaRef.current || !payload?.b64) return;
      const mimeType = typeof payload.mimeType === 'string' ? payload.mimeType : 'audio/webm;codecs=opus';
      setDjLive(true);
      ensureMediaSource(mimeType);
      if (!djInitializedRef.current && payload.initB64 && !payload.isFirst) {
        chunkQueueRef.current.push(decodeB64(payload.initB64));
        djInitializedRef.current = true;
      } else if (payload.isFirst) {
        djInitializedRef.current = true;
      }
      chunkQueueRef.current.push(decodeB64(payload.b64));
      flushQueue();
    });
    ch.on('broadcast', { event: 'dj-stop' }, () => {
      setDjLive(false);
    });
    ch.subscribe();
    djChannelRef.current = ch;

    return () => {
      stopDjReceiver();
    };
  }, [enPista, supabase, stopTestTone, stopDjReceiver]);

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
      stopTestTone();
      await flushProgress();
      return;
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
  }, [enPista, stopTestTone, flushProgress, startStream]);

  const forzarReconexion = useCallback(async () => {
    setReconexiones((r) => r + 1);
    await startStream();
  }, [startStream]);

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
        toggleAudio,
        forzarReconexion,
        refreshSession,
        setTicketsLocal: setTickets,
      }}
    >
      {/* Elemento de audio global persistente entre /eko y /pedir */}
      <audio
        ref={audioRef}
        playsInline
        preload="none"
        onPlaying={() => setAudioStatus('EN_VIVO')}
        onWaiting={() => enPistaRef.current && setAudioStatus('RECONECTANDO')}
        onStalled={scheduleReconnect}
        onError={scheduleReconnect}
        className="hidden"
      />

      {children}

      {/* Mini barra flotante cuando el usuario navega a /pedir u otra vista con EKO activo */}
      {enPista && pathname !== '/eko' && (
        <div className="fixed bottom-24 md:bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-[#C9F72D]/60 bg-black/95 px-4 py-2 text-xs text-[#EBF1FF] shadow-lg backdrop-blur">
          <Headphones className="h-4 w-4 text-[#C9F72D]" />
          <span className="font-bold text-[#C9F72D]">EKO {mm}:{ss}</span>
          <span className="text-[10px] text-[#EBF1FF]/60">{djLive ? "DJ EN VIVO" : audioStatus}</span>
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
