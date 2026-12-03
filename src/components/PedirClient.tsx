'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { BarcodeBox } from '@/components/BarcodeBox';
import { QrCodeBox } from '@/components/QrCodeBox';
import {
  Camera,
  CameraOff,
  Clock,
  GlassWater,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Spade,
} from 'lucide-react';

interface ProductoRow {
  id: string;
  nombre: string;
  categoria: string;
  precio: number;
}

function PedirInner() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const mesaFromUrl = searchParams.get('mesa');

  const [eventoId, setEventoId] = useState<string | null>(null);
  const [eventoNombre, setEventoNombre] = useState('DEKO');
  const [sede, setSede] = useState('Bravos Drinks');
  const [hayEvento, setHayEvento] = useState(true);
  const [productos, setProductos] = useState<ProductoRow[]>([]);
  const [metodosPago, setMetodosPago] = useState<string[]>([
    'EFECTIVO',
    'TRANSFERENCIA',
    'TERMINAL',
  ]);
  const [loading, setLoading] = useState(true);

  const [tipoEntrega, setTipoEntrega] = useState<'MESA' | 'BARRA'>(
    mesaFromUrl ? 'MESA' : 'BARRA'
  );
  const [mesaEscaneada, setMesaEscaneada] = useState<string | null>(
    mesaFromUrl ? mesaFromUrl.toUpperCase() : null
  );
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [metodoPago, setMetodoPago] = useState('EFECTIVO');
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [ordenConfirmada, setOrdenConfirmada] = useState<{
    codigo: string;
    total: number;
    tipo: string;
    expira: string;
  } | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  useEffect(() => {
    if (mesaFromUrl) {
      setMesaEscaneada(mesaFromUrl.toUpperCase());
      setTipoEntrega('MESA');
    }
  }, [mesaFromUrl]);

  useEffect(() => {
    async function load() {
      const { data: ev } = await supabase
        .from('eventos')
        .select('*')
        .eq('estado', 'ACTIVO')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!ev) {
        setHayEvento(false);
        setLoading(false);
        return;
      }

      setHayEvento(true);
      setEventoId(ev.id);
      setEventoNombre(ev.nombre);
      setSede(ev.sede);
      if (Array.isArray(ev.metodos_pago_validados) && ev.metodos_pago_validados.length > 0) {
        setMetodosPago(ev.metodos_pago_validados);
        setMetodoPago(ev.metodos_pago_validados[0]);
      }

      const { data: prods } = await supabase
        .from('productos_menu')
        .select('id, nombre, categoria, precio')
        .eq('evento_id', ev.id)
        .eq('activo', true)
        .order('categoria', { ascending: true });

      setProductos((prods || []) as ProductoRow[]);
      setLoading(false);
    }
    load();
  }, [supabase]);

  const stopScanner = useCallback(async () => {
    try {
      await scannerRef.current?.stop();
      scannerRef.current?.clear();
    } catch {
      // ignore
    }
    scannerRef.current = null;
    setScannerOpen(false);
  }, []);

  async function toggleMesaScanner() {
    if (scannerOpen) {
      await stopScanner();
      return;
    }
    setScanError(null);
    setScannerOpen(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('d3ko-mesa-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          let detected = decodedText.trim();
          try {
            const url = new URL(decodedText);
            const param = url.searchParams.get('mesa');
            if (param) detected = param;
          } catch {
            // texto directo tipo M-01
          }
          setMesaEscaneada(detected.toUpperCase());
          setTipoEntrega('MESA');
          stopScanner();
        },
        () => {}
      );
    } catch (err: unknown) {
      setScannerOpen(false);
      setScanError(err instanceof Error ? err.message : 'No se pudo abrir la cámara');
    }
  }

  useEffect(() => {
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  const total = productos.reduce((acc, p) => acc + (carrito[p.id] || 0) * Number(p.precio), 0);
  const totalItems = Object.values(carrito).reduce((a, b) => a + b, 0);

  function cambiarCantidad(id: string, delta: number) {
    setCarrito((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta),
    }));
  }

  async function confirmarPedido() {
    if (!eventoId || total <= 0) return;
    if (tipoEntrega === 'MESA' && !mesaEscaneada) {
      setOrderError('Escanea primero el QR de tu mesa para pedir a mesa.');
      return;
    }

    setSubmitting(true);
    setOrderError(null);

    const items = Object.entries(carrito)
      .filter(([, qty]) => qty > 0)
      .map(([producto_id, cantidad]) => ({ producto_id, cantidad }));

    const { data, error } = await supabase.rpc('crear_orden_cliente', {
      p_evento_id: eventoId,
      p_tipo_entrega: tipoEntrega,
      p_mesa_codigo: tipoEntrega === 'MESA' ? mesaEscaneada : null,
      p_metodo_pago: metodoPago,
      p_items: items,
    });

    setSubmitting(false);

    if (error) {
      setOrderError(error.message);
      return;
    }

    const res = data as {
      codigo_retiro: string;
      total: number;
      tipo_entrega: string;
    };

    setOrdenConfirmada({
      codigo: res.codigo_retiro,
      total: Number(res.total),
      tipo: res.tipo_entrega,
      expira:
        res.tipo_entrega === 'BARRA'
          ? 'Muestra este QR o código de barras en barra (expira en 15 min)'
          : `Orden ligada automáticamente a tu mesa ${mesaEscaneada}`,
    });
    setCarrito({});
  }

  if (!loading && !hayEvento) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6 deko-enter">
        <section className="deko-card deko-bracket p-6 space-y-4">
          <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">
            [ SIN EVENTO ACTIVO ]
          </p>
          <h1 className="disp text-3xl text-[#EBF1FF]">LA BARRA DESCANSA HOY</h1>
          <p className="text-xs text-[#EBF1FF]/70">
            Mientras anunciamos la siguiente fecha de DEKO, entra al juego de cartas con tus amigos.
          </p>
          <Link
            href="/vas"
            className="inline-flex items-center gap-2 rounded-xl bg-[#C9F72D] px-5 py-3 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.97]"
          >
            <Spade className="h-4 w-4" />
            Jugar cartas ahora
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-6 deko-enter">
      <section className="deko-card deko-bracket p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#6ABD45]">
              [ PEDIDOS EN VIVO ]
            </p>
            <h1 className="disp mt-1 text-2xl sm:text-3xl text-[#EBF1FF]">{eventoNombre}</h1>
            <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[#EBF1FF]/65">
              <MapPin className="h-3.5 w-3.5 text-[#6ABD45]" />
              {sede}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTipoEntrega('MESA')}
              className={`rounded-xl border px-4 py-2 text-[11px] font-bold tracking-wider transition active:scale-[0.97] ${
                tipoEntrega === 'MESA'
                  ? 'border-[#6ABD45] bg-[#6ABD45] text-black'
                  : 'border-[#067432] text-[#EBF1FF]/75 hover:border-[#6ABD45]'
              }`}
            >
              [ MESA QR ]
            </button>
            <button
              type="button"
              onClick={() => setTipoEntrega('BARRA')}
              className={`rounded-xl border px-4 py-2 text-[11px] font-bold tracking-wider transition active:scale-[0.97] ${
                tipoEntrega === 'BARRA'
                  ? 'border-[#BD9945] bg-[#BD9945] text-black'
                  : 'border-[#067432] text-[#EBF1FF]/75 hover:border-[#BD9945]'
              }`}
            >
              [ RETIRO BARRA ]
            </button>
          </div>
        </div>

        {/* Estado de Mesa: SOLO por escaneo QR (sin selector manual) */}
        {tipoEntrega === 'MESA' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#067432]/40 pt-3">
            {mesaEscaneada ? (
              <div className="flex items-center gap-2 text-xs">
                <QrCode className="h-4 w-4 text-[#6ABD45]" />
                <span>
                  Mesa vinculada por QR:{' '}
                  <strong className="text-[#6ABD45]">{mesaEscaneada}</strong>
                </span>
              </div>
            ) : (
              <p className="text-xs text-[#BD9945]">
                Escanea el código QR de tu mesa para ligar tus pedidos automáticamente.
              </p>
            )}

            <button
              type="button"
              onClick={toggleMesaScanner}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C9F72D] px-3.5 py-2 text-[11px] font-bold uppercase text-black transition active:scale-[0.97]"
            >
              {scannerOpen ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
              {scannerOpen ? 'Cerrar cámara' : mesaEscaneada ? 'Cambiar mesa (QR)' : 'Escanear QR de mesa'}
            </button>
          </div>
        )}

        <div className={scannerOpen ? 'overflow-hidden rounded-xl border border-[#C9F72D]/60 bg-black p-2' : 'hidden'}>
          <div id="d3ko-mesa-qr-reader" className="mx-auto max-w-xs" />
        </div>
        {scanError && <p className="text-xs text-[#BD9945]">{scanError}</p>}
      </section>

      {/* Bento Grid de Menú */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <div className="deko-card col-span-full p-8 text-center text-xs text-[#EBF1FF]/50">
            Cargando carta de barra...
          </div>
        ) : (
          productos.map((prod) => {
            const qty = carrito[prod.id] || 0;
            return (
              <div
                key={prod.id}
                className={`deko-card deko-card-interactive flex flex-col justify-between p-4 ${
                  qty > 0 ? 'border-[#6ABD45] bg-[#6ABD45]/[0.07]' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded border border-[#067432] px-1.5 py-0.5 text-[9px] font-bold tracking-widest text-[#6ABD45]">
                      {prod.categoria}
                    </span>
                    <h2 className="disp mt-2 text-lg leading-tight">{prod.nombre}</h2>
                  </div>
                  <p className="disp text-lg text-[#6ABD45]">${Number(prod.precio)}</p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#067432]/40 pt-3">
                  <span className="text-[10px] text-[#EBF1FF]/55">MXN</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(prod.id, -1)}
                      disabled={qty === 0}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-[#EBF1FF] transition active:scale-90 disabled:opacity-30"
                      aria-label="Restar"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold">{qty}</span>
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(prod.id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6ABD45] text-black transition active:scale-90"
                      aria-label="Sumar"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      <section className="deko-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-widest text-[#EBF1FF]/55">Método de pago</p>
          <div className="flex flex-wrap gap-2">
            {metodosPago.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetodoPago(m)}
                className={`rounded-lg border px-3 py-1.5 text-[10px] font-bold tracking-wider transition active:scale-[0.97] ${
                  metodoPago === m
                    ? 'border-[#EBF1FF] bg-[#EBF1FF] text-black'
                    : 'border-white/20 text-[#EBF1FF]/70'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          {orderError && <p className="text-xs text-[#BD9945]">{orderError}</p>}
        </div>

        <button
          type="button"
          onClick={confirmarPedido}
          disabled={submitting || total <= 0 || (tipoEntrega === 'MESA' && !mesaEscaneada)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6ABD45] px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.97] disabled:opacity-35"
        >
          <GlassWater className="h-4 w-4" />
          {submitting
            ? 'Enviando...'
            : `Ordenar ${totalItems > 0 ? `(${totalItems})` : ''} · $${total} MXN`}
        </button>
      </section>

      {ordenConfirmada && (
        <section className="deko-card deko-card-pop border-[#BD9945] bg-[#BD9945]/10 p-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="space-y-1.5 text-center sm:text-left">
            <p className="text-[10px] font-bold tracking-widest text-[#BD9945]">
              ORDEN ENVIADA · ${ordenConfirmada.total} MXN
            </p>
            <p className="disp text-2xl">{ordenConfirmada.codigo}</p>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#EBF1FF]/80">
              <Clock className="h-3.5 w-3.5 text-[#BD9945]" />
              {ordenConfirmada.expira}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <QrCodeBox value={ordenConfirmada.codigo} size={120} label={ordenConfirmada.codigo} />
            <BarcodeBox value={ordenConfirmada.codigo} caption="RETIRO BARRA" />
          </div>
        </section>
      )}
    </main>
  );
}

export function PedirClient() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-[#EBF1FF]/50">Cargando carta...</div>}>
      <PedirInner />
    </Suspense>
  );
}
