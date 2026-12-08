'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  AlertTriangle,
  ArrowRightLeft,
  Banknote,
  Check,
  Copy,
  CreditCard,
  MinusCircle,
  PlusCircle,
  Receipt,
  RefreshCw,
  Save,
  Users,
  Wallet,
} from 'lucide-react';

interface StaffRow {
  id: string;
  nombre: string;
  rol: string;
  porcentaje_reparto: number;
  activo: boolean;
}

interface MovimientoRow {
  id: string;
  orden_id: string | null;
  tipo: string;
  metodo_pago: string;
  monto: number;
  referencia: string | null;
  registrado_por_staff_id: string | null;
  created_at: string;
}

type TipoMovimientoManual = 'INGRESO_PUERTA' | 'INGRESO_BARRA' | 'INGRESO_EXTRA' | 'EGRESO';
type MetodoPagoCaja = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';

function fmtMxn(val: number): string {
  return val.toLocaleString('es-MX', {
    minimumFractionDigits: val % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function tipoLabel(tipo: string): string {
  switch (tipo) {
    case 'INGRESO_BARRA':
      return 'Barra';
    case 'INGRESO_PUERTA':
      return 'Puerta';
    case 'INGRESO_EXTRA':
      return 'Ingreso extra';
    case 'EGRESO':
      return 'Egreso';
    default:
      return tipo;
  }
}

function metodoLabel(metodo: string): string {
  switch (metodo) {
    case 'EFECTIVO':
      return 'Efectivo';
    case 'TRANSFERENCIA':
      return 'Transferencia';
    case 'TARJETA':
    case 'TERMINAL':
      return 'Terminal / Tarjeta';
    case 'EN_LINEA':
      return 'En línea';
    case 'CORTESIA':
      return 'Cortesía';
    default:
      return metodo;
  }
}

export function CajaStaffClient({ canEdit = false }: { canEdit?: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [eventoId, setEventoId] = useState<string | null>(null);
  const [eventoNombre, setEventoNombre] = useState<string>('Evento activo');
  const [metodosValidados, setMetodosValidados] = useState<string[]>([
    'EFECTIVO',
    'TRANSFERENCIA',
    'TERMINAL',
  ]);
  const [movimientos, setMovimientos] = useState<MovimientoRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [draftPct, setDraftPct] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingPct, setSavingPct] = useState(false);
  const [submittingMov, setSubmittingMov] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Formulario de movimiento manual
  const [tipoManual, setTipoManual] = useState<TipoMovimientoManual>('INGRESO_PUERTA');
  const [metodoManual, setMetodoManual] = useState<MetodoPagoCaja>('EFECTIVO');
  const [montoManual, setMontoManual] = useState('');
  const [referenciaManual, setReferenciaManual] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      let { data: ev } = await supabase
        .from('eventos')
        .select('id, nombre, metodos_pago_validados')
        .eq('estado', 'ACTIVO')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!ev) {
        const fallback = await supabase
          .from('eventos')
          .select('id, nombre, metodos_pago_validados')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        ev = fallback.data;
      }

      if (!ev) {
        setEventoId(null);
        setMovimientos([]);
        setStaff([]);
        return;
      }

      setEventoId(ev.id);
      setEventoNombre(ev.nombre || 'Evento D3KO');
      if (Array.isArray(ev.metodos_pago_validados) && ev.metodos_pago_validados.length > 0) {
        setMetodosValidados(ev.metodos_pago_validados.map(String));
      }

      const [{ data: movData, error: movErr }, { data: staffData, error: staffErr }] =
        await Promise.all([
          supabase
            .from('movimientos_financieros')
            .select(
              'id, orden_id, tipo, metodo_pago, monto, referencia, registrado_por_staff_id, created_at'
            )
            .eq('evento_id', ev.id)
            .order('created_at', { ascending: false })
            .limit(200),
          supabase
            .from('staff')
            .select('id, nombre, rol, porcentaje_reparto, activo')
            .eq('evento_id', ev.id)
            .eq('activo', true)
            .order('created_at', { ascending: true }),
        ]);

      if (movErr) throw movErr;
      if (staffErr) throw staffErr;

      const parsedMovs: MovimientoRow[] = (movData || []).map((m) => ({
        id: String(m.id),
        orden_id: m.orden_id ? String(m.orden_id) : null,
        tipo: String(m.tipo || 'INGRESO_BARRA'),
        metodo_pago: String(m.metodo_pago || 'EFECTIVO'),
        monto: Number(m.monto || 0),
        referencia: m.referencia ? String(m.referencia) : null,
        registrado_por_staff_id: m.registrado_por_staff_id
          ? String(m.registrado_por_staff_id)
          : null,
        created_at: String(m.created_at),
      }));

      const parsedStaff: StaffRow[] = (staffData || []).map((s) => ({
        id: String(s.id),
        nombre: String(s.nombre),
        rol: String(s.rol),
        porcentaje_reparto: Number(s.porcentaje_reparto || 0),
        activo: Boolean(s.activo),
      }));

      setMovimientos(parsedMovs);
      setStaff(parsedStaff);
      setDraftPct((prev) => {
        const next: Record<string, string> = {};
        for (const s of parsedStaff) {
          next[s.id] =
            prev[s.id] !== undefined ? prev[s.id] : String(Number(s.porcentaje_reparto));
        }
        return next;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el corte de caja';
      setFeedback({ ok: false, msg });
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!eventoId) return;
    const channel = supabase
      .channel(`caja-realtime-${eventoId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'movimientos_financieros',
          filter: `evento_id=eq.${eventoId}`,
        },
        () => {
          loadData();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'staff',
          filter: `evento_id=eq.${eventoId}`,
        },
        () => {
          loadData();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventoId, loadData, supabase]);

  const stats = useMemo(() => {
    let ingresos = 0;
    let egresos = 0;
    let efectivo = 0;
    let transferencia = 0;
    let tarjeta = 0;
    let enLinea = 0;
    let cntEfectivo = 0;
    let cntTransferencia = 0;
    let cntTarjeta = 0;

    const cobradoPorStaff: Record<string, number> = {};

    for (const m of movimientos) {
      const monto = Number(m.monto || 0);
      if (m.tipo === 'EGRESO') {
        egresos += monto;
        continue;
      }

      ingresos += monto;
      const met = m.metodo_pago.toUpperCase();
      if (met === 'EFECTIVO') {
        efectivo += monto;
        cntEfectivo += 1;
      } else if (met === 'TRANSFERENCIA') {
        transferencia += monto;
        cntTransferencia += 1;
      } else if (met === 'TARJETA' || met === 'TERMINAL') {
        tarjeta += monto;
        cntTarjeta += 1;
      } else if (met === 'EN_LINEA') {
        enLinea += monto;
        tarjeta += monto;
        cntTarjeta += 1;
      }

      if (m.registrado_por_staff_id) {
        cobradoPorStaff[m.registrado_por_staff_id] =
          (cobradoPorStaff[m.registrado_por_staff_id] || 0) + monto;
      }
    }

    const neto = Math.max(0, ingresos - egresos);
    return {
      ingresos,
      egresos,
      neto,
      efectivo,
      transferencia,
      tarjeta,
      enLinea,
      cntEfectivo,
      cntTransferencia,
      cntTarjeta,
      cobradoPorStaff,
    };
  }, [movimientos]);

  const staffById = useMemo(() => {
    const map = new Map<string, StaffRow>();
    for (const s of staff) map.set(s.id, s);
    return map;
  }, [staff]);

  const sumaDraftPct = useMemo(() => {
    return staff.reduce((acc, s) => {
      const raw = parseFloat(draftPct[s.id] ?? String(s.porcentaje_reparto));
      return acc + (Number.isFinite(raw) ? raw : 0);
    }, 0);
  }, [staff, draftPct]);

  const hasPctChanges = useMemo(() => {
    return staff.some((s) => {
      const raw = parseFloat(draftPct[s.id] ?? String(s.porcentaje_reparto));
      const val = Number.isFinite(raw) ? raw : 0;
      return Math.abs(val - Number(s.porcentaje_reparto)) > 0.005;
    });
  }, [staff, draftPct]);

  const handleEqualSplit = () => {
    if (staff.length === 0) return;
    const base = Math.floor((10000 / staff.length)) / 100;
    const next: Record<string, string> = {};
    let accum = 0;
    staff.forEach((s, idx) => {
      if (idx === staff.length - 1) {
        const rem = Math.max(0, Math.round((100 - accum) * 100) / 100);
        next[s.id] = String(rem);
      } else {
        next[s.id] = String(base);
        accum += base;
      }
    });
    setDraftPct(next);
  };

  const handleSaveReparto = async () => {
    if (!eventoId || !canEdit) return;
    if (sumaDraftPct > 100.01) {
      setFeedback({
        ok: false,
        msg: `La suma de porcentajes (${sumaDraftPct.toFixed(2)}%) no puede pasar de 100%.`,
      });
      return;
    }

    setSavingPct(true);
    setFeedback(null);
    try {
      const payload = staff.map((s) => {
        const parsed = parseFloat(draftPct[s.id] ?? String(s.porcentaje_reparto));
        return {
          staff_id: s.id,
          porcentaje_reparto: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
        };
      });

      const { error } = await supabase.rpc('actualizar_reparto_staff', {
        p_evento_id: eventoId,
        p_repartos: payload,
      });

      if (error) throw error;
      setFeedback({ ok: true, msg: 'Porcentajes de reparto actualizados para este evento.' });
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar porcentajes';
      setFeedback({ ok: false, msg });
    } finally {
      setSavingPct(false);
    }
  };

  const handleAddMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventoId || !canEdit) return;
    const montoNum = parseFloat(montoManual);
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      setFeedback({ ok: false, msg: 'Ingresa un monto válido mayor a 0.' });
      return;
    }

    setSubmittingMov(true);
    setFeedback(null);
    try {
      const { error } = await supabase.rpc('registrar_movimiento_caja', {
        p_evento_id: eventoId,
        p_tipo: tipoManual,
        p_metodo_pago: metodoManual,
        p_monto: montoNum,
        p_referencia: referenciaManual.trim() || null,
      });

      if (error) throw error;
      setMontoManual('');
      setReferenciaManual('');
      setFeedback({
        ok: true,
        msg: `${tipoLabel(tipoManual)} por $${fmtMxn(montoNum)} MXN registrado (${metodoLabel(metodoManual)}).`,
      });
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo registrar el movimiento';
      setFeedback({ ok: false, msg });
    } finally {
      setSubmittingMov(false);
    }
  };

  const handleCopySummary = async () => {
    const lines = [
      `CORTE DE CAJA — ${eventoNombre}`,
      `Ingresos brutos: $${fmtMxn(stats.ingresos)} MXN`,
      `Egresos: $${fmtMxn(stats.egresos)} MXN`,
      `Neto a repartir: $${fmtMxn(stats.neto)} MXN`,
      '',
      'Por método de pago:',
      `- Efectivo: $${fmtMxn(stats.efectivo)} MXN (${stats.cntEfectivo})`,
      `- Transferencia: $${fmtMxn(stats.transferencia)} MXN (${stats.cntTransferencia})`,
      `- Terminal/Tarjeta: $${fmtMxn(stats.tarjeta)} MXN (${stats.cntTarjeta})`,
      '',
      'Reparto por integrante:',
      ...staff.map((s) => {
        const pct = parseFloat(draftPct[s.id] ?? String(s.porcentaje_reparto)) || 0;
        const toca = Math.round(((stats.neto * pct) / 100) * 100) / 100;
        const cobrado = stats.cobradoPorStaff[s.id] || 0;
        return `- ${s.nombre} (${s.rol}) [${pct}%]: $${fmtMxn(toca)} MXN (cobró $${fmtMxn(cobrado)})`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({ ok: false, msg: 'No se pudo copiar al portapapeles.' });
    }
  };

  if (loading && !eventoId) {
    return (
      <section className="deko-card p-6 text-xs opacity-70">
        Cargando corte de caja y reparto del evento...
      </section>
    );
  }

  if (!eventoId) {
    return (
      <section className="deko-card p-6 text-xs opacity-75">
        No hay un evento registrado para mostrar corte de caja.
      </section>
    );
  }

  const pctSinAsignar = Math.max(0, Math.round((100 - sumaDraftPct) * 100) / 100);
  const montoSinAsignar = Math.round(((stats.neto * pctSinAsignar) / 100) * 100) / 100;

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.ok
              ? 'border-[#6ABD45]/50 bg-[#6ABD45]/10 text-[#6ABD45]'
              : 'border-red-500/50 bg-red-500/10 text-red-400'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Encabezado + KPIs principales */}
      <section className="deko-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#6ABD45]">
              [ CORTE DE CAJA EN VIVO · {eventoNombre} ]
            </p>
            <h2 className="disp mt-1 text-xl">RESUMEN FINANCIERO</h2>
            <p className="mt-0.5 text-[11px] opacity-65">
              Métodos validados: {metodosValidados.join(' · ')}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#067432] px-3 py-2 text-[11px] font-bold tracking-wider hover:border-[#6ABD45]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#6ABD45]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado' : 'Copiar corte'}
            </button>
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-[11px] font-bold tracking-wider hover:border-[#6ABD45]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/40 p-4">
            <p className="text-[10px] font-bold tracking-wider opacity-60">INGRESOS BRUTOS</p>
            <p className="disp mt-1 text-2xl">${fmtMxn(stats.ingresos)} MXN</p>
            <p className="mt-1 text-[10px] opacity-55">
              {movimientos.filter((m) => m.tipo !== 'EGRESO').length} cobros registrados
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-black/40 p-4">
            <p className="text-[10px] font-bold tracking-wider opacity-60">EGRESOS / GASTOS</p>
            <p className="disp mt-1 text-2xl text-amber-400">-${fmtMxn(stats.egresos)} MXN</p>
            <p className="mt-1 text-[10px] opacity-55">
              {movimientos.filter((m) => m.tipo === 'EGRESO').length} egresos registrados
            </p>
          </div>

          <div className="rounded-xl border border-[#6ABD45]/40 bg-[#067432]/15 p-4">
            <p className="text-[10px] font-bold tracking-wider text-[#6ABD45]">NETO A REPARTIR</p>
            <p className="disp mt-1 text-2xl text-[#C9F72D]">${fmtMxn(stats.neto)} MXN</p>
            <p className="mt-1 text-[10px] opacity-70">Base para reparto entre staff</p>
          </div>
        </div>

        {/* Desglose por método de pago */}
        <div className="grid gap-3 sm:grid-cols-3 pt-1">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Banknote className="h-4 w-4 text-[#6ABD45]" />
              <div>
                <p className="text-[11px] font-bold">EFECTIVO</p>
                <p className="text-[10px] opacity-60">{stats.cntEfectivo} movs</p>
              </div>
            </div>
            <span className="disp text-base">${fmtMxn(stats.efectivo)}</span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <ArrowRightLeft className="h-4 w-4 text-sky-400" />
              <div>
                <p className="text-[11px] font-bold">TRANSFERENCIA</p>
                <p className="text-[10px] opacity-60">{stats.cntTransferencia} movs</p>
              </div>
            </div>
            <span className="disp text-base">${fmtMxn(stats.transferencia)}</span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-4 w-4 text-[#C9F72D]" />
              <div>
                <p className="text-[11px] font-bold">TERMINAL / TARJETA</p>
                <p className="text-[10px] opacity-60">
                  {stats.cntTarjeta} movs
                  {stats.enLinea > 0 ? ` · $${fmtMxn(stats.enLinea)} en línea` : ''}
                </p>
              </div>
            </div>
            <span className="disp text-base">${fmtMxn(stats.tarjeta)}</span>
          </div>
        </div>
      </section>

      {/* Reparto automático entre integrantes del staff */}
      <section className="deko-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#6ABD45]" />
            <h3 className="disp text-lg">REPARTO DE INGRESOS POR INTEGRANTE</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                Math.abs(sumaDraftPct - 100) < 0.05
                  ? 'border-[#6ABD45]/50 bg-[#6ABD45]/10 text-[#6ABD45]'
                  : sumaDraftPct > 100.01
                  ? 'border-red-500/60 bg-red-500/15 text-red-400'
                  : 'border-amber-400/50 bg-amber-400/10 text-amber-300'
              }`}
            >
              Total asignado: {sumaDraftPct.toFixed(2).replace(/\.00$/, '')}%
            </span>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={handleEqualSplit}
                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-bold hover:border-[#6ABD45]"
                >
                  Equitativo
                </button>
                <button
                  type="button"
                  disabled={savingPct || !hasPctChanges || sumaDraftPct > 100.01}
                  onClick={handleSaveReparto}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#6ABD45] px-3 py-1.5 text-[11px] font-bold text-black disabled:opacity-40"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingPct ? 'Guardando...' : 'Guardar %'}
                </button>
              </>
            )}
          </div>
        </div>

        {sumaDraftPct > 100.01 && (
          <div className="flex items-center gap-2 rounded-xl border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>La suma excede 100%. Ajusta los porcentajes antes de guardar.</span>
          </div>
        )}

        <div className="space-y-2">
          {staff.length === 0 ? (
            <p className="text-xs opacity-65">No hay integrantes de staff activos en este evento.</p>
          ) : (
            staff.map((s) => {
              const rawVal = draftPct[s.id] ?? String(s.porcentaje_reparto);
              const pctNum = Math.max(0, parseFloat(rawVal) || 0);
              const montoReparto = Math.round(((stats.neto * pctNum) / 100) * 100) / 100;
              const cobradoDirecto = stats.cobradoPorStaff[s.id] || 0;

              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-xs"
                >
                  <div className="min-w-[160px]">
                    <p className="font-bold">{s.nombre}</p>
                    <p className="text-[10px] opacity-60">
                      Rol: {s.rol} · Cobrado directo: ${fmtMxn(cobradoDirecto)} MXN
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {canEdit ? (
                      <label className="flex items-center gap-1.5 text-[11px]">
                        <span className="opacity-65">%</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.5"
                          value={rawVal}
                          onChange={(e) =>
                            setDraftPct((prev) => ({ ...prev, [s.id]: e.target.value }))
                          }
                          className="w-20 rounded-lg border border-white/20 bg-black/70 px-2 py-1 text-right font-mono text-xs focus:border-[#6ABD45] focus:outline-none"
                        />
                      </label>
                    ) : (
                      <span className="rounded-lg border border-white/10 px-2 py-1 font-mono text-[11px]">
                        {pctNum}%
                      </span>
                    )}

                    <div className="min-w-[110px] text-right">
                      <p className="text-[10px] opacity-60">Le toca</p>
                      <p className="disp text-base text-[#6ABD45]">${fmtMxn(montoReparto)} MXN</p>
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {pctSinAsignar > 0.01 && (
            <div className="flex items-center justify-between rounded-xl border border-dashed border-amber-400/35 bg-amber-400/5 px-4 py-2.5 text-xs">
              <span className="opacity-80">Fondo / sin asignar ({pctSinAsignar}%)</span>
              <strong className="text-amber-300">${fmtMxn(montoSinAsignar)} MXN</strong>
            </div>
          )}
        </div>
      </section>

      {/* Registro manual de ingreso o egreso */}
      {canEdit && (
        <section className="deko-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-[#C9F72D]" />
            <h3 className="disp text-base">REGISTRAR MOVIMIENTO MANUAL (PUERTA / EXTRA / EGRESO)</h3>
          </div>

          <form onSubmit={handleAddMovimiento} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={tipoManual}
              onChange={(e) => setTipoManual(e.target.value as TipoMovimientoManual)}
              className="rounded-xl border border-white/15 bg-black/70 px-3 py-2 text-xs focus:border-[#6ABD45] focus:outline-none"
            >
              <option value="INGRESO_PUERTA">Ingreso Puerta</option>
              <option value="INGRESO_BARRA">Ingreso Barra manual</option>
              <option value="INGRESO_EXTRA">Ingreso Extra</option>
              <option value="EGRESO">Egreso / Gasto</option>
            </select>

            <select
              value={metodoManual}
              onChange={(e) => setMetodoManual(e.target.value as MetodoPagoCaja)}
              className="rounded-xl border border-white/15 bg-black/70 px-3 py-2 text-xs focus:border-[#6ABD45] focus:outline-none"
            >
              <option value="EFECTIVO">Efectivo</option>
              <option value="TRANSFERENCIA">Transferencia</option>
              <option value="TARJETA">Terminal / Tarjeta</option>
            </select>

            <input
              type="number"
              min="1"
              step="0.01"
              required
              placeholder="Monto MXN"
              value={montoManual}
              onChange={(e) => setMontoManual(e.target.value)}
              className="rounded-xl border border-white/15 bg-black/70 px-3 py-2 text-xs focus:border-[#6ABD45] focus:outline-none"
            />

            <input
              type="text"
              maxLength={100}
              placeholder="Concepto / referencia"
              value={referenciaManual}
              onChange={(e) => setReferenciaManual(e.target.value)}
              className="rounded-xl border border-white/15 bg-black/70 px-3 py-2 text-xs focus:border-[#6ABD45] focus:outline-none"
            />

            <button
              type="submit"
              disabled={submittingMov}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition active:scale-[0.98] disabled:opacity-50 ${
                tipoManual === 'EGRESO'
                  ? 'bg-amber-400 text-black'
                  : 'bg-[#6ABD45] text-black'
              }`}
            >
              {tipoManual === 'EGRESO' ? (
                <MinusCircle className="h-4 w-4" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              {submittingMov ? 'Registrando...' : 'Registrar'}
            </button>
          </form>
        </section>
      )}

      {/* Bitácora de movimientos recientes */}
      <section className="deko-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#6ABD45]" />
            <h3 className="disp text-base">BITÁCORA DE CAJA ({movimientos.length})</h3>
          </div>
          <span className="text-[10px] opacity-60">Actualización automática en vivo</span>
        </div>

        {movimientos.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-black/30 p-4 text-xs opacity-65">
            Aún no hay cobros ni movimientos registrados en este evento. Los cobros confirmados en
            Barra aparecerán aquí automáticamente.
          </p>
        ) : (
          <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {movimientos.slice(0, 40).map((m) => {
              const isEgreso = m.tipo === 'EGRESO';
              const staffMember = m.registrado_por_staff_id
                ? staffById.get(m.registrado_por_staff_id)
                : null;
              const hora = new Date(m.created_at).toLocaleTimeString('es-MX', {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isEgreso
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-[#6ABD45]/20 text-[#6ABD45]'
                        }`}
                      >
                        {tipoLabel(m.tipo)}
                      </span>
                      <span className="text-[11px] font-medium">{metodoLabel(m.metodo_pago)}</span>
                      {m.referencia && (
                        <span className="text-[11px] opacity-70">· {m.referencia}</span>
                      )}
                    </div>
                    <p className="text-[10px] opacity-55">
                      {hora}
                      {staffMember ? ` · Registró: ${staffMember.nombre}` : ''}
                    </p>
                  </div>

                  <span
                    className={`disp text-sm ${isEgreso ? 'text-amber-400' : 'text-[#6ABD45]'}`}
                  >
                    {isEgreso ? '-' : '+'}${fmtMxn(m.monto)} MXN
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
