'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCodeBox({
  value,
  size = 160,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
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
    <div className="inline-flex flex-col items-center gap-2 rounded-xl border border-white/15 bg-[#EBF1FF] p-2.5">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={label || 'Código QR'} width={size} height={size} className="rounded-md" />
      ) : (
        <div
          style={{ width: size, height: size }}
          className="flex items-center justify-center text-[10px] text-black/60"
        >
          Generando QR...
        </div>
      )}
      {label && <span className="font-mono text-[10px] font-bold text-black">{label}</span>}
    </div>
  );
}
