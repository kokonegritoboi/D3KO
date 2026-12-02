'use client';

import { useState } from 'react';
import { DekoNav } from '@/components/DekoNav';
import { EVENTO_ACTUAL, MENU_DEMO } from '@/lib/mock-data';
import type { MetodoPago } from '@/types/d3ko';
import { GlassWater, Barcode, Clock, QrCode } from 'lucide-react';

export default function PedirPage() {
  const [tipoEntrega, setTipoEntrega] = useState<'MESA' | 'BARRA'>('MESA');
  const [mesaCodigo, setMesaCodigo] = useState('M-04');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>(EVENTO_ACTUAL.metodosPagoValidados[0]);
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [ordenConfirmada, setOrdenConfirmada] = useState<{
    codigo: string;
    total: number;
    expira: string;
  } | null>(null);

  const total = MENU_DEMO.reduce((acc, p) => acc + (carrito[p.id] || 0) * p.precio, 0);

  function cambiarCantidad(id: string, delta: number) {
    setCarrito((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      return { ...prev, [id]: next };
    });
  }

  function confirmarPedido() {
    if (total <= 0) return;
    const codigo =
      tipoEntrega === 'BARRA'
        ? `BAR-${Math.floor(1000 + Math.random() * 9000)}`
        : `MESA-${mesaCodigo}`;
    setOrdenConfirmada({
      codigo,
      total,
      expira: tipoEntrega === 'BARRA' ? 'Expira en 15 min' : 'Entrega directa en mesa',
    });
    setCarrito({});
  }

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold tracking-[0.22em] text-[#BD9945]">
                PEDIDOS DESDE TU TELÉFONO
              </p>
              <h1 className="disp mt-1 text-2xl">MENÚ &amp; BARRA</h1>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setTipoEntrega('MESA')}
                className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                  tipoEntrega === 'MESA'
                    ? 'bg-[#6ABD45] text-black'
                    : 'border border-white/20 text-[#EBF1FF]/70'
                }`}
              >
                Mesa QR
              </button>
              {EVENTO_ACTUAL.pedidosEnBarraActivos && (
                <button
                  onClick={() => setTipoEntrega('BARRA')}
                  className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                    tipoEntrega === 'BARRA'
                      ? 'bg-[#BD9945] text-black'
                      : 'border border-white/20 text-[#EBF1FF]/70'
                  }`}
                >
                  Recoger en barra
                </button>
              )}
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {MENU_DEMO.map((prod) => {
              const qty = carrito[prod.id] || 0;
              return (
                <div
                  key={prod.id}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/50 p-4"
                >
                  <div>
                    <p className="text-sm font-bold">{prod.nombre}</p>
                    <p className="text-[11px] text-[#EBF1FF]/60">
                      ${prod.precio} MXN · {prod.categoria}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => cambiarCantidad(prod.id, -1)}
                      className="h-8 w-8 rounded-full border border-white/20 text-sm"
                    >
                      -
                    </button>
                    <span className="w-6 text-center text-xs font-bold">{qty}</span>
                    <button
                      onClick={() => cambiarCantidad(prod.id, 1)}
                      className="h-8 w-8 rounded-full bg-[#6ABD45] text-sm font-bold text-black"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-4">
            <div className="flex flex-wrap gap-2">
              {EVENTO_ACTUAL.metodosPagoValidados.map((m) => (
                <button
                  key={m}
                  onClick={() => setMetodoPago(m)}
                  className={`rounded-full px-3 py-1 text-[10px] font-bold tracking-wider ${
                    metodoPago === m
                      ? 'bg-white text-black'
                      : 'border border-white/20 text-[#EBF1FF]/70'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <button
              onClick={confirmarPedido}
              disabled={total <= 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6ABD45] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-35"
            >
              <GlassWater className="h-4 w-4" />
              Ordenar (${total} MXN)
            </button>
          </div>
        </section>

        {ordenConfirmada && (
          <section className="rounded-2xl border border-[#BD9945]/50 bg-[#BD9945]/10 p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold tracking-widest text-[#BD9945]">
                  ORDEN ENVIADA · {ordenConfirmada.total} MXN
                </p>
                <p className="disp mt-1 text-2xl">{ordenConfirmada.codigo}</p>
              </div>
              <Barcode className="h-12 w-12 text-[#BD9945]" />
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-[#EBF1FF]/80">
              <Clock className="h-3.5 w-3.5 text-[#BD9945]" /> {ordenConfirmada.expira}
            </p>
          </section>
        )}
      </main>
    </div>
  );
}
