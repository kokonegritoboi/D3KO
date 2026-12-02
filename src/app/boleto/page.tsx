'use client';

import { useState } from 'react';
import { DekoNav } from '@/components/DekoNav';
import { BOLETOS_DEMO, EVENTO_ACTUAL } from '@/lib/mock-data';
import { UserPlus, QrCode, CheckCircle2, Users } from 'lucide-react';

export default function BoletoPage() {
  const usuario = BOLETOS_DEMO[0];
  const [invitados, setInvitados] = useState(
    BOLETOS_DEMO.filter((b) => b.miembro.invitadoPor === usuario.miembro.instagram)
  );
  const [nuevoIg, setNuevoIg] = useState('');
  const [nuevoNombre, setNuevoNombre] = useState('');

  const cupoRestante = Math.max(0, EVENTO_ACTUAL.maxInvitacionesPorMiembro - invitados.length);
  const progresoMiembro = Math.min(
    100,
    Math.round((usuario.miembro.asistenciasReales / EVENTO_ACTUAL.asistenciasParaMiembro) * 100)
  );

  function emitirInvitacion(e: React.FormEvent) {
    e.preventDefault();
    if (!nuevoIg.trim() || !nuevoNombre.trim() || cupoRestante <= 0) return;
    const ig = nuevoIg.startsWith('@') ? nuevoIg.trim() : `@${nuevoIg.trim()}`;
    const folio = `D3KO-${String(100 + invitados.length + 1)}`;
    setInvitados([
      ...invitados,
      {
        id: `inv-${Date.now()}`,
        folio,
        qrToken: `QR-${folio}`,
        miembro: {
          id: `m-${Date.now()}`,
          instagram: ig,
          nombre: nuevoNombre.trim(),
          rol: 'INVITADO',
          invitadoPor: usuario.miembro.instagram,
          asistenciasReales: 0,
        },
        estadoPago: 'PENDIENTE',
        precioPagado: 150,
        metodoPago: 'EFECTIVO',
        estadoAcceso: 'PENDIENTE',
      },
    ]);
    setNuevoIg('');
    setNuevoNombre('');
  }

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="rounded-full border border-[#6ABD45]/50 px-2.5 py-1 text-[10px] font-bold tracking-widest text-[#6ABD45]">
                {usuario.miembro.rol}
              </span>
              <h1 className="disp mt-3 text-2xl">{usuario.miembro.nombre}</h1>
              <p className="text-xs text-[#EBF1FF]/65">{usuario.miembro.instagram}</p>
            </div>
            <div className="flex flex-col items-center rounded-xl border border-white/15 bg-black p-4">
              <QrCode className="h-20 w-20 text-[#6ABD45]" />
              <span className="mt-2 text-[11px] font-bold tracking-widest">{usuario.folio}</span>
              <span className="text-[10px] text-[#6ABD45]">{usuario.estadoAcceso}</span>
            </div>
          </div>

          <div className="mt-6 border-t border-white/10 pt-4">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#EBF1FF]/70">
                Asistencias reales para rango MIEMBRO ({usuario.miembro.asistenciasReales}/
                {EVENTO_ACTUAL.asistenciasParaMiembro})
              </span>
              <span className="font-bold text-[#6ABD45]">{progresoMiembro}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-[#6ABD45]" style={{ width: `${progresoMiembro}%` }} />
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-[#6ABD45]" />
              <h2 className="disp text-lg">ÁRBOL DE INVITACIÓN</h2>
            </div>
            <span className="text-xs text-[#BD9945]">
              Cupo disponible: {cupoRestante} / {EVENTO_ACTUAL.maxInvitacionesPorMiembro}
            </span>
          </div>

          <form onSubmit={emitirInvitacion} className="mt-4 grid gap-3 sm:grid-cols-3">
            <input
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              placeholder="Nombre completo"
              className="rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
            />
            <input
              value={nuevoIg}
              onChange={(e) => setNuevoIg(e.target.value)}
              placeholder="@instagram"
              className="rounded-xl border border-white/20 bg-black px-3 py-2 text-xs outline-none focus:border-[#6ABD45]"
            />
            <button
              type="submit"
              disabled={cupoRestante <= 0}
              className="rounded-xl bg-[#6ABD45] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-35"
            >
              Generar boleto
            </button>
          </form>

          <div className="mt-5 space-y-2">
            <p className="flex items-center gap-1.5 text-[10px] tracking-widest text-[#EBF1FF]/50">
              <Users className="h-3.5 w-3.5" /> TUS INVITADOS EN ESTE EVENTO
            </p>
            {invitados.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold">{inv.miembro.nombre}</p>
                  <p className="text-[11px] text-[#EBF1FF]/60">
                    {inv.miembro.instagram} · {inv.folio}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[10px]">
                  <CheckCircle2 className="h-3 w-3 text-[#6ABD45]" />
                  {inv.estadoAcceso}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
