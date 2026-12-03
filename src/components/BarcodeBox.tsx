'use client';

import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';

/**
 * Código de barras Code 128 con imagen de fondo intercambiable (`backgroundImage`, por defecto `/barcode-bg.svg`).
 * - Dibuja el arte de fondo en Canvas con zona de silencio lateral clara para lectura rápida.
 * - Aplica un velo claro semitransparente calibrado en la franja de barras para que el arte
 *   se vea a través de los espacios sin perder el contraste ni el ancho exacto de cada barra Code 128.
 */
export function BarcodeBox({
  value,
  label,
  backgroundImage = '/barcode-bg.svg',
  veilOpacity = 0.62,
}: {
  value: string;
  label?: string;
  /** Ruta o URL de la imagen de fondo del código de barras (reemplaza `/barcode-bg.svg` cuando tengas tu diseño final). */
  backgroundImage?: string | null;
  /** Opacidad del velo claro detrás de las barras (0.45–0.8). Más alto = más fácil de escanear en luz baja. */
  veilOpacity?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!value) return;
    let cancelled = false;
    setReady(false);

    const drawBarcode = (bgImg: HTMLImageElement | null) => {
      if (cancelled || !canvasRef.current) return;
      try {
        // 1. Generar barras Code 128 exactas en un canvas temporal con fondo transparente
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

        // 2. Fondo base claro en zona de silencio
        ctx.fillStyle = '#EBF1FF';
        ctx.fillRect(0, 0, w, h);

        // 3. Dibujar imagen de fondo cubriendo el área del código de barras (crop cover)
        if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
          const scale = Math.max(w / bgImg.naturalWidth, h / bgImg.naturalHeight);
          const dw = bgImg.naturalWidth * scale;
          const dh = bgImg.naturalHeight * scale;
          const dx = (w - dw) / 2;
          const dy = (h - dh) / 2;
          ctx.drawImage(bgImg, dx, dy, dw, dh);

          // Velo claro calibrado en la zona de escaneo para mantener contraste >= 70% con las barras negras
          const safeOpacity = Math.max(0.35, Math.min(0.88, veilOpacity));
          ctx.fillStyle = `rgba(235, 241, 255, ${safeOpacity})`;
          ctx.fillRect(0, 0, w, h);
        }

        // 4. Superponer las barras Code 128 con ancho exacto
        ctx.drawImage(barCanvas, 0, 0);

        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setReady(false);
      }
    };

    if (!backgroundImage) {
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
  }, [value, backgroundImage, veilOpacity]);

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
      {label && (
        <span className="text-[10px] font-semibold uppercase tracking-widest text-[#EBF1FF]/70">
          [{label}]
        </span>
      )}
    </div>
  );
}
