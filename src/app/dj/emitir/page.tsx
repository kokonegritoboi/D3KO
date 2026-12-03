'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { FileAudio, Mic, MonitorSpeaker, Radio, Square, Volume2, Waves } from 'lucide-react';

type SourceMode = 'system' | 'line' | 'file' | 'beat';

export default function DjEmitirPage() {
  const supabase = createClient();
  const [live, setLive] = useState(false);
  const [canSystemAudio, setCanSystemAudio] = useState(true);
  const [sourceMode, setSourceMode] = useState<SourceMode>('system');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [level, setLevel] = useState(0);
  const [chunksSent, setChunksSent] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const initB64Ref = useRef<string | null>(null);
  const beatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    const supported =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices) &&
      typeof navigator.mediaDevices.getDisplayMedia === 'function';
    setCanSystemAudio(supported);
    if (!supported) {
      setSourceMode('file');
    }
  }, []);

  function stopBroadcast() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (beatTimerRef.current) {
      clearInterval(beatTimerRef.current);
      beatTimerRef.current = null;
    }
    try {
      fileSourceRef.current?.stop();
    } catch {
      // ignore
    }
    fileSourceRef.current = null;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    if (channelRef.current) {
      channelRef.current.send({ type: 'broadcast', event: 'dj-stop', payload: { ts: Date.now() } });
      supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    initB64Ref.current = null;
    setLive(false);
    setLevel(0);
  }

  useEffect(() => {
    return () => {
      stopBroadcast();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startBroadcast() {
    setError(null);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') await ctx.resume();
      audioCtxRef.current = ctx;

      let mediaStream: MediaStream;
      let analyserSource: AudioNode;

      if (sourceMode === 'system') {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
          throw new Error(
            'Tu navegador móvil/tablet no soporta captura de pantalla/sistema. Usa "Archivo MP3/WAV", "Interfaz / Línea DJ" o "Beat de prueba" en este dispositivo (o abre Chrome/Edge en PC/Mac).'
          );
        }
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
        analyserSource = ctx.createMediaStreamSource(mediaStream);
      } else if (sourceMode === 'line') {
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          throw new Error('Este navegador no permite acceso a entrada de audio / micrófono.');
        }
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        analyserSource = ctx.createMediaStreamSource(mediaStream);
      } else if (sourceMode === 'file') {
        if (!selectedFile) {
          throw new Error('Selecciona primero un archivo MP3, WAV o M4A desde tu dispositivo.');
        }
        const arrayBuf = await selectedFile.arrayBuffer();
        const audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
        const dest = ctx.createMediaStreamDestination();
        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.loop = true;
        src.connect(dest);
        src.connect(ctx.destination); // monitoreo local en cabina
        src.start(0);
        fileSourceRef.current = src;
        mediaStream = dest.stream;
        analyserSource = src;
      } else {
        // Beat sintético interno a 124 BPM para pruebas instantáneas en cualquier celular/tablet
        const dest = ctx.createMediaStreamDestination();
        const master = ctx.createGain();
        master.gain.value = 0.65;
        master.connect(dest);
        master.connect(ctx.destination);

        const triggerKick = () => {
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(140, now);
          osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          gain.gain.setValueAtTime(0.9, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          osc.connect(gain);
          gain.connect(master);
          osc.start(now);
          osc.stop(now + 0.24);
        };
        triggerKick();
        beatTimerRef.current = setInterval(triggerKick, 484); // ~124 BPM
        mediaStream = dest.stream;
        analyserSource = master;
      }

      streamRef.current = mediaStream;

      // VU meter en vivo
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyserSource.connect(analyser);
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

      // Canal Supabase Realtime Broadcast hacia los oyentes en /eko
      const ch = supabase.channel('eko-dj-live', { config: { broadcast: { self: false } } });
      await ch.subscribe();
      channelRef.current = ch;

      if (typeof MediaRecorder === 'undefined') {
        throw new Error('Este navegador no soporta MediaRecorder para transmitir audio.');
      }

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const rec = mimeType
        ? new MediaRecorder(mediaStream, { mimeType, audioBitsPerSecond: 96000 })
        : new MediaRecorder(mediaStream);
      recorderRef.current = rec;

      rec.ondataavailable = async (ev) => {
        if (ev.data.size === 0 || !channelRef.current) return;
        const buf = await ev.data.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = '';
        for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
        const b64 = btoa(bin);
        const isFirst = !initB64Ref.current;
        if (isFirst) initB64Ref.current = b64;
        channelRef.current.send({
          type: 'broadcast',
          event: 'audio-chunk',
          payload: {
            mimeType: rec.mimeType || mimeType || 'audio/webm;codecs=opus',
            b64,
            initB64: isFirst ? null : initB64Ref.current,
            isFirst,
            ts: Date.now(),
          },
        });
        setChunksSent((c) => c + 1);
      };

      rec.start(1200);
      setLive(true);
    } catch (err: unknown) {
      stopBroadcast();
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la transmisión');
    }
  }

  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-6 space-y-5 deko-enter">
      <section className="deko-card deko-bracket p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <p className="text-[11px] font-bold tracking-widest text-[#C9F72D]">
            [ D3KO // CABINA DJ EN VIVO ]
          </p>
          <h1 className="disp text-3xl sm:text-4xl text-[#EBF1FF]">
            TRANSMISOR DIRECTO A EKO
          </h1>
          <p className="text-xs text-[#EBF1FF]/70">
            Envía el audio de tu mezcladora, archivo MP3/WAV o computadora directo a todos los asistentes conectados en /eko.
          </p>
        </div>

        {/* Selector de fuente de audio (4 opciones adaptables a PC y Tablet/Móvil) */}
        <div className="grid gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={live || !canSystemAudio}
            onClick={() => setSourceMode('system')}
            className={`flex items-start gap-3 border p-3.5 text-left transition ${
              sourceMode === 'system'
                ? 'border-[#C9F72D] bg-[#C9F72D]/10 text-[#EBF1FF]'
                : 'border-[#067432]/60 bg-[#030B06] text-[#EBF1FF]/70 hover:border-[#6ABD45]'
            } ${!canSystemAudio ? 'opacity-45 cursor-not-allowed' : ''}`}
          >
            <MonitorSpeaker className="mt-0.5 h-5 w-5 shrink-0 text-[#C9F72D]" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">
                Audio del sistema / pestaña
              </p>
              <p className="text-[10px] text-[#EBF1FF]/60">
                {canSystemAudio
                  ? 'Spotify, Rekordbox, navegador (PC/Mac)'
                  : 'Solo disponible en PC/Mac (Chrome/Edge)'}
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={live}
            onClick={() => setSourceMode('line')}
            className={`flex items-start gap-3 border p-3.5 text-left transition ${
              sourceMode === 'line'
                ? 'border-[#C9F72D] bg-[#C9F72D]/10 text-[#EBF1FF]'
                : 'border-[#067432]/60 bg-[#030B06] text-[#EBF1FF]/70 hover:border-[#6ABD45]'
            }`}
          >
            <Mic className="mt-0.5 h-5 w-5 shrink-0 text-[#6ABD45]" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">
                Interfaz / Línea DJ
              </p>
              <p className="text-[10px] text-[#EBF1FF]/60">
                Mezcladora USB-C o micrófono (PC, tablet y móvil)
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={live}
            onClick={() => setSourceMode('file')}
            className={`flex items-start gap-3 border p-3.5 text-left transition ${
              sourceMode === 'file'
                ? 'border-[#C9F72D] bg-[#C9F72D]/10 text-[#EBF1FF]'
                : 'border-[#067432]/60 bg-[#030B06] text-[#EBF1FF]/70 hover:border-[#6ABD45]'
            }`}
          >
            <FileAudio className="mt-0.5 h-5 w-5 shrink-0 text-[#C9F72D]" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">
                Archivo MP3 / WAV / M4A
              </p>
              <p className="text-[10px] text-[#EBF1FF]/60">
                Carga una pista local desde tu tablet, cel o PC
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={live}
            onClick={() => setSourceMode('beat')}
            className={`flex items-start gap-3 border p-3.5 text-left transition ${
              sourceMode === 'beat'
                ? 'border-[#C9F72D] bg-[#C9F72D]/10 text-[#EBF1FF]'
                : 'border-[#067432]/60 bg-[#030B06] text-[#EBF1FF]/70 hover:border-[#6ABD45]'
            }`}
          >
            <Waves className="mt-0.5 h-5 w-5 shrink-0 text-[#BD9945]" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider">
                Beat de prueba (124 BPM)
              </p>
              <p className="text-[10px] text-[#EBF1FF]/60">
                Pulso interno inmediato para probar EKO en 1 clic
              </p>
            </div>
          </button>
        </div>

        {/* Selector de archivo cuando sourceMode === 'file' */}
        {sourceMode === 'file' && (
          <div className="border border-[#067432] bg-[#030B06] p-3.5 space-y-2">
            <label className="block text-[10px] font-bold uppercase tracking-widest text-[#6ABD45]">
              SELECCIONA ARCHIVO DE AUDIO (MP3 / WAV / M4A)
            </label>
            <input
              type="file"
              accept="audio/*"
              disabled={live}
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-[#EBF1FF] file:mr-3 file:border file:border-[#6ABD45] file:bg-[#067432]/30 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-[#C9F72D]"
            />
            {selectedFile && (
              <p className="text-[11px] text-[#C9F72D]">
                PISTA LISTA: {selectedFile.name}
              </p>
            )}
          </div>
        )}

        {/* Medidor VU */}
        <div className="border border-[#067432]/70 bg-[#030B06] p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-2 font-bold text-[#6ABD45]">
              <Volume2 className="h-4 w-4" />
              NIVEL DE SEÑAL · {live ? 'EN VIVO' : 'EN ESPERA'}
            </span>
            <span className="font-mono text-[#EBF1FF]/60">
              PAQUETES: {chunksSent}
            </span>
          </div>
          <div className="h-3 w-full border border-[#067432] bg-black overflow-hidden">
            <div
              className="h-full bg-[#C9F72D] transition-all duration-75"
              style={{ width: `${level}%` }}
            />
          </div>
        </div>

        {error && (
          <div className="border border-[#FF4D2E] bg-[#FF4D2E]/15 p-3 text-xs text-[#FF4D2E]">
            {error}
          </div>
        )}

        {!live ? (
          <button
            type="button"
            onClick={startBroadcast}
            className="deko-btn-primary flex w-full items-center justify-center gap-2 py-3.5 text-sm"
          >
            <Radio className="h-4 w-4" />
            INICIAR TRANSMISIÓN EN VIVO A EKO
          </button>
        ) : (
          <button
            type="button"
            onClick={stopBroadcast}
            className="flex w-full items-center justify-center gap-2 border border-[#FF4D2E] bg-[#FF4D2E] py-3.5 text-sm font-bold uppercase tracking-widest text-black"
          >
            <Square className="h-4 w-4" />
            DETENER TRANSMISIÓN EN VIVO
          </button>
        )}
      </section>
    </main>
  );
}
