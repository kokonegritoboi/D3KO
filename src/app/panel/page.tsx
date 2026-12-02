'use client';

import { useState } from 'react';
import { DekoNav } from '@/components/DekoNav';
import { PuertaScannerClient } from '@/components/PuertaScannerClient';
import {
  EVENTO_ACTUAL,
  INSUMOS_DEMO,
  MENU_DEMO,
  ORDENES_DEMO,
  PREMIOS_RULETA_DEMO,
  REPARTO_STAFF_DEMO,
} from '@/lib/mock-data';
import type { EstadoOrden, Orden, ProductoMenu } from '@/types/d3ko';
import { QrCode, GlassWater, ClipboardList, Wallet, Headphones, AlertTriangle } from 'lucide-react';

type Tab = 'PUERTA' | 'BARRA' | 'MESEROS' | 'CAJA' | 'EKO';

const TABS: { id: Tab; label: string }[] = [
  { id: 'PUERTA', label: 'Puerta' },
  { id: 'BARRA', label: 'Barra y Recetas' },
  { id: 'MESEROS', label: 'Meseros' },
  { id: 'CAJA', label: 'Caja y Reparto' },
  { id: 'EKO', label: 'EKO / DJ' },
];

export default function PanelPage() {
  const [tab, setTab] = useState<Tab>('PUERTA');
  const [ordenes, setOrdenes] = useState<Orden[]>(ORDENES_DEMO);
  const [productoReceta, setProductoReceta] = useState<ProductoMenu | null>(MENU_DEMO[0]);

  const totalCaja = REPARTO_STAFF_DEMO.reduce((acc, s) => acc + s.cobrado, 0);

  function avanzarOrden(id: string, estado: EstadoOrden) {
    setOrdenes((prev) => prev.map((o) => (o.id === id ? { ...o, estado } : o)));
  }

  return (
    <div className="min-h-screen bg-black text-[#EBF1FF]">
      <DekoNav />
      <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#6ABD45]">
              CONSOLA OPERATIVA D3KO
            </p>
            <h1 className="disp text-2xl">{EVENTO_ACTUAL.nombre}</h1>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={
                    active
                      ? 'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold tracking-wider bg-[#6ABD45] text-black'
                      : 'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-bold tracking-wider border border-white/15 text-[#EBF1FF]/70 hover:text-white'
                  }
                >
                  {t.id === 'PUERTA' && <QrCode className="h-3.5 w-3.5" />}
                  {t.id === 'BARRA' && <GlassWater className="h-3.5 w-3.5" />}
                  {t.id === 'MESEROS' && <ClipboardList className="h-3.5 w-3.5" />}
                  {t.id === 'CAJA' && <Wallet className="h-3.5 w-3.5" />}
                  {t.id === 'EKO' && <Headphones className="h-3.5 w-3.5" />}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {tab === 'PUERTA' && <PuertaScannerClient />}

        {tab === 'BARRA' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-3">
              <h2 className="disp text-lg">TOCA UN PRODUCTO PARA VER SU RECETA</h2>
              <div className="grid gap-2">
                {MENU_DEMO.map((prod) => (
                  <button
                    key={prod.id}
                    onClick={() => setProductoReceta(prod)}
                    className={
                      productoReceta?.id === prod.id
                        ? 'flex items-center justify-between rounded-xl border p-3 text-left text-xs border-[#6ABD45] bg-[#6ABD45]/10'
                        : 'flex items-center justify-between rounded-xl border p-3 text-left text-xs border-white/10 bg-black/50 hover:border-white/30'
                    }
                  >
                    <span className="font-bold">{prod.nombre}</span>
                    <span className="text-[#6ABD45]">${prod.precio} MXN</span>
                  </button>
                ))}
              </div>
              {productoReceta && (
                <div className="mt-4 rounded-xl border border-[#BD9945]/40 bg-black p-4">
                  <p className="text-[10px] font-bold tracking-widest text-[#BD9945]">
                    RECETA OFICIAL · {productoReceta.nombre}
                  </p>
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {productoReceta.receta.map((r) => (
                      <li key={r.insumoId} className="flex justify-between">
                        <span>{r.nombre}</span>
                        <span className="font-bold text-[#6ABD45]">
                          {r.cantidad} {r.unidad}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-3">
              <h2 className="disp text-lg">MATERIA PRIMA EN BARRA</h2>
              <div className="space-y-2">
                {INSUMOS_DEMO.map((ins) => {
                  const bajo = ins.stockActual <= ins.stockMinimo;
                  return (
                    <div
                      key={ins.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        {bajo && <AlertTriangle className="h-4 w-4 text-[#FF4D2E]" />}
                        <span>{ins.nombre}</span>
                      </div>
                      <span className={bajo ? 'font-bold text-[#FF4D2E]' : 'text-[#6ABD45]'}>
                        {ins.stockActual} {ins.unidad}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {tab === 'MESEROS' && (
          <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-3">
            <h2 className="disp text-lg">ÓRDENES POR MESA QR Y BARRA</h2>
            {ordenes.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 p-4 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {ord.tipoEntrega === 'MESA'
                      ? `Mesa ${ord.mesaCodigo}`
                      : `Retiro Barra (${ord.codigoRetiro})`}
                  </p>
                  <p className="text-[11px] text-[#EBF1FF]/65">
                    {ord.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(', ')} · ${ord.total}{' '}
                    MXN ({ord.metodoPago})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[#BD9945]/50 px-2.5 py-1 text-[10px] text-[#BD9945]">
                    {ord.estado}
                  </span>
                  <button
                    onClick={() => avanzarOrden(ord.id, 'LISTA')}
                    className="rounded-lg border border-white/20 px-3 py-1.5 text-[11px]"
                  >
                    Lista
                  </button>
                  <button
                    onClick={() => avanzarOrden(ord.id, 'ENTREGADA')}
                    className="rounded-lg bg-[#6ABD45] px-3 py-1.5 text-[11px] font-bold text-black"
                  >
                    Entregada
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === 'CAJA' && (
          <section className="rounded-2xl border border-white/15 bg-white/[0.03] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="disp text-lg">CAJA Y REPARTO POR INTEGRANTE</h2>
              <span className="disp text-xl text-[#6ABD45]">Total: ${totalCaja} MXN</span>
            </div>
            <p className="text-[11px] text-[#EBF1FF]/65">
              Métodos validados: {EVENTO_ACTUAL.metodosPagoValidados.join(' · ')}
            </p>
            <div className="space-y-2">
              {REPARTO_STAFF_DEMO.map((s) => (
                <div
                  key={s.nombre}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-black/50 px-4 py-3 text-xs"
                >
                  <span>{s.nombre}</span>
                  <span>
                    Cobrado: <strong>${s.cobrado}</strong> · Reparto ({s.porcentaje}%):{' '}
                    <strong className="text-[#6ABD45]">
                      ${Math.round((totalCaja * s.porcentaje) / 100)}
                    </strong>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === 'EKO' && (
          <section className="rounded-2xl border border-[#C9F72D]/40 bg-[#C9F72D]/[0.04] p-6 space-y-4">
            <h2 className="disp text-lg text-[#C9F72D]">CONTROL EKO Y PREMIOS DE RULETA</h2>
            <p className="text-xs text-[#EBF1FF]/75">
              Canal activo: <strong>DJ-EN-VIVO</strong> · Premios configurados para esta fiesta:
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {PREMIOS_RULETA_DEMO.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-white/15 bg-black/60 px-4 py-3 text-xs"
                >
                  <span>{p.titulo}</span>
                  <span className="text-[#C9F72D]">Stock: {p.stock}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
