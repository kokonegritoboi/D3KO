'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import {
  AlertTriangle,
  Banknote,
  Camera,
  CameraOff,
  CheckCircle2,
  CreditCard,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Wallet,
  X,
  Zap,
} from 'lucide-react';

interface OrdenRow {
  id: string;
  tipo_entrega: string;
  codigo_retiro: string | null;
  estado: string;
  total: number;
  metodo_pago: string;
  pagada: boolean;
  insumos_descontados: boolean;
  prioridad: number;
  beneficio_etiqueta: string | null;
  descuento_aplicado: number;
  created_at: string;
  mesa_codigo?: string | null;
  items: { nombre: string; cantidad: number; producto_id: string }[];
}

interface ProductoRecetaRow {
  id: string;
  nombre: string;
  precio: number;
  receta: { nombre: string; cantidad: number; unidad: string }[];
}

interface InsumoRow {
  id: string;
  nombre: string;
  unidad: string;
  stock_actual: number;
  stock_minimo: number;
}

interface MovimientoFinRow {
  id: string;
  metodo_pago: string;
  monto: number;
  referencia: string | null;
  created_at: string;
}

type MetodoPagoOpt = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA';

export function BarraStaffClient({ soloMesas = false }: { soloMesas?: boolean }) {
  const supabase = createClient();
  const [eventoId, setEventoId] = useState<string | null>(null);
  const [ordenes, setOrdenes] = useState<OrdenRow[]>([]);
  const [productos, setProductos] = useState<ProductoRecetaRow[]>([]);
  const [insumos, setInsumos] = useState<InsumoRow[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoFinRow[]>([]);
  const [productoActivo, setProductoActivo] = useState<ProductoRecetaRow | null>(null);
  const [itemRecetaAbierta, setItemRecetaAbierta] = useState<{
    ordenId: string;
    productoId: string;
    cantidad: number;
  } | null>(null);

  const [cobroModal, setCobroModal] = useState<{
    orden: OrdenRow;
    entregarDespues: boolean;
    metodo: MetodoPagoOpt;
  } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const [codigoScan, setCodigoScan] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  const cargarTodo = useCallback(async () => {
    const { data: ev } = await supabase
      .from('eventos')
      .select('id')
      .eq('estado', 'ACTIVO')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ev) return;
    setEventoId(ev.id);

    const [
      { data: ordRows },
      { data: prodRows },
      { data: recRows },
      { data: insRows },
      { data: movRows },
    ] = await Promise.all([
      supabase
        .from('ordenes')
        .select(
          'id, tipo_entrega, codigo_retiro, estado, total, metodo_pago, pagada, insumos_descontados, prioridad, beneficio_etiqueta, descuento_aplicado, created_at, mesas(codigo), orden_items(cantidad, producto_id, productos_menu(nombre))'
        )
        .eq('evento_id', ev.id)
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('productos_menu')
        .select('id, nombre, precio')
        .eq('evento_id', ev.id)
        .eq('activo', true),
      supabase
        .from('recetas_producto')
        .select('producto_id, cantidad, insumos_barra(nombre, unidad)'),
      supabase
        .from('insumos_barra')
        .select('id, nombre, unidad, stock_actual, stock_minimo')
        .eq('evento_id', ev.id)
        .order('nombre', { ascending: true }),
      supabase
        .from('movimientos_financieros')
        .select('id, metodo_pago, monto, referencia, created_at')
        .eq('evento_id', ev.id)
        .order('created_at', { ascending: false })
        .limit(200),
    ]);

    const mappedOrdenes: OrdenRow[] = (ordRows || []).map((o: Record<string, unknown>) => {
      const m = o.mesas as { codigo?: string } | null;
      const rawItems = (o.orden_items as Record<string, unknown>[]) || [];
      return {
        id: String(o.id),
        tipo_entrega: String(o.tipo_entrega),
        codigo_retiro: o.codigo_retiro ? String(o.codigo_retiro) : null,
        estado: String(o.estado),
        total: Number(o.total || 0),
        metodo_pago: String(o.metodo_pago || 'EFECTIVO'),
        pagada: Boolean(o.pagada),
        insumos_descontados: Boolean(o.insumos_descontados),
        prioridad: Number(o.prioridad || 0),
        beneficio_etiqueta: o.beneficio_etiqueta ? String(o.beneficio_etiqueta) : null,
        descuento_aplicado: Number(o.descuento_aplicado || 0),
        created_at: String(o.created_at),
        mesa_codigo: m?.codigo || null,
        items: rawItems.map((it) => {
          const pm = it.productos_menu as { nombre?: string } | null;
          return {
            producto_id: String(it.producto_id),
            cantidad: Number(it.cantidad || 1),
            nombre: pm?.nombre || 'Producto',
          };
        }),
      };
    });

    const sortedOrdenes = [...mappedOrdenes].sort((a, b) => {
      const aDone = a.estado === 'ENTREGADA' || a.estado === 'CANCELADA' ? 1 : 0;
      const bDone = b.estado === 'ENTREGADA' || b.estado === 'CANCELADA' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      if (b.prioridad !== a.prioridad) return b.prioridad - a.prioridad;
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    });
    setOrdenes(soloMesas ? sortedOrdenes.filter((o) => o.tipo_entrega === 'MESA') : sortedOrdenes);

    const recMap = new Map<string, { nombre: string; cantidad: number; unidad: string }[]>();
    (recRows || []).forEach((r: Record<string, unknown>) => {
      const pid = String(r.producto_id);
      const ins = r.insumos_barra as { nombre?: string; unidad?: string } | null;
      const arr = recMap.get(pid) || [];
      arr.push({
        nombre: ins?.nombre || 'Insumo',
        cantidad: Number(r.cantidad || 0),
        unidad: ins?.unidad || 'ml',
      });
      recMap.set(pid, arr);
    });

    const mappedProds: ProductoRecetaRow[] = (prodRows || []).map((p: Record<string, unknown>) => ({
      id: String(p.id),
      nombre: String(p.nombre),
      precio: Number(p.precio || 0),
      receta: recMap.get(String(p.id)) || [],
    }));
    setProductos(mappedProds);
    setProductoActivo((prev) => prev || (mappedProds.length > 0 ? mappedProds[0] : null));
    setInsumos((insRows || []) as InsumoRow[]);
    setMovimientos((movRows || []) as MovimientoFinRow[]);
  }, [supabase, soloMesas]);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  useEffect(() => {
    if (!eventoId) return;
    const ch = supabase
      .channel(`barra-live-${eventoId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ordenes', filter: `evento_id=eq.${eventoId}` },
        () => cargarTodo()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'insumos_barra', filter: `evento_id=eq.${eventoId}` },
        () => cargarTodo()
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'movimientos_financieros',
          filter: `evento_id=eq.${eventoId}`,
        },
        () => cargarTodo()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [eventoId, supabase, cargarTodo]);

  const productosById = useMemo(() => {
    const m = new Map<string, ProductoRecetaRow>();
    productos.forEach((p) => m.set(p.id, p));
    return m;
  }, [productos]);

  const insumosBajos = useMemo(
    () => insumos.filter((i) => Number(i.stock_actual) <= Number(i.stock_minimo)),
    [insumos]
  );

  const resumenFinanciero = useMemo(() => {
    const acc = {
      total: 0,
      EFECTIVO: 0,
      TRANSFERENCIA: 0,
      TARJETA: 0,
      EN_LINEA: 0,
      count: movimientos.length,
    };
    movimientos.forEach((m) => {
      const val = Number(m.monto || 0);
      acc.total += val;
      const k = m.metodo_pago.toUpperCase();
      if (k === 'EFECTIVO') acc.EFECTIVO += val;
      else if (k === 'TRANSFERENCIA') acc.TRANSFERENCIA += val;
      else if (k === 'TARJETA') acc.TARJETA += val;
      else if (k === 'EN_LINEA') acc.EN_LINEA += val;
    });
    return acc;
  }, [movimientos]);

  async function cambiarEstado(
    ord: OrdenRow,
    estado: string,
    opts?: { metodoPago?: MetodoPagoOpt; confirmarPago?: boolean }
  ) {
    // Si intentan entregar y aún no está cobrada (y total > 0), abrir modal de cobro obligatorio
    if (estado === 'ENTREGADA' && !ord.pagada && ord.total > 0 && !opts?.confirmarPago) {
      const defMethod: MetodoPagoOpt =
        ord.metodo_pago === 'TRANSFERENCIA' || ord.metodo_pago === 'TARJETA'
          ? (ord.metodo_pago as MetodoPagoOpt)
          : 'EFECTIVO';
      setCobroModal({ orden: ord, entregarDespues: true, metodo: defMethod });
      return;
    }

    setBusyAction(true);
    const { data, error } = await supabase.rpc('actualizar_estado_orden', {
      p_orden_id: ord.id,
      p_nuevo_estado: estado,
      p_metodo_pago: opts?.metodoPago || null,
      p_confirmar_pago: Boolean(opts?.confirmarPago),
    });
    setBusyAction(false);

    if (error) {
      setFeedback({ ok: false, msg: error.message });
    } else {
      const res = (data || {}) as { insumos_descontados?: boolean };
      const extra = res.insumos_descontados ? ' · Insumos descontados automáticamente.' : '';
      const paidMsg =
        estado === 'ENTREGADA' && opts?.confirmarPago
          ? ` · Cobro registrado (${opts.metodoPago || ord.metodo_pago} $${ord.total} MXN).`
          : '';
      setFeedback({ ok: true, msg: `Orden ${ord.codigo_retiro || ''} → ${estado}${extra}${paidMsg}` });
      setCobroModal(null);
      cargarTodo();
    }
  }

  async function confirmarSoloCobro(ord: OrdenRow, metodo: MetodoPagoOpt) {
    setBusyAction(true);
    const { error } = await supabase.rpc('registrar_cobro_orden', {
      p_orden_id: ord.id,
      p_metodo_pago: metodo,
    });
    setBusyAction(false);
    if (error) {
      setFeedback({ ok: false, msg: error.message });
    } else {
      setFeedback({
        ok: true,
        msg: `Cobro confirmado (${metodo} · $${ord.total} MXN) y registrado en finanzas.`,
      });
      setCobroModal(null);
      cargarTodo();
    }
  }

  async function reabastecerInsumo(ins: InsumoRow) {
    const delta = ins.unidad.toLowerCase() === 'ml' ? 1000 : 50;
    setBusyAction(true);
    const { error } = await supabase.rpc('reabastecer_insumo_barra', {
      p_insumo_id: ins.id,
      p_delta: delta,
    });
    setBusyAction(false);
    if (error) {
      setFeedback({ ok: false, msg: error.message });
    } else {
      setFeedback({ ok: true, msg: `+${delta} ${ins.unidad} agregados a ${ins.nombre}.` });
      cargarTodo();
    }
  }

  function procesarCodigoEscaneado(code: string) {
    const clean = code.trim().toUpperCase();
    setCodigoScan(clean);
    const found = ordenes.find((o) => (o.codigo_retiro || '').toUpperCase() === clean);
    if (found) {
      setFeedback({
        ok: true,
        msg: `Orden localizada: ${found.codigo_retiro} (${found.items
          .map((i) => `${i.cantidad}x ${i.nombre}`)
          .join(', ')}) · $${found.total} MXN · ${found.pagada ? 'PAGADA' : 'PENDIENTE DE COBRO'}`,
      });
    } else {
      setFeedback({ ok: false, msg: `No se encontró orden activa con código ${clean}` });
    }
  }

  async function toggleCamera() {
    if (cameraOn) {
      try {
        await scannerRef.current?.stop();
        scannerRef.current?.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
      setCameraOn(false);
      return;
    }
    setCameraOn(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('d3ko-barra-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          procesarCodigoEscaneado(decodedText);
          qr.stop().catch(() => {});
          setCameraOn(false);
        },
        () => {}
      );
    } catch {
      setCameraOn(false);
    }
  }

  useEffect(() => {
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  const ordenesFiltradas = codigoScan.trim()
    ? ordenes.filter((o) =>
        (o.codigo_retiro || '').toUpperCase().includes(codigoScan.trim().toUpperCase())
      )
    : ordenes;

  return (
    <div className="space-y-6 deko-enter">
      {/* Alertas de stock bajo en barra */}
      {!soloMesas && insumosBajos.length > 0 && (
        <section className="rounded-2xl border-2 border-[#FF4D2E]/80 bg-[#FF4D2E]/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#FF4D2E]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Alerta de stock bajo en barra ({insumosBajos.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {insumosBajos.map((ins) => (
              <div
                key={ins.id}
                className="flex items-center gap-2 rounded-xl border border-[#FF4D2E]/50 bg-black/50 px-3 py-1.5 text-xs"
              >
                <span className="font-bold">{ins.nombre}:</span>
                <span className="font-mono text-[#FF4D2E] font-bold">
                  {ins.stock_actual}/{ins.stock_minimo} {ins.unidad}
                </span>
                <button
                  type="button"
                  data-compact="true"
                  disabled={busyAction}
                  onClick={() => reabastecerInsumo(ins)}
                  className="ml-1 inline-flex items-center gap-0.5 rounded bg-[#6ABD45] px-2 py-0.5 text-[10px] font-extrabold text-black"
                >
                  <Plus className="h-3 w-3" />
                  {ins.unidad.toLowerCase() === 'ml' ? '1L' : '50'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Resumen financiero en vivo (cobros confirmados de barra) */}
      {!soloMesas && (
        <section className="deko-card p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-[#6ABD45]" />
              <h2 className="disp text-base">CAJA DE BARRA EN VIVO</h2>
            </div>
            <span className="text-[11px] opacity-65">{resumenFinanciero.count} cobros registrados</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-xl border border-[#6ABD45]/50 bg-black/40 p-3">
              <p className="text-[10px] uppercase tracking-wider opacity-65">Total cobrado</p>
              <p className="disp text-xl font-extrabold text-[#C9F72D]">
                ${resumenFinanciero.total.toLocaleString('es-MX')}
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/40 p-3">
              <p className="text-[10px] uppercase tracking-wider opacity-65">Efectivo</p>
              <p className="text-base font-extrabold">
                ${resumenFinanciero.EFECTIVO.toLocaleString('es-MX')}
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/40 p-3">
              <p className="text-[10px] uppercase tracking-wider opacity-65">Transferencia</p>
              <p className="text-base font-extrabold">
                ${resumenFinanciero.TRANSFERENCIA.toLocaleString('es-MX')}
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/40 p-3">
              <p className="text-[10px] uppercase tracking-wider opacity-65">Tarjeta / En línea</p>
              <p className="text-base font-extrabold">
                ${(resumenFinanciero.TARJETA + resumenFinanciero.EN_LINEA).toLocaleString('es-MX')}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Lector QR / código de pedidos en barra */}
      <section className="deko-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="disp text-lg">
              {soloMesas ? 'ÓRDENES EN VIVO POR MESA QR' : 'LECTOR QR Y COLA DE PEDIDOS EN BARRA'}
            </h2>
            <p className="text-[11px] opacity-65">
              Toca cualquier bebida de una orden para ver su receta exacta. Al marcar <strong>Lista</strong> se
              descuentan insumos; al <strong>Entregar</strong> se exige cobro confirmado.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleCamera}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9F72D] px-3.5 py-2 text-xs font-bold uppercase text-black transition active:scale-[0.97]"
            >
              {cameraOn ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              {cameraOn ? 'Cerrar lector' : 'Escanear QR pedido'}
            </button>
            <button
              type="button"
              data-compact="true"
              onClick={cargarTodo}
              className="rounded-xl border border-[#067432] p-2 text-[#6ABD45]"
              aria-label="Actualizar"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className={cameraOn ? 'overflow-hidden rounded-xl border border-[#C9F72D]/60 bg-black p-2' : 'hidden'}>
          <div id="d3ko-barra-qr-reader" className="mx-auto max-w-xs" />
        </div>

        <div className="flex gap-2">
          <input
            value={codigoScan}
            onChange={(e) => setCodigoScan(e.target.value)}
            placeholder="Filtrar o pegar código de pedido (ej. BAR-A1B2C)..."
            className="flex-1 rounded-xl border border-white/20 bg-black px-3.5 py-2 text-xs font-mono uppercase outline-none focus:border-[#6ABD45]"
          />
          {codigoScan && (
            <button
              type="button"
              data-compact="true"
              onClick={() => setCodigoScan('')}
              className="rounded-xl border border-white/20 px-3 text-xs"
            >
              Limpiar
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`flex items-center gap-2 rounded-xl border p-3 text-xs ${
              feedback.ok
                ? 'border-[#6ABD45]/60 bg-[#6ABD45]/10 text-[#6ABD45]'
                : 'border-[#BD9945]/60 bg-[#BD9945]/10 text-[#BD9945]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedback.msg}</span>
          </div>
        )}

        <div className="space-y-2.5">
          {ordenesFiltradas.length === 0 ? (
            <p className="py-4 text-center text-xs opacity-60">
              No hay órdenes activas en este momento. Haz un pedido de prueba desde Pedir (`/`).
            </p>
          ) : (
            ordenesFiltradas.map((ord, idx) => (
              <div
                key={ord.id}
                className={`space-y-2.5 rounded-xl border p-4 text-xs ${
                  ord.prioridad > 0 && ord.estado !== 'ENTREGADA'
                    ? 'border-2 border-[#C9F72D] bg-[#C9F72D]/10 shadow-[0_0_18px_rgba(201,247,45,0.2)]'
                    : 'border-[#067432]/60 bg-black/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <p className="flex flex-wrap items-center gap-2 font-bold">
                      {ord.estado !== 'ENTREGADA' && (
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono">
                          #{idx + 1}
                        </span>
                      )}
                      <QrCode className="h-3.5 w-3.5 text-[#6ABD45]" />
                      {ord.tipo_entrega === 'MESA'
                        ? `Mesa ${ord.mesa_codigo || 'QR'} · ${ord.codigo_retiro}`
                        : `Barra · ${ord.codigo_retiro}`}
                      {ord.prioridad > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#C9F72D] px-2.5 py-0.5 text-[10px] font-extrabold text-black">
                          <Zap className="h-3 w-3" />
                          SIN FILA · PRIMERO
                        </span>
                      )}
                      {ord.beneficio_etiqueta && ord.prioridad === 0 && (
                        <span className="rounded-full border border-[#6ABD45] px-2 py-0.5 text-[10px] font-bold text-[#6ABD45]">
                          {ord.beneficio_etiqueta}
                        </span>
                      )}
                      {ord.pagada || ord.total <= 0 ? (
                        <span className="rounded-full bg-[#6ABD45]/20 border border-[#6ABD45] px-2 py-0.5 text-[10px] font-extrabold text-[#6ABD45]">
                          ✓ {ord.total <= 0 ? 'CORTESÍA $0' : `PAGADA · ${ord.metodo_pago}`}
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#BD9945]/20 border border-[#BD9945] px-2 py-0.5 text-[10px] font-extrabold text-[#BD9945]">
                          ⏳ COBRAR ${ord.total} MXN
                        </span>
                      )}
                    </p>

                    {/* Bebidas clicables para ver receta multiplicada al instante */}
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {ord.items.map((it, i) => {
                        const isOpen =
                          itemRecetaAbierta?.ordenId === ord.id &&
                          itemRecetaAbierta?.productoId === it.producto_id;
                        return (
                          <button
                            key={`${ord.id}-${it.producto_id}-${i}`}
                            type="button"
                            data-compact="true"
                            onClick={() =>
                              setItemRecetaAbierta(
                                isOpen
                                  ? null
                                  : { ordenId: ord.id, productoId: it.producto_id, cantidad: it.cantidad }
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                              isOpen
                                ? 'border-[#C9F72D] bg-[#C9F72D]/15 text-[#C9F72D]'
                                : 'border-white/20 bg-white/5 hover:border-[#6ABD45]'
                            }`}
                            title="Toca para ver la receta exacta de este trago"
                          >
                            {it.cantidad}× {it.nombre}
                          </button>
                        );
                      })}
                      <span className="self-center text-[11px] opacity-70 ml-1">
                        · Total: <strong>${ord.total} MXN</strong>
                        {ord.descuento_aplicado > 0 ? ` (Desc -$${ord.descuento_aplicado})` : ''}
                        {ord.insumos_descontados ? ' · Stock descontado' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg border border-[#BD9945]/50 px-2.5 py-1 text-[10px] font-bold text-[#BD9945]">
                      {ord.estado}
                    </span>
                    {!ord.pagada && ord.total > 0 && ord.estado !== 'CANCELADA' && (
                      <button
                        type="button"
                        data-compact="true"
                        disabled={busyAction}
                        onClick={() =>
                          setCobroModal({
                            orden: ord,
                            entregarDespues: false,
                            metodo:
                              ord.metodo_pago === 'TRANSFERENCIA' || ord.metodo_pago === 'TARJETA'
                                ? (ord.metodo_pago as MetodoPagoOpt)
                                : 'EFECTIVO',
                          })
                        }
                        className="rounded-lg border border-[#C9F72D] px-2.5 py-1.5 text-[10px] font-extrabold text-[#C9F72D]"
                      >
                        Cobrar
                      </button>
                    )}
                    <button
                      type="button"
                      data-compact="true"
                      disabled={busyAction}
                      onClick={() => cambiarEstado(ord, 'PREPARANDO')}
                      className="rounded-lg border border-white/20 px-2.5 py-1.5 text-[10px] hover:border-[#C9F72D]"
                    >
                      Preparando
                    </button>
                    <button
                      type="button"
                      data-compact="true"
                      disabled={busyAction}
                      onClick={() => cambiarEstado(ord, 'LISTA')}
                      className="rounded-lg border border-white/20 px-2.5 py-1.5 text-[10px] hover:border-[#6ABD45]"
                    >
                      Lista
                    </button>
                    <button
                      type="button"
                      data-compact="true"
                      disabled={busyAction}
                      onClick={() => cambiarEstado(ord, 'ENTREGADA')}
                      className="rounded-lg bg-[#6ABD45] px-3 py-1.5 text-[10px] font-extrabold text-black"
                    >
                      {ord.pagada || ord.total <= 0 ? 'Entregada' : 'Cobrar y entregar'}
                    </button>
                  </div>
                </div>

                {/* Ficha desplegable de receta multiplicada por cantidad dentro de la comanda */}
                {itemRecetaAbierta?.ordenId === ord.id && (() => {
                  const prod = productosById.get(itemRecetaAbierta.productoId);
                  if (!prod) return null;
                  return (
                    <div className="rounded-xl border border-[#C9F72D]/50 bg-black/75 p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#C9F72D]">
                          Receta para {itemRecetaAbierta.cantidad}× {prod.nombre}
                        </p>
                        <button
                          type="button"
                          data-compact="true"
                          onClick={() => setItemRecetaAbierta(null)}
                          className="text-[10px] opacity-70 hover:opacity-100"
                        >
                          Cerrar
                        </button>
                      </div>
                      {prod.receta.length === 0 ? (
                        <p className="text-[11px] opacity-65">Sin ingredientes configurados aún.</p>
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                          {prod.receta.map((r, rIdx) => (
                            <div
                              key={rIdx}
                              className="flex items-center justify-between rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px]"
                            >
                              <span>{r.nombre}</span>
                              <span className="font-mono font-extrabold text-[#6ABD45]">
                                {r.cantidad * itemRecetaAbierta.cantidad} {r.unidad}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recetas al tocar producto + Materia prima con barras de nivel y reabasto */}
      {!soloMesas && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="deko-card p-5 space-y-3">
            <h2 className="disp text-lg">RECETARIO OFICIAL DE BARRA</h2>
            <div className="grid gap-2">
              {productos.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  data-compact="true"
                  onClick={() => setProductoActivo(prod)}
                  className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                    productoActivo?.id === prod.id
                      ? 'border-[#6ABD45] bg-[#6ABD45]/10'
                      : 'border-white/10 bg-black/40 hover:border-white/30'
                  }`}
                >
                  <span className="font-bold">{prod.nombre}</span>
                  <span className="text-[#6ABD45] font-bold">${prod.precio} MXN</span>
                </button>
              ))}
            </div>
            {productoActivo && (
              <div className="mt-3 rounded-xl border border-[#BD9945]/50 bg-black/60 p-4">
                <p className="text-[10px] font-bold tracking-widest text-[#BD9945]">
                  RECETA POR UNIDAD · {productoActivo.nombre}
                </p>
                {productoActivo.receta.length === 0 ? (
                  <p className="mt-2 text-xs opacity-60">Sin insumos vinculados aún.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs">
                    {productoActivo.receta.map((r, idx) => (
                      <li key={idx} className="flex justify-between">
                        <span>{r.nombre}</span>
                        <span className="font-bold text-[#6ABD45]">
                          {r.cantidad} {r.unidad}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <section className="deko-card p-5 space-y-3">
            <h2 className="disp text-lg">MATERIA PRIMA EN BARRA (EN VIVO)</h2>
            <div className="space-y-2.5">
              {insumos.map((ins) => {
                const actual = Number(ins.stock_actual);
                const min = Math.max(1, Number(ins.stock_minimo));
                const bajo = actual <= Number(ins.stock_minimo);
                const pct = Math.min(100, Math.round((actual / (min * 3)) * 100));
                return (
                  <div
                    key={ins.id}
                    className={`rounded-xl border px-4 py-3 text-xs space-y-2 ${
                      bajo ? 'border-[#FF4D2E]/70 bg-[#FF4D2E]/10' : 'border-white/10 bg-black/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold">
                        {bajo && <AlertTriangle className="h-4 w-4 text-[#FF4D2E]" />}
                        <span>{ins.nombre}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={bajo ? 'font-extrabold text-[#FF4D2E]' : 'font-bold text-[#6ABD45]'}>
                          {actual} {ins.unidad}
                        </span>
                        <button
                          type="button"
                          data-compact="true"
                          disabled={busyAction}
                          onClick={() => reabastecerInsumo(ins)}
                          className="inline-flex items-center gap-0.5 rounded border border-[#6ABD45]/60 px-2 py-0.5 text-[10px] font-bold text-[#6ABD45] hover:bg-[#6ABD45] hover:text-black"
                          title="Sumar reabasto rápido"
                        >
                          <Plus className="h-3 w-3" />
                          {ins.unidad.toLowerCase() === 'ml' ? '1L' : '50'}
                        </button>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: bajo ? '#FF4D2E' : '#6ABD45',
                        }}
                      />
                    </div>
                    <p className="text-[10px] opacity-60">
                      Mínimo de alerta: {ins.stock_minimo} {ins.unidad}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Modal de confirmación de cobro obligatorio antes de entregar */}
      {cobroModal && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 p-4"
          onClick={() => !busyAction && setCobroModal(null)}
        >
          <div
            className="deko-card w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[#C9F72D]">
                {cobroModal.entregarDespues ? 'Confirmar cobro para entregar' : 'Registrar cobro de orden'}
              </p>
              <button
                type="button"
                data-compact="true"
                onClick={() => setCobroModal(null)}
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-white/15 bg-black/50 p-4 text-center space-y-1">
              <p className="text-xs opacity-70">
                Orden {cobroModal.orden.codigo_retiro} ·{' '}
                {cobroModal.orden.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(', ')}
              </p>
              <p className="disp text-3xl font-extrabold text-[#C9F72D]">
                ${cobroModal.orden.total} MXN
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">
                ¿Cómo pagó el cliente?
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'EFECTIVO', label: 'Efectivo', icon: Banknote },
                    { id: 'TRANSFERENCIA', label: 'Transfer.', icon: Smartphone },
                    { id: 'TARJETA', label: 'Tarjeta', icon: CreditCard },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = cobroModal.metodo === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-compact="true"
                      onClick={() => setCobroModal({ ...cobroModal, metodo: m.id })}
                      className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-3 text-xs font-extrabold transition ${
                        active
                          ? 'border-[#C9F72D] bg-[#C9F72D] text-black'
                          : 'border-white/20 bg-black/40 hover:border-white/50'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={busyAction}
              onClick={() => {
                if (cobroModal.entregarDespues) {
                  cambiarEstado(cobroModal.orden, 'ENTREGADA', {
                    metodoPago: cobroModal.metodo,
                    confirmarPago: true,
                  });
                } else {
                  confirmarSoloCobro(cobroModal.orden, cobroModal.metodo);
                }
              }}
              className="w-full rounded-xl bg-[#6ABD45] py-3 text-xs font-extrabold uppercase tracking-wider text-black disabled:opacity-50"
            >
              {busyAction
                ? 'Registrando...'
                : cobroModal.entregarDespues
                  ? `Confirmar cobro (${cobroModal.metodo}) y Entregar`
                  : `Confirmar cobro (${cobroModal.metodo})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
