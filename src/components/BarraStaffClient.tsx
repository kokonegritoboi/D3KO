'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { AlertTriangle, Camera, CameraOff, CheckCircle2, QrCode, RefreshCw, Zap } from 'lucide-react';

interface OrdenRow {
  id: string;
  tipo_entrega: string;
  codigo_retiro: string | null;
  estado: string;
  total: number;
  metodo_pago: string;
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

export function BarraStaffClient({ soloMesas = false }: { soloMesas?: boolean }) {
  const supabase = createClient();
  const [eventoId, setEventoId] = useState<string | null>(null);
  const [ordenes, setOrdenes] = useState<OrdenRow[]>([]);
  const [productos, setProductos] = useState<ProductoRecetaRow[]>([]);
  const [insumos, setInsumos] = useState<InsumoRow[]>([]);
  const [productoActivo, setProductoActivo] = useState<ProductoRecetaRow | null>(null);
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

    const [{ data: ordRows }, { data: prodRows }, { data: recRows }, { data: insRows }] =
      await Promise.all([
        supabase
          .from('ordenes')
          .select(
            'id, tipo_entrega, codigo_retiro, estado, total, metodo_pago, prioridad, beneficio_etiqueta, descuento_aplicado, created_at, mesas(codigo), orden_items(cantidad, producto_id, productos_menu(nombre))'
          )
          .eq('evento_id', ev.id)
          .order('created_at', { ascending: false })
          .limit(30),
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
      const aDone = a.estado === 'ENTREGADA' ? 1 : 0;
      const bDone = b.estado === 'ENTREGADA' ? 1 : 0;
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
    if (mappedProds.length > 0 && !productoActivo) setProductoActivo(mappedProds[0]);
    setInsumos((insRows || []) as InsumoRow[]);
  }, [supabase, soloMesas, productoActivo]);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  useEffect(() => {
    if (!eventoId) return;
    const ch = supabase
      .channel(`barra-ordenes-${eventoId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'ordenes', filter: `evento_id=eq.${eventoId}` },
        () => cargarTodo()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [eventoId, supabase, cargarTodo]);

  async function cambiarEstado(ordenId: string, estado: string) {
    const { error } = await supabase.rpc('actualizar_estado_orden', {
      p_orden_id: ordenId,
      p_nuevo_estado: estado,
    });
    if (error) {
      setFeedback({ ok: false, msg: error.message });
    } else {
      setFeedback({ ok: true, msg: `Orden actualizada a ${estado}` });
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
          .join(', ')}) · $${found.total} MXN`,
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
      {/* Lector QR / código de pedidos en barra */}
      <section className="deko-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="disp text-lg">
              {soloMesas ? 'ÓRDENES EN VIVO POR MESA QR' : 'LECTOR QR Y COLA DE PEDIDOS EN BARRA'}
            </h2>
            <p className="text-[11px] text-[#EBF1FF]/60">
              Escanea el QR o código de retiro del cliente para despachar en segundos.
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

        <div className="space-y-2">
          {ordenesFiltradas.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#EBF1FF]/50">
              No hay órdenes activas en este momento. Haz un pedido de prueba desde Pedir (`/`).
            </p>
          ) : (
            ordenesFiltradas.map((ord, idx) => (
              <div
                key={ord.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs ${
                  ord.prioridad > 0 && ord.estado !== 'ENTREGADA'
                    ? 'border-2 border-[#C9F72D] bg-[#C9F72D]/10 shadow-[0_0_18px_rgba(201,247,45,0.2)]'
                    : 'border-[#067432]/60 bg-black/60'
                }`}
              >
                <div className="space-y-1">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    {ord.estado !== 'ENTREGADA' && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-[#EBF1FF]">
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
                  </p>
                  <p className="text-[11px] text-[#EBF1FF]/70">
                    {ord.items.map((i) => `${i.cantidad}x ${i.nombre}`).join(', ')} · ${ord.total}{' '}
                    MXN ({ord.metodo_pago})
                    {ord.descuento_aplicado > 0 ? ` · Desc: -$${ord.descuento_aplicado}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border border-[#BD9945]/50 px-2.5 py-1 text-[10px] font-bold text-[#BD9945]">
                    {ord.estado}
                  </span>
                  <button
                    type="button"
                    onClick={() => cambiarEstado(ord.id, 'PREPARANDO')}
                    className="rounded-lg border border-white/20 px-2.5 py-1.5 text-[10px] hover:border-[#C9F72D]"
                  >
                    Preparando
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarEstado(ord.id, 'LISTA')}
                    className="rounded-lg border border-white/20 px-2.5 py-1.5 text-[10px] hover:border-[#6ABD45]"
                  >
                    Lista
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarEstado(ord.id, 'ENTREGADA')}
                    className="rounded-lg bg-[#6ABD45] px-3 py-1.5 text-[10px] font-bold text-black"
                  >
                    Entregada
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Recetas al tocar producto + Materia prima (solo para Barra) */}
      {!soloMesas && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="deko-card p-5 space-y-3">
            <h2 className="disp text-lg">TOCA UN PRODUCTO PARA VER SU RECETA</h2>
            <div className="grid gap-2">
              {productos.map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setProductoActivo(prod)}
                  className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                    productoActivo?.id === prod.id
                      ? 'border-[#6ABD45] bg-[#6ABD45]/10'
                      : 'border-white/10 bg-black/50 hover:border-white/30'
                  }`}
                >
                  <span className="font-bold">{prod.nombre}</span>
                  <span className="text-[#6ABD45]">${prod.precio} MXN</span>
                </button>
              ))}
            </div>
            {productoActivo && (
              <div className="mt-3 rounded-xl border border-[#BD9945]/50 bg-black p-4">
                <p className="text-[10px] font-bold tracking-widest text-[#BD9945]">
                  RECETA OFICIAL · {productoActivo.nombre}
                </p>
                {productoActivo.receta.length === 0 ? (
                  <p className="mt-2 text-xs text-[#EBF1FF]/55">Sin insumos vinculados aún.</p>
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
            <h2 className="disp text-lg">MATERIA PRIMA EN BARRA</h2>
            <div className="space-y-2">
              {insumos.map((ins) => {
                const bajo = Number(ins.stock_actual) <= Number(ins.stock_minimo);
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
                      {ins.stock_actual} {ins.unidad}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
