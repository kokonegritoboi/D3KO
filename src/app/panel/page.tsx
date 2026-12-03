'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { PuertaScannerClient } from '@/components/PuertaScannerClient';
import { EkoCanjeStaffClient } from '@/components/EkoCanjeStaffClient';
import {
  EVENTO_ACTUAL,
  INSUMOS_DEMO,
  MENU_DEMO,
  ORDENES_DEMO,
  REPARTO_STAFF_DEMO,
} from '@/lib/mock-data';
import type { EstadoOrden, Orden, ProductoMenu } from '@/types/d3ko';
import {
  QrCode,
  GlassWater,
  ClipboardList,
  Wallet,
  Headphones,
  AlertTriangle,
  Eye,
} from 'lucide-react';

type Tab = 'PUERTA' | 'BARRA' | 'MESEROS' | 'CAJA' | 'EKO';
type StaffRol = 'PUERTA' | 'BARRA' | 'MESERO' | 'DJ' | 'CAJA' | 'ADMIN';

const ALL_TABS: { id: Tab; label: string }[] = [
  { id: 'PUERTA', label: 'Puerta' },
  { id: 'BARRA', label: 'Barra y Recetas' },
  { id: 'MESEROS', label: 'Meseros' },
  { id: 'CAJA', label: 'Caja y Reparto' },
  { id: 'EKO', label: 'EKO / Canje' },
];

function allowedTabsForRole(rol: StaffRol | 'SUPER_ADMIN'): Tab[] {
  switch (rol) {
    case 'PUERTA':
      return ['PUERTA'];
    case 'BARRA':
      return ['BARRA', 'EKO'];
    case 'MESERO':
      return ['MESEROS'];
    case 'DJ':
      return ['EKO'];
    case 'CAJA':
      return ['CAJA'];
    case 'ADMIN':
    case 'SUPER_ADMIN':
    default:
      return ['PUERTA', 'BARRA', 'MESEROS', 'CAJA', 'EKO'];
  }
}

export default function PanelPage() {
  const supabase = createClient();
  const [realRol, setRealRol] = useState<StaffRol | 'SUPER_ADMIN'>('ADMIN');
  const [simRol, setSimRol] = useState<StaffRol | 'SUPER_ADMIN' | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [eventoNombre, setEventoNombre] = useState(EVENTO_ACTUAL.nombre);

  const effectiveRol = simRol || realRol;
  const visibleTabs = useMemo(() => {
    const allowed = allowedTabsForRole(effectiveRol);
    return ALL_TABS.filter((t) => allowed.includes(t.id));
  }, [effectiveRol]);

  const [tab, setTab] = useState<Tab>('PUERTA');
  const [ordenes, setOrdenes] = useState<Orden[]>(ORDENES_DEMO);
  const [productoReceta, setProductoReceta] = useState<ProductoMenu | null>(MENU_DEMO[0]);

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === tab) && visibleTabs.length > 0) {
      setTab(visibleTabs[0].id);
    }
  }, [visibleTabs, tab]);

  useEffect(() => {
    async function loadRole() {
      const [{ data: ev }, { data: { user } }] = await Promise.all([
        supabase
          .from('eventos')
          .select('id, nombre')
          .eq('estado', 'ACTIVO')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.auth.getUser(),
      ]);

      if (ev?.nombre) setEventoNombre(ev.nombre);
      if (!user) return;

      const [{ data: miembro }, { data: staffRow }] = await Promise.all([
        supabase
          .from('miembros')
          .select('es_super_admin')
          .eq('auth_user_id', user.id)
          .maybeSingle(),
        supabase
          .from('staff')
          .select('rol')
          .eq('auth_user_id', user.id)
          .eq('activo', true)
          .limit(1)
          .maybeSingle(),
      ]);

      if (miembro?.es_super_admin) {
        setIsSuperAdmin(true);
        setRealRol('SUPER_ADMIN');
      } else if (staffRow?.rol) {
        setRealRol(staffRow.rol as StaffRol);
      }
    }
    loadRole();
  }, [supabase]);

  const totalCaja = REPARTO_STAFF_DEMO.reduce((acc, s) => acc + s.cobrado, 0);

  function avanzarOrden(id: string, estado: EstadoOrden) {
    setOrdenes((prev) => prev.map((o) => (o.id === id ? { ...o, estado } : o)));
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      <section className="deko-card deko-bracket p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#6ABD45]">
              [ CONSOLA OPERATIVA · ROL: {effectiveRol} ]
            </p>
            <h1 className="disp mt-1 text-2xl">{eventoNombre}</h1>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {visibleTabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={
                    active
                      ? 'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold tracking-wider bg-[#6ABD45] text-black'
                      : 'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold tracking-wider border border-[#067432] text-[#EBF1FF]/75 hover:border-[#6ABD45] hover:text-white'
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

        {/* Simulador de vista por rol exclusivo para Super Admin */}
        {isSuperAdmin && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#067432]/40 pt-3 text-[10px]">
            <span className="inline-flex items-center gap-1 font-bold tracking-wider text-[#C9F72D]">
              <Eye className="h-3.5 w-3.5" />
              SIMULAR VISTA DE ROL:
            </span>
            {(['SUPER_ADMIN', 'PUERTA', 'BARRA', 'MESERO', 'DJ', 'CAJA'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSimRol(r === 'SUPER_ADMIN' ? null : r)}
                className={`rounded-lg border px-2 py-1 font-bold tracking-wider ${
                  effectiveRol === r
                    ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                    : 'border-white/15 text-[#EBF1FF]/65 hover:border-[#C9F72D]'
                }`}
              >
                {r === 'SUPER_ADMIN' ? 'TODOS' : r}
              </button>
            ))}
          </div>
        )}
      </section>

      {tab === 'PUERTA' && <PuertaScannerClient />}

      {tab === 'BARRA' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="deko-card p-6 space-y-3">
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

          <section className="deko-card p-6 space-y-3">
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
        <section className="deko-card p-6 space-y-3">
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
                  {ord.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(', ')} · ${ord.total} MXN (
                  {ord.metodoPago})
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
        <section className="deko-card p-6 space-y-4">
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

      {tab === 'EKO' && <EkoCanjeStaffClient />}
    </main>
  );
}
