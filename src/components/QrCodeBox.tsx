'use client';

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';

/**
 * Renderizador QR con imagen de fondo basado en el algoritmo de HughChen/qr_image:
 * - Genera matriz QR con corrección de errores Nivel H (30%).
 * - Dibuja la imagen de fondo (reemplazable vía `backgroundImage`, por defecto `/qr-bg.svg`).
 * - Mantiene los 3 patrones de posición (esquinas 7x7 + separador) a tamaño completo (100%)
 *   para escaneo instantáneo, y dibuja los bits de datos como micro-cuadrados centrados
 *   (`bitSize`%, por defecto 34%) revelando el diseño de fondo sin perder lectura.
 */
function isFinderOrSeparator(row: number, col: number, count: number): boolean {
  const inTopLeft = row <= 7 && col <= 7;
  const inTopRight = row <= 7 && col >= count - 8;
  const inBottomLeft = row >= count - 8 && col <= 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

export function QrCodeBox({
  value,
  size = 188,
  label,
  backgroundImage = '/qr-bg.svg',
  bitSize = 34,
  quietZone = 2,
}: {
  value: string;
  size?: number;
  label?: string;
  /** Ruta o URL de la imagen de fondo del QR (cámbiala por cualquier PNG/JPG/SVG cuando tengas el diseño final) */
  backgroundImage?: string | null;
  /** Porcentaje del módulo para cada bit de datos (10-100). 30-36 equilibra visibilidad del fondo y lectura rápida. */
  bitSize?: number;
  /** Borde de zona de silencio en módulos alrededor del QR. */
  quietZone?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);

    const drawQr = (bgImg: HTMLImageElement | null) => {
      if (cancelled || !canvasRef.current) return;
      try {
        const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
        const count = qr.modules.size;
        const data = qr.modules.data;

        const bitLength = 12;
        const totalModules = count + quietZone * 2;
        const canvasPx = totalModules * bitLength;

        const canvas = canvasRef.current;
        canvas.width = canvasPx;
        canvas.height = canvasPx;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Fondo base claro en zona de silencio para contraste garantizado en club oscuro
        ctx.fillStyle = '#EBF1FF';
        ctx.fillRect(0, 0, canvasPx, canvasPx);

        const qrOffset = quietZone * bitLength;
        const qrDrawSize = count * bitLength;

        // Dibujar imagen de fondo en el área activa del QR (recorte cuadrado centrado)
        if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
          const minSide = Math.min(bgImg.naturalWidth, bgImg.naturalHeight);
          const sx = (bgImg.naturalWidth - minSide) / 2;
          const sy = (bgImg.naturalHeight - minSide) / 2;
          ctx.drawImage(bgImg, sx, sy, minSide, minSide, qrOffset, qrOffset, qrDrawSize, qrDrawSize);
        }

        // Ratio de radio (0.05 a 0.5) siguiendo HughChen/qr_image: radiusRatio = bitSize / 200
        const clampedBitSize = Math.max(18, Math.min(100, bitSize));
        const dataRadiusRatio = clampedBitSize / 200;

        for (let row = 0; row < count; row++) {
          for (let col = 0; col < count; col++) {
            const isDark = Boolean(data[row * count + col]);
            const ratio = isFinderOrSeparator(row, col, count) ? 0.5 : dataRadiusRatio;
            const radius = bitLength * ratio;
            const xCenter = bitLength * (col + quietZone + 0.5);
            const yCenter = bitLength * (row + quietZone + 0.5);

            ctx.fillStyle = isDark ? '#000000' : '#FFFFFF';
            ctx.fillRect(
              xCenter - radius,
              yCenter - radius,
              radius * 2,
              radius * 2
            );
          }
        }

        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) setReady(false);
      }
    };

    if (!backgroundImage) {
      drawQr(null);
      return () => {
        cancelled = true;
      };
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawQr(img);
    img.onerror = () => drawQr(null);
    img.src = backgroundImage;

    return () => {
      cancelled = true;
    };
  }, [value, backgroundImage, bitSize, quietZone]);

  return (
    <div className="inline-flex flex-col items-center gap-2 border-2 border-[#067432] bg-[#020804] p-2.5">
      <div
        className="relative flex items-center justify-center border border-[#6ABD45]/50 bg-[#EBF1FF]"
        style={{ width: size, height: size }}
      >
        <canvas
          ref={canvasRef}
          aria-label={label || 'Código QR D3KO'}
          style={{ width: size, height: size, imageRendering: 'pixelated' }}
          className={ready ? 'block' : 'opacity-0'}
        />
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#020804] text-[10px] font-bold tracking-widest text-[#6ABD45]">
            GENERANDO QR...
          </div>
        )}
      </div>

      {label && (
        <span className="w-full border border-[#067432] bg-[#067432]/20 px-2 py-0.5 text-center text-[10px] font-bold tracking-widest text-[#C9F72D]">
          [{label}]
        </span>
      )}
    </div>
  );
}
