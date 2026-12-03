'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodeBox({
  value,
  size = 176,
  label,
  showBrandMark = true,
}: {
  value: string;
  size?: number;
  label?: string;
  showBrandMark?: boolean;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // Error Correction Level H (30% redundancia) para permitir el monograma central D3KO
    // manteniendo 100% escaneabilidad y zona de silencio de 4 módulos.
    QRCode.toDataURL(value, {
      errorCorrectionLevel: 'H',
      width: size * 2,
      margin: 4,
      color: { dark: '#000000', light: '#EBF1FF' },
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center gap-2 rounded-2xl border-2 border-[#067432] bg-[#EBF1FF] p-3 shadow-sm">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={label || 'Código QR D3KO'}
            width={size}
            height={size}
            className="rounded-lg"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-black/60">
            GENERANDO QR...
          </div>
        )}

        {src && showBrandMark && (
          <div className="pointer-events-none absolute flex items-center justify-center rounded-md border-2 border-black bg-[#EBF1FF] px-1.5 py-0.5 shadow-sm">
            <span className="disp text-[10px] leading-none tracking-tight text-black">D3KO</span>
          </div>
        )}
      </div>

      {label && (
        <span className="rounded bg-black px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#C9F72D]">
          {label}
        </span>
      )}
    </div>
  );
}
