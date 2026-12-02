'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { Barcode, Camera, CameraOff, CheckCircle2, AlertTriangle } from 'lucide-react';

interface PremioStock {
  id: string;
  titulo: string;
  stock: number;
}

export function EkoCanjeStaffClient() {
  const supabase = createClient();
  const [codigo, setCodigo] = useState('');
  const [premios, setPremios] = useState<PremioStock[]>([]);
  const [processing, setProcessing] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; mensaje: string } | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const cargarPremios = useCallback(async () => {
    const { data: ev } = await supabase
      .from('eventos')
      .select('id')
      .eq('estado', 'ACTIVO')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ev) return;
    const { data } = await supabase
      .from('eko_ruleta_premios')
      .select('id, titulo, stock')
      .eq('evento_id', ev.id)
      .order('peso', { ascending: false });

    setPremios((data || []) as PremioStock[]);
  }, [supabase]);

  useEffect(() => {
    cargarPremios();
  }, [cargarPremios]);

  const canjear = useCallback(
    async (rawCode: string) => {
      const clean = rawCode.trim().toUpperCase();
      if (!clean) return;
      setProcessing(true);
      const { data, error } = await supabase.rpc('canjear_premio_eko', {
        p_codigo_canje: clean,
      });
      setProcessing(false);

      if (error) {
        setFeedback({ ok: false, mensaje: error.message });
        return;
      }

      const res = data as { ok: boolean; mensaje: string };
      setFeedback({ ok: res.ok, mensaje: res.mensaje });
      if (res.ok) {
        setCodigo('');
        cargarPremios();
      }
    },
    [supabase, cargarPremios]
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
      const qr = new Html5Qrcode('d3ko-eko-barcode-reader');
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 120 } },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScanRef.current.code && now - lastScanRef.current.at < 2500) {
            return;
          }
          lastScanRef.current = { code: decodedText, at: now };
          canjear(decodedText);
        },
        () => {}
      );
    } catch (err: unknown) {
      setCameraOn(false);
      setFeedback({
        ok: false,
        mensaje: err instanceof Error ? err.message : 'No se pudo abrir la cámara',
      });
    }
  }

  useEffect(() => {
    return () => {
      scannerRef.current?.stop().catch(() => {});
    };
  }, []);

  return (
    <section className="rounded-2xl border border-[#C9F72D]/40 bg-[#C9F72D]/[0.04] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="disp text-lg text-[#C9F72D]">CANJE ÚNICO DE PREMIOS EKO EN BARRA</h2>
          <p className="text-xs text-[#EBF1FF]/70">
            Escanea el código de barras Code 128 del asistente o ingresa el código `EKO-XXXXXX`.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleCamera}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold uppercase ${
            cameraOn ? 'bg-[#BD9945] text-black' : 'bg-[#C9F72D] text-black'
          }`}
        >
          {cameraOn ? <CameraOff className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
          {cameraOn ? 'Apagar cámara' : 'Escanear código de barras'}
        </button>
      </div>

      <div className={cameraOn ? 'overflow-hidden rounded-xl border border-[#C9F72D]/50 bg-black p-2' : 'hidden'}>
        <div id="d3ko-eko-barcode-reader" className="mx-auto max-w-sm" />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          canjear(codigo);
        }}
        className="flex gap-2"
      >
        <input
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="Código de premio (ej. EKO-A1B2C3)"
          className="flex-1 rounded-xl border border-white/20 bg-black px-4 py-2.5 font-mono text-xs uppercase outline-none focus:border-[#C9F72D]"
        />
        <button
          type="submit"
          disabled={processing || !codigo.trim()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6ABD45] px-4 py-2.5 text-xs font-bold uppercase text-black disabled:opacity-40"
        >
          <Barcode className="h-4 w-4" />
          Canjear
        </button>
      </form>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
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
          <span className="font-semibold">{feedback.mensaje}</span>
        </div>
      )}

      <div className="space-y-2 border-t border-white/10 pt-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[#EBF1FF]/55">
          Stock actual de premios en ruleta
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {premios.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-white/15 bg-black/60 px-4 py-3 text-xs"
            >
              <span>{p.titulo}</span>
              <span className="font-bold text-[#C9F72D]">Stock: {p.stock}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
