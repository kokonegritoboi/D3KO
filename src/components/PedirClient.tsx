'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { QrCodeBox } from '@/components/QrCodeBox';
import { extractDiscountPct, getBenefitMeta } from '@/lib/beneficios-nativos';
import {
  BellRing,
  Camera,
  CameraOff,
  Check,
  Clock,
  GlassWater,
  MapPin,
  Minus,
  Plus,
  QrCode,
  Spade,
  Sparkles,
  Zap,
} from 'lucide-react';

interface ProductoRow {
  id: string;
  nombre: string;
  categoria: string;
  precio: number;
}

interface BeneficioDisponible {
  id: string;
  codigo_canje: string;
  titulo: string;
  tipo: string;
  valor_beneficio: number;
}

interface MiOrdenActiva {
  id: string;
  codigo_retiro: string;
  tipo_entrega: string;
  estado: string;
  total: number;
  prioridad: number;
  beneficio_etiqueta: string | null;
  descuento_aplicado: number;
  created_at: string;
}

function PedirInner() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const mesaFromUrl = searchParams.get('mesa');
  const beneficioFromUrl = searchParams.get('beneficio');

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

  // Beneficios nativos de ruleta disponibles para aplicar al pedido
  const [beneficios, setBeneficios] = useState<BeneficioDisponible[]>([]);
  const [selectedGiroId, setSelectedGiroId] = useState<string | null>(beneficioFromUrl);

  // Fila automática y pedidos activos en vivo
  const [misOrdenes, setMisOrdenes] = useState<MiOrdenActiva[]>([]);
  const [ultimaPosicion, setUltimaPosicion] = useState<number | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  useEffect(() => {
    if (mesaFromUrl) {
      setMesaEscaneada(mesaFromUrl.toUpperCase());
      setTipoEntrega('MESA');
    }
  }, [mesaFromUrl]);

  useEffect(() => {
    if (beneficioFromUrl) {
      setSelectedGiroId(beneficioFromUrl);
    }
  }, [beneficioFromUrl]);

  const cargarBeneficiosYOrdenes = useCallback(
    async (evId: string, uid: string | null) => {
      if (!uid) return;

      const [{ data: gRows }, { data: oRows }] = await Promise.all([
        supabase
          .from('eko_ruleta_giros')
          .select('id, codigo_canje, canjeado, eko_ruleta_premios(titulo, tipo, valor_beneficio)')
          .eq('canjeado', false)
          .order('created_at', { ascending: false })
          .limit(15),
        supabase
          .from('ordenes')
          .select(
            'id, codigo_retiro, tipo_entrega, estado, total, prioridad, beneficio_etiqueta, descuento_aplicado, created_at'
          )
          .eq('evento_id', evId)
          .eq('auth_user_id', uid)
          .in('estado', ['PENDIENTE', 'PREPARANDO', 'LISTA'])
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      const mappedBeneficios: BeneficioDisponible[] = (gRows || [])
        .map((g: Record<string, unknown>) => {
          const p = g.eko_ruleta_premios as {
            titulo?: string;
            tipo?: string;
            valor_beneficio?: number;
          } | null;
          return {
            id: String(g.id),
            codigo_canje: String(g.codigo_canje),
            titulo: p?.titulo || 'Beneficio EKO',
            tipo: p?.tipo || 'OTRO',
            valor_beneficio: Number(p?.valor_beneficio || 0),
          };
        })
        .filter((b) => getBenefitMeta(b.tipo, b.titulo).appliesToOrder);

      setBeneficios(mappedBeneficios);
      if (beneficioFromUrl && mappedBeneficios.some((b) => b.id === beneficioFromUrl)) {
        setSelectedGiroId(beneficioFromUrl);
      }

      setMisOrdenes((oRows || []) as MiOrdenActiva[]);
    },
    [supabase, beneficioFromUrl]
  );

  useEffect(() => {
    async function load() {
      const [{ data: ev }, { data: authData }] = await Promise.all([
        supabase
          .from('eventos')
          .select('*')
          .eq('estado', 'ACTIVO')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.auth.getUser(),
      ]);

      const uid = authData.user?.id ?? null;
      setUserId(uid);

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
      await cargarBeneficiosYOrdenes(ev.id, uid);
      setLoading(false);
    }
    load();
  }, [supabase, cargarBeneficiosYOrdenes]);

  // Suscripción en tiempo real para actualizar estado de mis pedidos (PENDIENTE -> PREPARANDO -> LISTA)
  useEffect(() => {
    if (!eventoId || !userId) return;
    const ch = supabase
      .channel(`mis-ordenes-${eventoId}-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ordenes',
          filter: `auth_user_id=eq.${userId}`,
        },
        () => {
          cargarBeneficiosYOrdenes(eventoId, userId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
  }, [eventoId, userId, supabase, cargarBeneficiosYOrdenes]);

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

  const subtotal = productos.reduce((acc, p) => acc + (carrito[p.id] || 0) * Number(p.precio), 0);
  const totalItems = Object.values(carrito).reduce((a, b) => a + b, 0);

  const activeBenefit = useMemo(
    () => beneficios.find((b) => b.id === selectedGiroId) || null,
    [beneficios, selectedGiroId]
  );

  const previewDiscount = useMemo(() => {
    if (!activeBenefit || subtotal <= 0) return 0;
    const meta = getBenefitMeta(activeBenefit.tipo, activeBenefit.titulo);
    if (meta.tipo === 'DESCUENTO') {
      const pct = extractDiscountPct(activeBenefit.titulo, activeBenefit.valor_beneficio);
      return Math.round((subtotal * pct) / 100);
    }
    if (meta.tipo === 'TRAGO_GRATIS' || meta.tipo === 'SHOT_GRATIS') {
      const selectedPrices = productos
        .filter((p) => (carrito[p.id] || 0) > 0)
        .map((p) => Number(p.precio));
      return selectedPrices.length > 0 ? Math.min(...selectedPrices) : 0;
    }
    return 0;
  }, [activeBenefit, subtotal, productos, carrito]);

  const finalTotal = Math.max(0, subtotal - previewDiscount);

  function cambiarCantidad(id: string, delta: number) {
    setCarrito((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta),
    }));
  }

  async function confirmarPedido() {
    if (!eventoId || subtotal <= 0) return;
    if (tipoEntrega === 'MESA' && !mesaEscaneada) {
      setOrderError('Escanea primero el QR de tu mesa para pedir a mesa.');
      return;
    }

    // Solicita permiso de notificación para avisar cuando el pedido esté listo en barra
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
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
      p_giro_id: activeBenefit ? activeBenefit.id : null,
    });

    setSubmitting(false);

    if (error) {
      setOrderError(error.message);
      return;
    }

    const res = data as {
      orden_id: string;
      codigo_retiro: string;
      total: number;
      tipo_entrega: string;
      prioridad: number;
      beneficio_etiqueta: string | null;
      descuento: number;
      posicion_fila: number;
    };

    setUltimaPosicion(res.posicion_fila ?? 1);
    setCarrito({});
    setSelectedGiroId(null);

    // Agregar inmediatamente al tracker local en caso de usuarios sin sesión o antes del realtime
    setMisOrdenes((prev) => [
      {
        id: res.orden_id,
        codigo_retiro: res.codigo_retiro,
        tipo_entrega: res.tipo_entrega,
        estado: 'PENDIENTE',
        total: Number(res.total),
        prioridad: Number(res.prioridad || 0),
        beneficio_etiqueta: res.beneficio_etiqueta || null,
        descuento_aplicado: Number(res.descuento || 0),
        created_at: new Date().toISOString(),
      },
      ...prev.filter((o) => o.id !== res.orden_id),
    ]);

    if (eventoId && userId) {
      cargarBeneficiosYOrdenes(eventoId, userId);
    }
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
            href="/karta"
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
      {/* Tracker en vivo de pedidos del usuario en la fila de barra */}
      {misOrdenes.length > 0 && (
        <section className="space-y-3">
          {misOrdenes.map((ord) => {
            const isLista = ord.estado === 'LISTA';
            const isPrep = ord.estado === 'PREPARANDO';
            return (
              <div
                key={ord.id}
                className={`deko-card deko-card-pop p-5 flex flex-col items-center justify-between gap-4 sm:flex-row ${
                  isLista
                    ? 'border-2 border-[#C9F72D] bg-[#C9F72D]/15 shadow-[0_0_24px_rgba(201,247,45,0.28)]'
                    : ord.prioridad > 0
                      ? 'border-2 border-[#C9F72D]/60 bg-[#C9F72D]/[0.06]'
                      : 'border-[#BD9945]/70 bg-[#BD9945]/10'
                }`}
              >
                <div className="space-y-2 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-extrabold tracking-widest ${
                        isLista
                          ? 'bg-[#C9F72D] text-black'
                          : isPrep
                            ? 'bg-[#6ABD45]/20 border border-[#6ABD45] text-[#6ABD45]'
                            : 'bg-[#BD9945]/20 border border-[#BD9945] text-[#BD9945]'
                      }`}
                    >
                      {isLista && <BellRing className="h-3 w-3" />}
                      {isLista
                        ? '¡LISTO PARA RECOGER!'
                        : isPrep
                          ? 'EN PREPARACIÓN'
                          : `EN FILA${ultimaPosicion ? ` · #${ultimaPosicion}` : ''}`}
                    </span>
                    {ord.prioridad > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C9F72D] px-2.5 py-0.5 text-[10px] font-extrabold text-black">
                        <Zap className="h-3 w-3" />
                        SIN FILA · PRIORIDAD #1
                      </span>
                    )}
                    {ord.beneficio_etiqueta && ord.prioridad === 0 && (
                      <span className="rounded-full border border-[#6ABD45] px-2.5 py-0.5 text-[10px] font-bold text-[#6ABD45]">
                        {ord.beneficio_etiqueta}
                      </span>
                    )}
                  </div>

                  <p className="disp text-2xl text-[#EBF1FF]">{ord.codigo_retiro}</p>
                  <p className="text-xs text-[#EBF1FF]/80">
                    Total: <strong className="text-[#C9F72D]">${ord.total} MXN</strong>
                    {ord.descuento_aplicado > 0 && (
                      <span className="ml-1.5 text-[#6ABD45]">
                        (ahorraste ${ord.descuento_aplicado})
                      </span>
                    )}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-xs text-[#EBF1FF]/75">
                    <Clock className="h-3.5 w-3.5 text-[#C9F72D]" />
                    {isLista
                      ? 'Pasa directo a barra y muestra este código para recoger.'
                      : 'Agregado automático a la fila de barra. Te avisaremos en cuanto esté listo.'}
                  </p>
                </div>

                <div className="flex items-center justify-center">
                  <QrCodeBox value={ord.codigo_retiro} size={140} label={ord.codigo_retiro} />
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section className="deko-card deko-bracket p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#6ABD45]">
              [ PEDIDOS EN VIVO · FILA AUTOMÁTICA ]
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
              className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold tracking-wider transition active:scale-[0.97] ${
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
              className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-bold tracking-wider transition active:scale-[0.97] ${
                tipoEntrega === 'BARRA'
                  ? 'border-[#BD9945] bg-[#BD9945] text-black'
                  : 'border-[#067432] text-[#EBF1FF]/75 hover:border-[#BD9945]'
              }`}
            >
              [ RETIRO BARRA ]
            </button>
          </div>
        </div>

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
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#C9F72D] px-4 py-2.5 text-xs font-bold uppercase text-black transition active:scale-[0.97]"
            >
              {scannerOpen ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
              {scannerOpen ? 'Cerrar cámara' : mesaEscaneada ? 'Cambiar mesa (QR)' : 'Escanear QR de mesa'}
            </button>
          </div>
        )}

        <div className={scannerOpen ? 'overflow-hidden rounded-xl border border-[#C9F72D]/60 bg-black p-2' : 'hidden'}>
          <div id="d3ko-mesa-qr-reader" className="mx-auto max-w-xs" />
        </div>
        {scanError && <p className="text-xs text-[#BD9945]">{scanError}</p>}
      </section>

      {/* Selector de beneficios ganados en la ruleta EKO (agrupados por tipo, sin desbordes en móvil) */}
      {beneficios.length > 0 && (() => {
        const grouped = Array.from(
          beneficios.reduce((map, b) => {
            const key = `${b.tipo}::${b.titulo}`;
            const curr = map.get(key);
            if (!curr) {
              map.set(key, { sample: b, ids: [b.id] });
            } else {
              curr.ids.push(b.id);
            }
            return map;
          }, new Map<string, { sample: BeneficioDisponible; ids: string[] }>())
            .values()
        );

        return (
          <section className="deko-card p-4 sm:p-5 space-y-3 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-[#C9F72D]">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Aplica un beneficio ({beneficios.length})</span>
              </p>
              {selectedGiroId && (
                <button
                  type="button"
                  data-compact="true"
                  onClick={() => setSelectedGiroId(null)}
                  className="px-3 py-1 text-[11px] font-bold opacity-85 hover:opacity-100"
                >
                  Quitar beneficio
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {grouped.map(({ sample, ids }) => {
                const meta = getBenefitMeta(sample.tipo, sample.titulo);
                const selected = Boolean(selectedGiroId && ids.includes(selectedGiroId));
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setSelectedGiroId(selected ? null : ids[0])}
                    className={`deko-benefit-card flex w-full min-h-[60px] items-center justify-between gap-3 p-3 text-left overflow-hidden ${
                      selected ? 'deko-benefit-card-selected' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-current/20 text-lg">
                        {meta.icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-extrabold leading-snug truncate">
                            {sample.titulo}
                          </p>
                          {ids.length > 1 && (
                            <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold bg-current/15">
                              ×{ids.length}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] opacity-70 truncate">
                          {meta.description}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`deko-benefit-check flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                        selected ? 'deko-benefit-check-on' : 'opacity-35'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}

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
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 text-[#EBF1FF] transition active:scale-90 disabled:opacity-30"
                      aria-label="Restar"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-7 text-center text-sm font-bold">{qty}</span>
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(prod.id, 1)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#6ABD45] text-black transition active:scale-90"
                      aria-label="Sumar"
                    >
                      <Plus className="h-4 w-4" />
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
                className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-bold tracking-wider transition active:scale-[0.97] ${
                  metodoPago === m
                    ? 'border-[#EBF1FF] bg-[#EBF1FF] text-black'
                    : 'border-white/20 text-[#EBF1FF]/70'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          {activeBenefit && (
            <p className="text-xs font-bold text-[#C9F72D]">
              Beneficio activo: {activeBenefit.titulo}
              {previewDiscount > 0 ? ` (−$${previewDiscount} MXN)` : ' (Prioridad #1 en barra)'}
            </p>
          )}
          {orderError && <p className="text-xs text-[#BD9945]">{orderError}</p>}
        </div>

        <button
          type="button"
          onClick={confirmarPedido}
          disabled={submitting || subtotal <= 0 || (tipoEntrega === 'MESA' && !mesaEscaneada)}
          className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#6ABD45] px-7 py-3.5 text-sm font-bold uppercase tracking-wider text-black transition active:scale-[0.97] disabled:opacity-35"
        >
          <GlassWater className="h-4 w-4" />
          {submitting
            ? 'Enviando a fila...'
            : `Ordenar ${totalItems > 0 ? `(${totalItems})` : ''} · $${finalTotal} MXN`}
        </button>
      </section>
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
