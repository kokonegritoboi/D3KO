'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { calibrateEkoClock, getServerNow } from '@/lib/eko-sync';
import { Mic, MonitorSpeaker, Radio, Square, Volume2 } from 'lucide-react';

const TARGET_SAMPLE_RATE = 24000;
// Acumular ~340ms por paquete (8192 muestras a 24kHz = ~3 paquetes/seg) para evitar glitches y saturación
const CHUNK_SAMPLES = 8192;

function downsampleToInt16(input: Float32Array, inputRate: number, outputRate: number): Int16Array {
  if (inputRate <= outputRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / outputRate;
  const newLen = Math.floor(input.length / ratio);
  const out = new Int16Array(newLen);
  for (let i = 0; i < newLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    const avg = count > 0 ? sum / count : 0;
    const s = Math.max(-1, Math.min(1, avg));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export default function DjEmitirPage() {
  const supabase = createClient();
  const [live, setLive] = useState(false);
  const [sourceMode, setSourceMode] = useState<'system' | 'line'>('system');
  const [level, setLevel] = useState(0);
  const [chunksSent, setChunksSent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [rttMs, setRttMs] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const seqRef = useRef<number>(0);
  const clockOffsetRef = useRef<number>(0);
  const accumulatorRef = useRef<Int16Array>(new Int16Array(0));
  clockOffsetRef.current = clockOffsetMs;

  useEffect(() => {
    calibrateEkoClock(5).then(({ offsetMs, rttMs: rtt }) => {
      setClockOffsetMs(offsetMs);
      setRttMs(rtt);
    });
  }, []);

  function stopBroadcast() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (channelRef.current) {
      channelRef.current.send({
        type: 'broadcast',
        event: 'dj-stop',
        payload: { ts: Date.now(), serverTs: getServerNow(clockOffsetRef.current) },
      });
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    accumulatorRef.current = new Int16Array(0);
    seqRef.current = 0;
    setLive(false);
    setLevel(0);
  }

  async function startBroadcast() {
    setError(null);
    try {
      const cal = await calibrateEkoClock(5);
      setClockOffsetMs(cal.offsetMs);
      setRttMs(cal.rttMs);
      clockOffsetRef.current = cal.offsetMs;

      let mediaStream: MediaStream;
      if (sourceMode === 'system') {
        const display = await navigator.mediaDevices.getDisplayMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          } as MediaTrackConstraints,
          video: true,
        });
        const audioTracks = display.getAudioTracks();
        display.getVideoTracks().forEach((vt) => vt.stop());
        if (audioTracks.length === 0) {
          throw new Error('Activa la casilla "Compartir audio" al elegir la pestaña o pantalla.');
        }
        mediaStream = new MediaStream(audioTracks);
      } else {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      }

      streamRef.current = mediaStream;

      const ch = supabase.channel('eko-dj-live', { config: { broadcast: { self: false } } });
      await new Promise<void>((resolve) => {
        ch.subscribe((status) => {
          if (status === 'SUBSCRIBED') resolve();
        });
      });
      channelRef.current = ch;

      const ctx = new AudioContext();
      await ctx.resume();
      audioCtxRef.current = ctx;

      const src = ctx.createMediaStreamSource(mediaStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);

      const dataArr = new Uint8Array(analyser.frequencyBinCount);
      const updateMeter = () => {
        analyser.getByteTimeDomainData(dataArr);
        let max = 0;
        for (let i = 0; i < dataArr.length; i++) {
          const v = Math.abs(dataArr[i] - 128) / 128;
          if (v > max) max = v;
        }
        setLevel(Math.min(100, Math.round(max * 180)));
        rafRef.current = requestAnimationFrame(updateMeter);
      };
      updateMeter();

      const processor = ctx.createScriptProcessor(4096, 2, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      src.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
      processorRef.current = processor;

      const actualOutRate = Math.min(ctx.sampleRate, TARGET_SAMPLE_RATE);
      accumulatorRef.current = new Int16Array(0);

      processor.onaudioprocess = (ev) => {
        if (!channelRef.current) return;
        const left = ev.inputBuffer.getChannelData(0);
        const right = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : left;
        const mono = new Float32Array(left.length);
        for (let i = 0; i < left.length; i++) {
          mono[i] = (left[i] + right[i]) * 0.5;
        }

        const pcm16 = downsampleToInt16(mono, ctx.sampleRate, actualOutRate);

        // Acumular hasta CHUNK_SAMPLES (~340ms) antes de emitir para transmisión fluida sin cortes
        const prev = accumulatorRef.current;
        const merged = new Int16Array(prev.length + pcm16.length);
        merged.set(prev, 0);
        merged.set(pcm16, prev.length);

        let offset = 0;
        while (merged.length - offset >= CHUNK_SAMPLES) {
          const slice = merged.subarray(offset, offset + CHUNK_SAMPLES);
          const b64 = int16ToBase64(slice);
          seqRef.current += 1;

          channelRef.current.send({
            type: 'broadcast',
            event: 'pcm-chunk',
            payload: {
              sr: actualOutRate,
              b64,
              seq: seqRef.current,
              serverTs: getServerNow(clockOffsetRef.current),
            },
          });
          setChunksSent((c) => c + 1);
          offset += CHUNK_SAMPLES;
        }

        accumulatorRef.current = merged.slice(offset);
      };

      setLive(true);
    } catch (err: unknown) {
      stopBroadcast();
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la transmisión');
    }
  }

  useEffect(() => {
    return () => stopBroadcast();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-6 deko-enter">
      <section className="deko-card deko-bracket p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">
              [ D3KO // CABINA DJ EN VIVO ]
            </p>
            <h1 className="disp mt-1 text-2xl">TRANSMISOR DIRECTO A EKO</h1>
            <p className="mt-1 text-xs text-[#EBF1FF]/70">
              Transmisión PCM estable en bloques de 340 ms (compatible con iPhone, Android y
              pantalla bloqueada).
            </p>
          </div>
          <span
            className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold tracking-widest ${
              live
                ? 'border-[#C9F72D] bg-[#C9F72D]/15 text-[#C9F72D]'
                : 'border-white/20 text-[#EBF1FF]/55'
            }`}
          >
            {live ? 'AL AIRE' : 'EN ESPERA'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={live}
            onClick={() => setSourceMode('system')}
            className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-xs transition ${
              sourceMode === 'system'
                ? 'border-[#C9F72D] bg-[#C9F72D]/10 text-[#C9F72D]'
                : 'border-white/15 text-[#EBF1FF]/70'
            }`}
          >
            <MonitorSpeaker className="h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">Audio del sistema / pestaña</p>
              <p className="text-[10px] opacity-75">Spotify, YouTube, Rekordbox</p>
            </div>
          </button>

          <button
            type="button"
            disabled={live}
            onClick={() => setSourceMode('line')}
            className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-xs transition ${
              sourceMode === 'line'
                ? 'border-[#C9F72D] bg-[#C9F72D]/10 text-[#C9F72D]'
                : 'border-white/15 text-[#EBF1FF]/70'
            }`}
          >
            <Mic className="h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">Interfaz / Línea DJ</p>
              <p className="text-[10px] opacity-75">Sin filtros de voz ni compresión</p>
            </div>
          </button>
        </div>

        <div className="rounded-xl border border-[#067432]/60 bg-black/70 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#EBF1FF]/60">
            <span className="inline-flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5 text-[#C9F72D]" />
              NIVEL DE SEÑAL · PCM 24kHz (340 ms) · NTP RTT {rttMs} ms
            </span>
            <span className="font-mono">PAQUETES ENVIADOS: {chunksSent}</span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-[#C9F72D] transition-all duration-75"
              style={{ width: `${level}%` }}
            />
          </div>
        </div>

        {error && <p className="text-xs text-[#BD9945]">{error}</p>}

        {!live ? (
          <button
            type="button"
            onClick={startBroadcast}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C9F72D] py-3.5 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.98]"
          >
            <Radio className="h-4 w-4" />
            Iniciar transmisión en vivo a EKO
          </button>
        ) : (
          <button
            type="button"
            onClick={stopBroadcast}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FF4D2E] py-3.5 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.98]"
          >
            <Square className="h-4 w-4" />
            Detener transmisión
          </button>
        )}
      </section>
    </main>
  );
}
