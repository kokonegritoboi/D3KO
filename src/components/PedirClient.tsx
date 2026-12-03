'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { BarcodeBox } from '@/components/BarcodeBox';
import { Clock, GlassWater, MapPin, Minus, Plus, Spade } from 'lucide-react';

interface ProductoRow {
  id: string;
  nombre: string;
  categoria: string;
  precio: number;
}

interface MesaRow {
  id: string;
  codigo: string;
  nombre: string;
}

export function PedirClient() {
  const supabase = createClient();
  const [eventoNombre, setEventoNombre] = useState('DEKO');
  const [sede, setSede] = useState('Bravos Drinks');
  const [hayEvento, setHayEvento] = useState(true);
  const [productos, setProductos] = useState<ProductoRow[]>([]);
  const [mesas, setMesas] = useState<MesaRow[]>([]);
  const [metodosPago, setMetodosPago] = useState<string[]>(['EFECTIVO', 'TRANSFERENCIA', 'TERMINAL']);
  const [loading, setLoading] = useState(true);

  const [tipoEntrega, setTipoEntrega] = useState<'MESA' | 'BARRA'>('MESA');
  const [mesaCodigo, setMesaCodigo] = useState('M-01');
  const [metodoPago, setMetodoPago] = useState('EFECTIVO');
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [ordenConfirmada, setOrdenConfirmada] = useState<{
    codigo: string;
    total: number;
    expira: string;
  } | null>(null);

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
      setEventoNombre(ev.nombre);
      setSede(ev.sede);
      if (Array.isArray(ev.metodos_pago_validados) && ev.metodos_pago_validados.length > 0) {
        setMetodosPago(ev.metodos_pago_validados);
        setMetodoPago(ev.metodos_pago_validados[0]);
      }

      const [{ data: prods }, { data: ms }] = await Promise.all([
        supabase
          .from('productos_menu')
          .select('id, nombre, categoria, precio')
          .eq('evento_id', ev.id)
          .eq('activo', true)
          .order('categoria', { ascending: true }),
        supabase
          .from('mesas')
          .select('id, codigo, nombre')
          .eq('evento_id', ev.id)
          .order('codigo', { ascending: true }),
      ]);

      setProductos((prods || []) as ProductoRow[]);
      const mesasList = (ms || []) as MesaRow[];
      setMesas(mesasList);
      if (mesasList.length > 0) setMesaCodigo(mesasList[0].codigo);
      setLoading(false);
    }
    load();
  }, [supabase]);

  const total = productos.reduce((acc, p) => acc + (carrito[p.id] || 0) * Number(p.precio), 0);
  const totalItems = Object.values(carrito).reduce((a, b) => a + b, 0);

  function cambiarCantidad(id: string, delta: number) {
    setCarrito((prev) => ({
      ...prev,
      [id]: Math.max(0, (prev[id] || 0) + delta),
    }));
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
      expira: tipoEntrega === 'BARRA' ? 'Expira en 15 min en barra' : `Entrega directa en ${mesaCodigo}`,
    });
    setCarrito({});
  }

  if (!loading && !hayEvento) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 space-y-6">
        <section className="deko-card deko-bracket p-6 space-y-4">
          <p className="text-[10px] font-bold tracking-[0.22em] text-[#C9F72D]">[ SIN EVENTO ACTIVO ]</p>
          <h1 className="disp text-3xl text-[#EBF1FF]">LA BARRA DESCANSA HOY</h1>
          <p className="text-xs text-[#EBF1FF]/70">
            Mientras anunciamos la siguiente fecha de DEKO, puedes jugar al mazo de cartas VAS con
            tus amigos directo desde aquí.
          </p>
          <Link
            href="/vas"
            className="inline-flex items-center gap-2 rounded-xl bg-[#C9F72D] px-5 py-3 text-xs font-bold uppercase tracking-wider text-black"
          >
            <Spade className="h-4 w-4" />
            Jugar VAS ahora
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 space-y-6">
      {/* Cabecera táctica tipo tablero Aeonik + HUD */}
      <section className="deko-card deko-bracket p-5">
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
              className={`rounded-xl border px-4 py-2 text-[11px] font-bold tracking-wider transition ${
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
              className={`rounded-xl border px-4 py-2 text-[11px] font-bold tracking-wider transition ${
                tipoEntrega === 'BARRA'
                  ? 'border-[#BD9945] bg-[#BD9945] text-black'
                  : 'border-[#067432] text-[#EBF1FF]/75 hover:border-[#BD9945]'
              }`}
            >
              [ RETIRO BARRA ]
            </button>
          </div>
        </div>

        {tipoEntrega === 'MESA' && mesas.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#067432]/40 pt-3">
            <span className="text-[10px] uppercase tracking-widest text-[#EBF1FF]/55">Mesa:</span>
            {mesas.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMesaCodigo(m.codigo)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                  mesaCodigo === m.codigo
                    ? 'border-[#6ABD45] bg-[#6ABD45]/20 text-[#6ABD45]'
                    : 'border-white/15 text-[#EBF1FF]/65'
                }`}
              >
                {m.codigo}
              </button>
            ))}
          </div>
        )}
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
                className={`deko-card flex flex-col justify-between p-4 transition ${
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
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-[#EBF1FF] disabled:opacity-30"
                      aria-label="Restar"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-6 text-center text-xs font-bold">{qty}</span>
                    <button
                      type="button"
                      onClick={() => cambiarCantidad(prod.id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#6ABD45] text-black"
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

      {/* Resumen y confirmación */}
      <section className="deko-card flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-widest text-[#EBF1FF]/55">Método de pago</p>
          <div className="flex flex-wrap gap-2">
            {metodosPago.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMetodoPago(m)}
                className={`rounded-lg border px-3 py-1.5 text-[10px] font-bold tracking-wider ${
                  metodoPago === m
                    ? 'border-[#EBF1FF] bg-[#EBF1FF] text-black'
                    : 'border-white/20 text-[#EBF1FF]/70'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={confirmarPedido}
          disabled={total <= 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#6ABD45] px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-black transition active:scale-[0.98] disabled:opacity-35"
        >
          <GlassWater className="h-4 w-4" />
          Ordenar {totalItems > 0 ? `(${totalItems})` : ''} · ${total} MXN
        </button>
      </section>

      {ordenConfirmada && (
        <section className="deko-card border-[#BD9945] bg-[#BD9945]/10 p-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-[10px] font-bold tracking-widest text-[#BD9945]">
              ORDEN ENVIADA · ${ordenConfirmada.total} MXN
            </p>
            <p className="disp text-2xl">{ordenConfirmada.codigo}</p>
            <p className="inline-flex items-center gap-1.5 text-xs text-[#EBF1FF]/80">
              <Clock className="h-3.5 w-3.5 text-[#BD9945]" />
              {ordenConfirmada.expira}
            </p>
          </div>
          <BarcodeBox value={ordenConfirmada.codigo} caption="RETIRO D3KO" />
        </section>
      )}
    </main>
  );
}
