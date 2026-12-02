'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DekoNav } from '@/components/DekoNav';
import { PREMIOS_RULETA_DEMO } from '@/lib/mock-data';
import { Headphones, Sparkles, GlassWater, Play, Pause } from 'lucide-react';

export default function EkoPage() {
  const [enPista, setEnPista] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [tickets, setTickets] = useState(1);
  const [girando, setGirando] = useState(false);
  const [premioGanado, setPremioGanado] = useState<string | null>(null);

  useEffect(() => {
    if (!enPista) return;
    const id = setInterval(() => {
      setSegundos((s) => {
        const next = s + 1;
        if (next % 60 === 0) setTickets((t) => t + 1);
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [enPista]);

  function girarRuleta() {
    if (tickets <= 0 || girando) return;
    setGirando(true);
    setPremioGanado(null);
    setTimeout(() => {
      const elegido =
        PREMIOS_RULETA_DEMO[Math.floor(Math.random() * PREMIOS_RULETA_DEMO.length)];
      setTickets((t) => t - 1);
      setPremioGanado(`${elegido.titulo} · Código EKO-${Math.floor(1000 + Math.random() * 9000)}`);
      setGirando(false);
    }, 900);
  }

  const mm = String(Math.floor(segundos / 60)).padStart(2, '0');
  const ss = String(segundos % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <section className="rounded-2xl border border-[#C9F72D]/40 bg-[#C9F72D]/[0.05] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">
                EKO · AUDIO SINCRONIZADO SIN PANTALLAS
              </p>
              <h1 className="disp mt-1 text-3xl text-[#EBF1FF]">PISTA EN VIVO</h1>
              <p className="mt-1 text-xs text-[#EBF1FF]/70">
                Sin penalizaciones: acumula minutos en Modo Enfoque y gana tickets para la ruleta.
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-[#EBF1FF]/55">TIEMPO ENFOCADO</p>
              <p className="disp text-3xl text-[#C9F72D]">{mm}:{ss}</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={() => setEnPista((v) => !v)}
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
        </section>

        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[#C9F72D]" />
              <h2 className="disp text-lg">RULETA DE PREMIOS</h2>
            </div>
            <span className="rounded-full bg-[#C9F72D]/15 px-3 py-1 text-xs font-bold text-[#C9F72D]">
              {tickets} {tickets === 1 ? 'ticket' : 'tickets'}
            </span>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {PREMIOS_RULETA_DEMO.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-xs"
              >
                <p className="font-semibold">{p.titulo}</p>
                <p className="text-[10px] text-[#EBF1FF]/50">Disponibles: {p.stock}</p>
              </div>
            ))}
          </div>

          <button
            onClick={girarRuleta}
            disabled={tickets <= 0 || girando}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6ABD45] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-35"
          >
            <Headphones className="h-4 w-4" />
            {girando ? 'Girando ruleta...' : 'Girar ruleta (1 ticket)'}
          </button>

          {premioGanado && (
            <div className="mt-4 rounded-xl border border-[#C9F72D]/50 bg-[#C9F72D]/10 p-4 text-xs text-[#C9F72D]">
              Ganaste: <strong>{premioGanado}</strong>. Muéstralo en barra para canjear.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
