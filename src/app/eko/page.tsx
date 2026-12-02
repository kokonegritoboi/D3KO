'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { DekoNav } from '@/components/DekoNav';
import { useEkoAudio } from '@/components/EkoAudioProvider';
import { BarcodeBox } from '@/components/BarcodeBox';
import { Headphones, Sparkles, GlassWater, Play, Pause, Radio, RefreshCw } from 'lucide-react';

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
    toggleAudio,
    forzarReconexion,
    setTicketsLocal,
  } = useEkoAudio();

  const [premios, setPremios] = useState<PremioRow[]>([]);
  const [giros, setGiros] = useState<GiroRow[]>([]);
  const [girando, setGirando] = useState(false);
  const [ruletaError, setRuletaError] = useState<string | null>(null);
  const [ultimoPremio, setUltimoPremio] = useState<{ titulo: string; codigo: string } | null>(null);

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

  async function girarRuleta() {
    if (!eventoId || tickets <= 0 || girando) return;
    setGirando(true);
    setRuletaError(null);
    setUltimoPremio(null);

    const { data, error } = await supabase.rpc('girar_ruleta_eko', {
      p_evento_id: eventoId,
    });

    setGirando(false);
    if (error) {
      setRuletaError(error.message);
      return;
    }

    const res = data as {
      codigo_canje: string;
      premio_titulo: string;
      tickets_restantes: number;
    };
    setTicketsLocal(res.tickets_restantes);
    setUltimoPremio({ titulo: res.premio_titulo, codigo: res.codigo_canje });
    cargarRuleta();
  }

  const mm = String(Math.floor(segundosTotales / 60)).padStart(2, '0');
  const ss = String(segundosTotales % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <section className="rounded-2xl border border-[#C9F72D]/40 bg-[#C9F72D]/[0.05] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">
                EKO · AUDIO SINCRONIZADO SIN PANTALLAS
              </p>
              <h1 className="disp mt-1 text-3xl text-[#EBF1FF]">PISTA EN VIVO</h1>
              <p className="mt-1 text-xs text-[#EBF1FF]/70">
                Sin penalizaciones: acumula {minutosPorTicket} min en Modo Enfoque y gana 1 ticket
                para la ruleta.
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
              className="inline-flex items-center gap-2 rounded-full bg-[#C9F72D] px-6 py-3 text-xs font-bold uppercase tracking-wider text-black"
            >
              {enPista ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {enPista ? 'Pausar audio' : 'Conectar al DJ'}
            </button>

            <Link
              href="/pedir"
              className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#EBF1FF] hover:border-[#C9F72D]"
            >
              <GlassWater className="h-4 w-4 text-[#C9F72D]" />
              Pedir bebida sin cortar EKO
            </Link>
          </div>

          {/* Panel de diagnóstico de audio para pruebas en móvil */}
          <div className="rounded-xl border border-white/10 bg-black/60 p-3.5 text-[11px] space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#C9F72D]">
                <Radio className="h-3.5 w-3.5" />
                DIAGNÓSTICO DE AUDIO: {audioStatus}
              </span>
              {enPista && (
                <button
                  type="button"
                  onClick={forzarReconexion}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] hover:bg-white/10"
                >
                  <RefreshCw className="h-3 w-3" />
                  Probar reconexión
                </button>
              )}
            </div>
            <p className="text-[#EBF1FF]/60">
              Fuente: <strong>{streamUrl ? 'Stream DJ configurado' : 'Tono de prueba local (sin URL en /admin)'}</strong> ·
              Reconexiones: <strong>{reconexiones}</strong>
            </p>
            {audioError && <p className="text-[#BD9945]">{audioError}</p>}
          </div>
        </section>

        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#C9F72D]" />
              <h2 className="disp text-lg">RULETA DE PREMIOS</h2>
            </div>
            <span className="rounded-full bg-[#C9F72D]/15 px-3 py-1 text-xs font-bold text-[#C9F72D]">
              {tickets} {tickets === 1 ? 'ticket' : 'tickets'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {premios.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs"
              >
                <p className="font-semibold">{p.titulo}</p>
                <p className="text-[10px] text-[#EBF1FF]/50">Disponibles: {p.stock}</p>
              </div>
            ))}
          </div>

          {ruletaError && <p className="text-xs text-[#BD9945]">{ruletaError}</p>}

          <button
            onClick={girarRuleta}
            disabled={tickets <= 0 || girando}
            className="inline-flex items-center gap-2 rounded-xl bg-[#6ABD45] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-35"
          >
            <Headphones className="h-4 w-4" />
            {girando ? 'Girando ruleta...' : 'Girar ruleta (1 ticket)'}
          </button>

          {ultimoPremio && (
            <div className="rounded-xl border border-[#C9F72D]/50 bg-[#C9F72D]/10 p-4 space-y-3 text-center">
              <p className="text-xs text-[#C9F72D]">
                Ganaste: <strong>{ultimoPremio.titulo}</strong>. Muestra este código de barras en
                barra (un solo uso):
              </p>
              <BarcodeBox value={ultimoPremio.codigo} caption={ultimoPremio.titulo} />
            </div>
          )}
        </section>

        {/* Mis premios ganados con código de barras Code 128 */}
        {giros.length > 0 && (
          <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-4">
            <h2 className="disp text-lg">TUS PREMIOS PARA CANJE EN BARRA</h2>
            <div className="space-y-4">
              {giros.map((g) => (
                <div
                  key={g.id}
                  className="flex flex-col items-center justify-between gap-4 rounded-xl border border-white/10 bg-black/60 p-4 sm:flex-row"
                >
                  <div className="space-y-1 text-center sm:text-left">
                    <p className="text-sm font-bold">{g.premio_titulo}</p>
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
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
    </div>
  );
}
