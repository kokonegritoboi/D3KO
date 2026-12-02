'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Camera, CameraOff, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

interface BoletoPuertaRow {
  id: string;
  folio: string;
  qr_token: string;
  estado_pago: string;
  estado_acceso: string;
  miembro_nombre: string;
  miembro_instagram: string | null;
  miembro_rol: string;
}

interface ScanFeedback {
  ok: boolean;
  codigo: string;
  mensaje: string;
  estadoPago?: string;
}

export function PuertaScannerClient() {
  const supabase = createClient();
  const [eventoId, setEventoId] = useState<string | null>(null);
  const [eventoNombre, setEventoNombre] = useState<string>('Evento activo');
  const [aforoMaximo, setAforoMaximo] = useState<number>(120);
  const [boletos, setBoletos] = useState<BoletoPuertaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [modo, setModo] = useState<'AUTO' | 'ENTRADA' | 'SALIDA'>('AUTO');
  const [cameraOn, setCameraOn] = useState(false);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [processing, setProcessing] = useState(false);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const modoRef = useRef(modo);
  modoRef.current = modo;

  const cargarDatos = useCallback(async () => {
    const { data: ev } = await supabase
      .from('eventos')
      .select('id, nombre, aforo_maximo')
      .eq('estado', 'ACTIVO')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ev) {
      setLoading(false);
      return;
    }

    setEventoId(ev.id);
    setEventoNombre(ev.nombre);
    setAforoMaximo(ev.aforo_maximo);

    const { data: rows } = await supabase
      .from('boletos')
      .select('id, folio, qr_token, estado_pago, estado_acceso, miembros!boletos_miembro_id_fkey(nombre, instagram, rol)')
      .eq('evento_id', ev.id)
      .order('created_at', { ascending: false });

    const mapped: BoletoPuertaRow[] = (rows || []).map((r: Record<string, unknown>) => {
      const m = r.miembros as { nombre?: string; instagram?: string | null; rol?: string } | null;
      return {
        id: String(r.id),
        folio: String(r.folio),
        qr_token: String(r.qr_token),
        estado_pago: String(r.estado_pago),
        estado_acceso: String(r.estado_acceso),
        miembro_nombre: m?.nombre || 'Sin nombre',
        miembro_instagram: m?.instagram || null,
        miembro_rol: m?.rol || 'INVITADO',
      };
    });

    setBoletos(mapped);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  // Suscripción Supabase Realtime para aforo y cambios en vivo
  useEffect(() => {
    if (!eventoId) return;
    const channel = supabase
      .channel(`puerta-boletos-${eventoId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'boletos', filter: `evento_id=eq.${eventoId}` },
        () => {
          cargarDatos();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventoId, supabase, cargarDatos]);

  const ejecutarEscaneo = useCallback(
    async (codigo: string, accionForzada?: 'AUTO' | 'ENTRADA' | 'SALIDA') => {
      const clean = codigo.trim();
      if (!clean) return;
      setProcessing(true);

      const { data, error } = await supabase.rpc('procesar_escaneo_puerta', {
        p_codigo: clean,
        p_accion: accionForzada || modoRef.current,
      });

      setProcessing(false);

      if (error) {
        setFeedback({ ok: false, codigo: 'ERROR', mensaje: error.message });
        return;
      }

      const res = data as {
        ok: boolean;
        codigo: string;
        mensaje: string;
        boleto?: { estado_pago?: string };
      };

      setFeedback({
        ok: res.ok,
        codigo: res.codigo,
        mensaje: res.mensaje,
        estadoPago: res.boleto?.estado_pago,
      });

      if (res.ok) {
        cargarDatos();
      }
    },
    [supabase, cargarDatos]
  );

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
    setFeedback(null);

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const qr = new Html5Qrcode('d3ko-qr-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (
            decodedText === lastScanRef.current.code &&
            now - lastScanRef.current.at < 2500
          ) {
            return;
          }
          lastScanRef.current = { code: decodedText, at: now };
          ejecutarEscaneo(decodedText);
        },
        () => {
          // frame sin QR
        }
      );
    } catch (err: unknown) {
      setCameraOn(false);
      setFeedback({
        ok: false,
        codigo: 'CAMARA',
        mensaje:
          err instanceof Error
            ? `No se pudo abrir la cámara: ${err.message}`
            : 'No se pudo acceder a la cámara',
      });
    }
  }

  useEffect(() => {
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  const aforoActual = boletos.filter((b) => b.estado_acceso === 'DENTRO').length;
  const pctAforo = Math.min(100, Math.round((aforoActual / Math.max(1, aforoMaximo)) * 100));

  const filtrados = boletos.filter((b) => {
    const q = busqueda.toLowerCase().trim();
    if (!q) return true;
    return (
      b.folio.toLowerCase().includes(q) ||
      b.miembro_nombre.toLowerCase().includes(q) ||
      (b.miembro_instagram || '').toLowerCase().includes(q) ||
      b.qr_token.toLowerCase().includes(q)
    );
  });

  return (
    <section className="space-y-4 rounded-2xl border border-white/15 bg-white/[0.03] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="disp text-lg">CHECK-IN / CHECK-OUT EN PUERTA</h2>
          <p className="text-[11px] text-[#EBF1FF]/60">{eventoNombre} · Sincronizado en vivo</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-3 py-1 text-xs font-bold ${
              aforoActual >= aforoMaximo
                ? 'border-[#BD9945] text-[#BD9945]'
                : 'border-[#6ABD45]/50 text-[#6ABD45]'
            }`}
          >
            Aforo en vivo: {aforoActual} / {aforoMaximo} ({pctAforo}%)
          </span>
          <button
            type="button"
            onClick={cargarDatos}
            className="rounded-full border border-white/15 p-2 text-[#EBF1FF]/70 hover:text-white"
            title="Refrescar"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Controles de modo y cámara */}
      <div className="flex flex-wrap items-center gap-2">
        {(['AUTO', 'ENTRADA', 'SALIDA'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            className={`rounded-full px-3 py-1.5 text-[11px] font-bold tracking-wider ${
              modo === m
                ? 'bg-[#6ABD45] text-black'
                : 'border border-white/15 text-[#EBF1FF]/70 hover:text-white'
            }`}
          >
            {m === 'AUTO' ? 'AUTO (Entrada/Salida)' : m}
          </button>
        ))}

        <button
          type="button"
          onClick={toggleCamera}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-wider ${
            cameraOn ? 'bg-[#BD9945] text-black' : 'bg-[#C9F72D] text-black'
          }`}
        >
          {cameraOn ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
          {cameraOn ? 'Apagar escáner' : 'Escanear QR'}
        </button>
      </div>

      {/* Contenedor cámara html5-qrcode */}
      <div className={cameraOn ? 'overflow-hidden rounded-xl border border-[#6ABD45]/50 bg-black p-2' : 'hidden'}>
        <div id="d3ko-qr-reader" className="mx-auto max-w-sm" />
      </div>

      {/* Feedback de último escaneo */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
            feedback.ok
              ? 'border-[#6ABD45]/60 bg-[#6ABD45]/10 text-[#6ABD45]'
              : 'border-[#BD9945]/70 bg-[#BD9945]/15 text-[#BD9945]'
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div className="space-y-0.5">
            <p className="font-bold">{feedback.mensaje}</p>
            {feedback.estadoPago && (
              <p className="text-[11px] text-[#EBF1FF]/80">
                Estado de pago: <strong>{feedback.estadoPago}</strong>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Búsqueda manual o escaneo por lector USB */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ejecutarEscaneo(busqueda);
        }}
        className="flex gap-2"
      >
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, @instagram o pegar folio / QR..."
          className="flex-1 rounded-xl border border-white/20 bg-black px-4 py-2.5 text-xs outline-none focus:border-[#6ABD45]"
        />
        <button
          type="submit"
          disabled={processing || !busqueda.trim()}
          className="rounded-xl bg-[#6ABD45] px-4 py-2.5 text-xs font-bold uppercase text-black disabled:opacity-40"
        >
          Validar
        </button>
      </form>

      {/* Lista real de boletos */}
      {loading ? (
        <p className="py-6 text-center text-xs text-[#EBF1FF]/50">Cargando boletos en vivo...</p>
      ) : filtrados.length === 0 ? (
        <p className="py-6 text-center text-xs text-[#EBF1FF]/50">
          No hay boletos registrados que coincidan con la búsqueda.
        </p>
      ) : (
        <div className="space-y-2">
          {filtrados.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/50 p-4 text-xs"
            >
              <div>
                <p className="font-bold">
                  {b.miembro_nombre}{' '}
                  <span className="text-[#6ABD45]">({b.miembro_rol})</span>
                </p>
                <p className="text-[11px] text-[#EBF1FF]/60">
                  {b.miembro_instagram || 'Sin IG'} · {b.folio} · Pago: {b.estado_pago}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${
                    b.estado_acceso === 'DENTRO'
                      ? 'border-[#6ABD45]/60 text-[#6ABD45]'
                      : 'border-white/15 text-[#EBF1FF]/70'
                  }`}
                >
                  {b.estado_acceso}
                </span>
                <button
                  type="button"
                  disabled={processing || b.estado_acceso === 'DENTRO'}
                  onClick={() => ejecutarEscaneo(b.qr_token, 'ENTRADA')}
                  className="rounded-lg bg-[#6ABD45] px-3 py-1.5 text-[11px] font-bold text-black disabled:opacity-30"
                >
                  Entrada
                </button>
                <button
                  type="button"
                  disabled={processing || b.estado_acceso !== 'DENTRO'}
                  onClick={() => ejecutarEscaneo(b.qr_token, 'SALIDA')}
                  className="rounded-lg border border-white/25 px-3 py-1.5 text-[11px] font-bold disabled:opacity-30"
                >
                  Salida
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
