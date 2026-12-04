'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { PuertaScannerClient } from '@/components/PuertaScannerClient';
import { BarraStaffClient } from '@/components/BarraStaffClient';
import { EkoCanjeStaffClient } from '@/components/EkoCanjeStaffClient';
// ponytail: fallback estático mínimo hasta conectar caja real por integrante en Supabase
const REPARTO_FALLBACK = [
  { nombre: 'Puerta', cobrado: 0, porcentaje: 20 },
  { nombre: 'Barra', cobrado: 0, porcentaje: 40 },
  { nombre: 'DJ / EKO', cobrado: 0, porcentaje: 20 },
  { nombre: 'Operación', cobrado: 0, porcentaje: 20 },
];
import {
  QrCode,
  GlassWater,
  ClipboardList,
  Wallet,
  Headphones,
  Eye,
  Radio,
} from 'lucide-react';

type Tab = 'PUERTA' | 'BARRA' | 'MESEROS' | 'CAJA' | 'EKO';
type StaffRol = 'PUERTA' | 'BARRA' | 'MESERO' | 'DJ' | 'CAJA' | 'ADMIN';

const ALL_TABS: { id: Tab; label: string }[] = [
  { id: 'PUERTA', label: 'Puerta' },
  { id: 'BARRA', label: 'Barra y Recetas' },
  { id: 'MESEROS', label: 'Meseros' },
  { id: 'CAJA', label: 'Caja y Reparto' },
  { id: 'EKO', label: 'EKO / DJ' },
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
  const [eventoNombre, setEventoNombre] = useState('D3KO LIVE');

  const effectiveRol = simRol || realRol;
  const visibleTabs = useMemo(() => {
    const allowed = allowedTabsForRole(effectiveRol);
    return ALL_TABS.filter((t) => allowed.includes(t.id));
  }, [effectiveRol]);

  const [tab, setTab] = useState<Tab>('PUERTA');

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

  const totalCaja = REPARTO_FALLBACK.reduce((acc, s) => acc + s.cobrado, 0);

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-6 deko-enter">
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
                      ? 'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[11px] font-bold tracking-wider bg-[#6ABD45] text-black transition active:scale-[0.97]'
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
                className={`rounded-lg border px-2 py-1 font-bold tracking-wider transition ${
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
      {tab === 'BARRA' && <BarraStaffClient soloMesas={false} />}
      {tab === 'MESEROS' && <BarraStaffClient soloMesas={true} />}

      {tab === 'CAJA' && (
        <section className="deko-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="disp text-lg">CAJA Y REPARTO POR INTEGRANTE</h2>
            <span className="disp text-xl text-[#6ABD45]">Total: ${totalCaja} MXN</span>
          </div>
          <p className="text-[11px] text-[#EBF1FF]/65">
            Métodos validados: {'EFECTIVO · TRANSFERENCIA · TERMINAL'}
          </p>
          <div className="space-y-2">
            {REPARTO_FALLBACK.map((s) => (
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
        <div className="space-y-6">
          {(effectiveRol === 'DJ' || effectiveRol === 'SUPER_ADMIN' || effectiveRol === 'ADMIN') && (
            <section className="deko-card flex flex-wrap items-center justify-between gap-4 border-[#C9F72D]/50 p-5">
              <div>
                <p className="text-[10px] font-bold tracking-widest text-[#C9F72D]">
                  [ ENLACE DIRECTO PARA CABINA DJ ]
                </p>
                <p className="mt-1 text-xs text-[#EBF1FF]/75">
                  Abre el transmisor en el dispositivo del DJ para mandar el audio directo a EKO.
                </p>
              </div>
              <Link
                href="/dj/emitir"
                className="inline-flex items-center gap-2 rounded-xl bg-[#C9F72D] px-4 py-2.5 text-xs font-bold uppercase text-black transition active:scale-[0.97]"
              >
                <Radio className="h-4 w-4" />
                Abrir transmisor DJ (/dj/emitir)
              </Link>
            </section>
          )}
          <EkoCanjeStaffClient />
        </div>
      )}
    </main>
  );
}
