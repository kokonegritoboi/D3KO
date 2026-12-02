import Link from 'next/link';
import { DekoNav } from '@/components/DekoNav';
import { EVENTO_ACTUAL, BOLETOS_DEMO } from '@/lib/mock-data';
import { QrCode, Headphones, GlassWater, ShieldCheck, ArrowRight } from 'lucide-react';

export default function HomePage() {
  const dentroCount = BOLETOS_DEMO.filter((b) => b.estadoAcceso === 'DENTRO').length;

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="mb-8 rounded-2xl border border-white/15 bg-white/[0.03] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.22em] text-[#6ABD45]">
                EVENTO ACTIVO · ACCESO PRIVADO
              </p>
              <h1 className="disp mt-1 text-3xl sm:text-4xl">{EVENTO_ACTUAL.nombre}</h1>
              <p className="mt-1 text-xs text-[#EBF1FF]/65">
                {EVENTO_ACTUAL.sede} · {EVENTO_ACTUAL.fecha}
              </p>
            </div>
            <div className="rounded-xl border border-[#6ABD45]/40 bg-[#6ABD45]/10 px-4 py-3 text-right">
              <p className="text-[10px] tracking-[0.18em] text-[#6ABD45]">AFORO EN VIVO</p>
              <p className="disp text-2xl text-[#EBF1FF]">
                {dentroCount} / {EVENTO_ACTUAL.aforoMaximo}
              </p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/boleto"
            className="group rounded-2xl border border-white/15 bg-white/[0.03] p-6 transition hover:border-[#6ABD45]/60"
          >
            <div className="flex items-center justify-between">
              <QrCode className="h-6 w-6 text-[#6ABD45]" />
              <ArrowRight className="h-4 w-4 text-white/40 transition group-hover:translate-x-1 group-hover:text-[#6ABD45]" />
            </div>
            <h2 className="disp mt-4 text-xl">BOLETO &amp; INVITACIONES</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#EBF1FF]/70">
              QR personal, estado de acceso, árbol de invitación (Miembro → Invitado) y pases disponibles.
            </p>
          </Link>

          <Link
            href="/eko"
            className="group rounded-2xl border border-[#C9F72D]/30 bg-[#C9F72D]/[0.05] p-6 transition hover:border-[#C9F72D]"
          >
            <div className="flex items-center justify-between">
              <Headphones className="h-6 w-6 text-[#C9F72D]" />
              <ArrowRight className="h-4 w-4 text-white/40 transition group-hover:translate-x-1 group-hover:text-[#C9F72D]" />
            </div>
            <h2 className="disp mt-4 text-xl text-[#C9F72D]">EKO · MÚSICA SIN PANTALLAS</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#EBF1FF]/75">
              Audio sincronizado en vivo, Modo Enfoque sin penalizaciones y Ruleta de premios en barra.
            </p>
          </Link>

          <Link
            href="/pedir"
            className="group rounded-2xl border border-white/15 bg-white/[0.03] p-6 transition hover:border-[#BD9945]/60"
          >
            <div className="flex items-center justify-between">
              <GlassWater className="h-6 w-6 text-[#BD9945]" />
              <ArrowRight className="h-4 w-4 text-white/40 transition group-hover:translate-x-1 group-hover:text-[#BD9945]" />
            </div>
            <h2 className="disp mt-4 text-xl">PEDIDOS · MESA QR O BARRA</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#EBF1FF]/70">
              Ordena desde tu mesa con QR o pide para recoger en barra con código temporal.
            </p>
          </Link>

          <Link
            href="/panel"
            className="group rounded-2xl border border-white/15 bg-white/[0.03] p-6 transition hover:border-white/40"
          >
            <div className="flex items-center justify-between">
              <ShieldCheck className="h-6 w-6 text-[#EBF1FF]" />
              <ArrowRight className="h-4 w-4 text-white/40 transition group-hover:translate-x-1 group-hover:text-white" />
            </div>
            <h2 className="disp mt-4 text-xl">PANEL STAFF TODO-EN-UNO</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#EBF1FF]/70">
              Puerta (check-in/out), Barra (recetas y materia prima), Meseros, Caja y control EKO.
            </p>
          </Link>
        </div>
      </main>
    </div>
  );
}
