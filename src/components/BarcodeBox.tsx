'use client';

import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export function BarcodeBox({
  value,
  caption,
}: {
  value: string;
  caption?: string;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        background: '#EBF1FF',
        lineColor: '#000000',
        width: 2,
        height: 58,
        displayValue: true,
        fontSize: 13,
        fontOptions: 'bold',
        margin: 8,
      });
    } catch {
      // ignore invalid char
    }
  }, [value]);

  return (
    <div className="inline-flex flex-col items-center gap-1 rounded-xl border border-white/15 bg-[#EBF1FF] px-3 py-2">
      <svg ref={svgRef} className="max-w-full" />
      {caption && (
        <span className="text-[10px] font-bold uppercase tracking-wider text-black/70">
          {caption}
        </span>
      )}
    </div>
  );
}
