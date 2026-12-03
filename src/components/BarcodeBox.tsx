'use client';

import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * Código de barras Code 128 de D3KO:
 * - Uso interno (`shareable = false`, por defecto): barras negras limpias sobre fondo sólido #EBF1FF (sin diseño de fondo) para canje rápido en barra.
 * - Uso compartible (`shareable = true`): superpone las barras Code 128 sobre `backgroundImage` (por defecto `/barcode-bg.svg`) con velo claro calibrado.
 */
export function BarcodeBox({
  value,
  caption,
  label,
  shareable = false,
  backgroundImage = '/barcode-bg.svg',
  veilOpacity = 0.62,
}: {
  value: string;
  caption?: string;
  label?: string;
  /** Solo activar en códigos de barras compartibles. En canjes/retiros internos va en false para lectura limpia sin diseño. */
  shareable?: boolean;
  /** Ruta o URL de la imagen de fondo (usada únicamente cuando `shareable = true`). */
  backgroundImage?: string | null;
  /** Opacidad del velo claro detrás de las barras cuando `shareable = true`. */
  veilOpacity?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);
  const subLabel = caption || label;

  useEffect(() => {
    if (!value) return;
    let cancelled = false;
    setReady(false);

    const drawBarcode = (bgImg: HTMLImageElement | null) => {
      if (cancelled || !canvasRef.current) return;
      try {
        const barCanvas = document.createElement('canvas');
        JsBarcode(barCanvas, value, {
          format: 'CODE128',
          lineColor: '#000000',
          background: 'transparent',
          width: 2.2,
          height: 76,
          displayValue: false,
          margin: 16,
        });

        const w = barCanvas.width;
        const h = barCanvas.height;
        const out = canvasRef.current;
        out.width = w;
        out.height = h;
        const ctx = out.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#EBF1FF';
        ctx.fillRect(0, 0, w, h);

        if (shareable && bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
          const scale = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
          const dw = bgImg.naturalWidth * scale;
          const dh = bgImg.naturalHeight * scale;
          const dx = (w - dw) / 2;
          const dy = (h - dh) / 2;
          ctx.drawImage(bgImg, dx, dy, dw, dh);

          const safeOpacity = Math.max(0.35, Math.min(0.88, veilOpacity));
          ctx.fillStyle = `rgba(235, 241, 255, ${safeOpacity})`;
          ctx.fillRect(0, 0, w, h);
        }

        ctx.drawImage(barCanvas, 0, 0);

        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setReady(false);
      }
    };

    if (!shareable || !backgroundImage) {
      drawBarcode(null);
      return () => {
        cancelled = true;
      };
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawBarcode(img);
    img.onerror = () => drawBarcode(null);
    img.src = backgroundImage;

    return () => {
      cancelled = true;
    };
  }, [value, shareable, backgroundImage, veilOpacity]);

  return (
    <div className="inline-flex w-full max-w-xs flex-col items-center gap-1.5 border-2 border-[#067432] bg-[#020804] p-2.5">
      <div className="relative flex w-full items-center justify-center border border-[#6ABD45]/50 bg-[#EBF1FF] p-1">
        <canvas
          ref={canvasRef}
          aria-label={`Código de barras ${value}`}
          className={`max-w-full h-auto ${ready ? 'block' : 'opacity-0'}`}
        />
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#020804] text-[10px] font-bold tracking-widest text-[#6ABD45]">
            GENERANDO CÓDIGO...
          </div>
        )}
      </div>

      <span className="w-full border border-[#067432] bg-[#067432]/20 px-2 py-0.5 text-center font-mono text-[11px] font-bold tracking-[0.2em] text-[#C9F72D]">
        {value}
      </span>
      {subLabel && (
        <span className="text-[10px] font-semibold uppercase tracking-widest text-[#EBF1FF]/70">
          [{subLabel}]
        </span>
      )}
    </div>
  );
}
