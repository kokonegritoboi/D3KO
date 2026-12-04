'use client';

import { useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { QrCodeBox } from '@/components/QrCodeBox';
import { ImagePlus, Loader2, Maximize2, Trash2, X, Check } from 'lucide-react';

async function compressSquareImage(file: File, targetSize = 512): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const minSide = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - minSide) / 2;
        const sy = (img.naturalHeight - minSide) / 2;
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('No se pudo inicializar el canvas'));
          return;
        }
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) {
              reject(new Error('No se pudo procesar la imagen'));
            } else {
              resolve(blob);
            }
          },
          'image/jpeg',
          0.86
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo leer la imagen seleccionada'));
    };
    img.src = url;
  });
}

export function PerfilQrClient({
  authUserId,
  miembroId,
  qrToken,
  folio,
  estadoAcceso,
  estadoPago,
  initialQrBgUrl,
}: {
  authUserId: string;
  miembroId: string;
  qrToken: string;
  folio: string;
  estadoAcceso: string;
  estadoPago: string;
  initialQrBgUrl: string | null;
}) {
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [bgUrl, setBgUrl] = useState<string | null>(initialQrBgUrl);
  const [expanded, setExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const compressed = await compressSquareImage(file, 512);
      const storagePath = `${authUserId}/qr-bg.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from('qr-avatars')
        .upload(storagePath, compressed, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadErr) throw uploadErr;

      const { data: pubData } = supabase.storage
        .from('qr-avatars')
        .getPublicUrl(storagePath);

      const finalUrl = `${pubData.publicUrl}?v=${Date.now()}`;

      const { error: updateErr } = await supabase
        .from('miembros')
        .update({ qr_bg_url: finalUrl })
        .eq('id', miembroId);

      if (updateErr) throw updateErr;

      setBgUrl(finalUrl);
      setStatusMsg('Foto guardada en tu QR');
      window.setTimeout(() => setStatusMsg(null), 2600);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al guardar la foto');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const storagePath = `${authUserId}/qr-bg.jpg`;
      await supabase.storage.from('qr-avatars').remove([storagePath]);

      const { error: updateErr } = await supabase
        .from('miembros')
        .update({ qr_bg_url: null })
        .eq('id', miembroId);

      if (updateErr) throw updateErr;

      setBgUrl(null);
      setStatusMsg('QR restaurado a clásico');
      window.setTimeout(() => setStatusMsg(null), 2400);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo quitar la foto');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="flex flex-col items-center gap-2.5 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="group relative focus:outline-none"
          title="Toca para ampliar tu QR"
        >
          <QrCodeBox
            value={qrToken}
            size={240}
            label={folio}
            shareable={Boolean(bgUrl)}
            backgroundImage={bgUrl}
            bitSize={38}
            quietZone={2}
          />
          <span className="mt-1.5 flex items-center justify-center gap-1 text-[10px] font-bold tracking-widest text-[#EBF1FF]/60 group-hover:text-[#C9F72D] transition">
            <Maximize2 className="h-3 w-3" />
            TOCA EL QR PARA AMPLIAR
          </span>
        </button>

        <span className="text-[10px] font-bold tracking-widest text-[#6ABD45]">
          {estadoAcceso} · {estadoPago}
        </span>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <button
            type="button"
            disabled={saving}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#C9F72D]/70 bg-[#C9F72D]/10 px-4 py-2.5 text-xs font-bold tracking-wider text-[#C9F72D] hover:bg-[#C9F72D] hover:text-black transition disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5" />
            )}
            <span>{bgUrl ? 'Cambiar foto' : 'Personalizar con foto'}</span>
          </button>

          {bgUrl && (
            <button
              type="button"
              disabled={saving}
              onClick={handleRemovePhoto}
              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold tracking-wider text-[#EBF1FF]/80 hover:border-red-400/60 hover:text-red-300 transition disabled:opacity-50"
              title="Volver al QR clásico"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Quitar</span>
            </button>
          )}
        </div>

        {statusMsg && (
          <p className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6ABD45]">
            <Check className="h-3.5 w-3.5" />
            {statusMsg}
          </p>
        )}
        {errorMsg && (
          <p className="text-[11px] text-red-400 text-center max-w-[260px]">{errorMsg}</p>
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4 backdrop-blur-sm"
          onClick={() => setExpanded(false)}
        >
          <div
            className="relative flex flex-col items-center gap-4 rounded-2xl border border-[#6ABD45]/60 bg-[#020804] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between gap-4">
              <span className="text-[11px] font-bold tracking-widest text-[#C9F72D]">
                [ PASE DE ACCESO · {folio} ]
              </span>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-[#EBF1FF] hover:bg-white/25"
                aria-label="Cerrar QR ampliado"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <QrCodeBox
              value={qrToken}
              size={310}
              label={folio}
              shareable={Boolean(bgUrl)}
              backgroundImage={bgUrl}
              bitSize={38}
              quietZone={2}
            />

            <p className="text-[11px] tracking-wider text-[#EBF1FF]/70 text-center">
              Sube el brillo de tu pantalla para escaneo rápido
            </p>
          </div>
        </div>
      )}
    </>
  );
}
