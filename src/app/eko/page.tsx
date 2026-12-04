'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useEkoAudio } from '@/components/EkoAudioProvider';
import { BarcodeBox } from '@/components/BarcodeBox';
import { EkoRouletteWheel } from '@/components/EkoRouletteWheel';
import { Headphones, Sparkles, Play, Pause, Radio, RefreshCw } from 'lucide-react';

interface PremioRow {
  id: string;
  titulo: string;
  tipo: string;
  stock: number;
}

interface GiroRow {
  id: string;
  codigo_canje: string;
  canjeado: boolean;
  canjeado_at: string | null;
  premio_titulo: string;
}

export default function EkoPage() {
  const supabase = createClient();
  const {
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
    setTicketsLocal,
    adjustSyncNudge,
    resetSyncNudge,
  } = useEkoAudio();

  const [premios, setPremios] = useState<PremioRow[]>([]);
  const [giros, setGiros] = useState<GiroRow[]>([]);
  const [girando, setGirando] = useState(false);
  const [ruletaError, setRuletaError] = useState<string | null>(null);
  const [ultimoPremio, setUltimoPremio] = useState<{ titulo: string; codigo: string } | null>(null);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [winningIndex, setWinningIndex] = useState<number | null>(null);
  const spinTimeoutRef = useRef<number | null>(null);

  const cargarRuleta = useCallback(async () => {
    if (!eventoId) return;
    const { data: pRows } = await supabase
      .from('eko_ruleta_premios')
      .select('id, titulo, tipo, stock')
      .eq('evento_id', eventoId)
      .order('peso', { ascending: false });

    setPremios((pRows || []) as PremioRow[]);

    const { data: gRows } = await supabase
      .from('eko_ruleta_giros')
      .select('id, codigo_canje, canjeado, canjeado_at, eko_ruleta_premios(titulo)')
      .order('created_at', { ascending: false })
      .limit(10);

    const mapped: GiroRow[] = (gRows || []).map((g: Record<string, unknown>) => {
      const p = g.eko_ruleta_premios as { titulo?: string } | null;
      return {
        id: String(g.id),
        codigo_canje: String(g.codigo_canje),
        canjeado: Boolean(g.canjeado),
        canjeado_at: g.canjeado_at ? String(g.canjeado_at) : null,
        premio_titulo: p?.titulo || 'Premio EKO',
      };
    });
    setGiros(mapped);
  }, [eventoId, supabase]);

  useEffect(() => {
    cargarRuleta();
  }, [cargarRuleta]);

  useEffect(() => {
    return () => {
      if (spinTimeoutRef.current !== null) window.clearTimeout(spinTimeoutRef.current);
    };
  }, []);

  async function girarRuleta() {
    if (!eventoId || tickets <= 0 || girando) return;
    setGirando(true);
    setRuletaError(null);
    setUltimoPremio(null);
    setWinningIndex(null);

    const { data, error } = await supabase.rpc('girar_ruleta_eko', {
      p_evento_id: eventoId,
    });

    if (error) {
      setGirando(false);
      setRuletaError(error.message);
      return;
    }

    const res = data as {
      codigo_canje: string;
      premio_titulo: string;
      tickets_restantes: number;
    };

    const count = Math.max(premios.length, 2);
    const sliceAngle = 360 / count;
    const foundIdx = premios.findIndex(
      (p) => p.titulo.trim().toLowerCase() === res.premio_titulo.trim().toLowerCase()
    );
    const targetIdx = foundIdx >= 0 ? foundIdx : 0;

    // Alinea el centro del gajo ganador exactamente bajo el puntero superior (0 deg / 12 en punto)
    const sliceCenterDeg = targetIdx * sliceAngle + sliceAngle / 2;
    const jitter = (Math.random() - 0.5) * sliceAngle * 0.45;
    const desiredMod = (360 - ((sliceCenterDeg + jitter) % 360) + 360) % 360;

    setWheelRotation((prev) => {
      const currentMod = ((prev % 360) + 360) % 360;
      const delta = (desiredMod - currentMod + 360) % 360;
      return prev + 6 * 360 + delta;
    });

    setTicketsLocal(res.tickets_restantes);

    if (spinTimeoutRef.current !== null) window.clearTimeout(spinTimeoutRef.current);
    spinTimeoutRef.current = window.setTimeout(() => {
      setGirando(false);
      setWinningIndex(targetIdx);
      setUltimoPremio({ titulo: res.premio_titulo, codigo: res.codigo_canje });
      cargarRuleta();
    }, 4650);
  }

  const mm = String(Math.floor(segundosTotales / 60)).padStart(2, '0');
  const ss = String(segundosTotales % 60).padStart(2, '0');

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 space-y-6 deko-enter">
      <section className="deko-card deko-bracket border-[#C9F72D]/50 bg-[#C9F72D]/[0.05] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">
              [ EKO · AUDIO SIN PANTALLAS ]
            </p>
            <h1 className="disp mt-1 text-3xl text-[#EBF1FF]">PISTA EN VIVO</h1>
            <p className="mt-1 text-xs text-[#EBF1FF]/70">
              Sin penalizaciones: acumula {minutosPorTicket} min en Modo Enfoque y gana 1 ticket
              para la ruleta. El audio sigue sonando en toda la app.
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-[#EBF1FF]/55">TIEMPO ENFOCADO</p>
            <p className="disp text-3xl text-[#C9F72D]">
              {mm}:{ss}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={toggleAudio}
            className="inline-flex min-h-[50px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl bg-[#C9F72D] px-7 py-3.5 text-sm font-bold uppercase tracking-wider text-black transition active:scale-[0.97]"
          >
            {enPista ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {enPista ? 'Pausar audio' : 'Conectar al DJ'}
          </button>
        </div>

        <div className="rounded-xl border border-[#067432]/60 bg-black/70 p-3.5 text-[11px] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#C9F72D]">
              <Radio className="h-3.5 w-3.5" />
              DIAGNÓSTICO DE AUDIO: {audioStatus}
            </span>
            {enPista && (
              <button
                type="button"
                onClick={forzarReconexion}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/25 px-3.5 py-2 text-xs font-semibold hover:bg-white/10"
              >
                <RefreshCw className="h-3 w-3" />
                Resincronizar
              </button>
            )}
          </div>
          <p className="text-[#EBF1FF]/60">
            Fuente:{' '}
            <strong>
              {streamUrl ? 'Stream DJ configurado' : 'Señal en vivo / tono de prueba'}
            </strong>{' '}
            · Reconexiones: <strong>{reconexiones}</strong> · NTP RTT:{' '}
            <strong>{syncRttMs} ms</strong> · BT comp: <strong>{btLatencyMs} ms</strong> · Modo:{' '}
            <strong>{transportKind}</strong> ({iceState})
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[10px] text-[#EBF1FF]/55">
              Ajuste fino ({manualNudgeMs >= 0 ? `+${manualNudgeMs}` : manualNudgeMs} ms):
            </span>
            <button
              type="button"
              onClick={() => adjustSyncNudge(-50)}
              className="min-h-[40px] rounded-lg border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/10"
            >
              −50 ms
            </button>
            <button
              type="button"
              onClick={resetSyncNudge}
              className="min-h-[40px] rounded-lg border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/10"
            >
              0 ms
            </button>
            <button
              type="button"
              onClick={() => adjustSyncNudge(50)}
              className="min-h-[40px] rounded-lg border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/10"
            >
              +50 ms
            </button>
          </div>
          {audioError && <p className="text-[#BD9945]">{audioError}</p>}
        </div>
      </section>

      <section className="deko-card deko-bracket p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#C9F72D]" />
            <h2 className="disp text-lg">RULETA DE PREMIOS</h2>
          </div>
          <span className="rounded-lg border border-[#C9F72D]/40 bg-[#C9F72D]/15 px-3 py-1 text-xs font-bold text-[#C9F72D]">
            {tickets} {tickets === 1 ? 'ticket' : 'tickets'}
          </span>
        </div>

        <EkoRouletteWheel
          premios={premios}
          rotationDeg={wheelRotation}
          spinning={girando}
          canSpin={tickets > 0 && Boolean(eventoId)}
          onSpin={girarRuleta}
          winningIndex={winningIndex}
        />

        <div className="flex flex-col items-center gap-3">
          {ruletaError && <p className="text-xs text-[#BD9945] text-center">{ruletaError}</p>}

          <button
            onClick={girarRuleta}
            disabled={tickets <= 0 || girando}
            className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2.5 rounded-xl bg-[#6ABD45] px-8 py-3.5 text-sm font-bold uppercase tracking-wider text-black transition active:scale-[0.97] disabled:opacity-35"
          >
            <Headphones className="h-4 w-4" />
            {girando ? 'Girando ruleta...' : 'Girar ruleta (1 ticket)'}
          </button>
        </div>

        {ultimoPremio && (
          <div className="deko-card-pop rounded-xl border border-[#C9F72D]/50 bg-[#C9F72D]/10 p-4 space-y-3 text-center">
            <p className="text-xs text-[#C9F72D]">
              Ganaste: <strong>{ultimoPremio.titulo}</strong>. Muestra este código de barras en
              barra (un solo uso):
            </p>
            <BarcodeBox value={ultimoPremio.codigo} caption={ultimoPremio.titulo} />
          </div>
        )}

        {premios.length > 0 && (
          <div className="grid gap-2 border-t border-[#067432]/40 pt-4 sm:grid-cols-2">
            {premios.map((p, idx) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                  winningIndex === idx && !girando
                    ? 'border-[#C9F72D] bg-[#C9F72D]/10'
                    : 'border-[#067432]/50 bg-black/60'
                }`}
              >
                <span className="font-semibold truncate pr-2">{p.titulo}</span>
                <span className="text-[10px] text-[#EBF1FF]/55 shrink-0">
                  Stock: {p.stock}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {giros.length > 0 && (
        <section className="deko-card p-6 space-y-4">
          <h2 className="disp text-lg">TUS PREMIOS PARA CANJE EN BARRA</h2>
          <div className="space-y-4">
            {giros.map((g) => (
              <div
                key={g.id}
                className="flex flex-col items-center justify-between gap-4 rounded-xl border border-[#067432]/50 bg-black/60 p-4 sm:flex-row"
              >
                <div className="space-y-1 text-center sm:text-left">
                  <p className="text-sm font-bold">{g.premio_titulo}</p>
                  <span
                    className={`inline-block rounded-lg border px-2.5 py-0.5 text-[10px] font-bold ${
                      g.canjeado
                        ? 'border-white/20 text-[#EBF1FF]/45'
                        : 'border-[#C9F72D]/60 text-[#C9F72D]'
                    }`}
                  >
                    {g.canjeado ? 'CANJEADO EN BARRA' : 'DISPONIBLE · 1 USO'}
                  </span>
                </div>
                {!g.canjeado && <BarcodeBox value={g.codigo_canje} />}
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
