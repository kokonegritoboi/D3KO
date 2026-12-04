'use client';

import { useMemo } from 'react';

export interface RouletteSlice {
  id: string;
  titulo: string;
  tipo: string;
  stock: number;
}

const SLICE_FILLS = ['#04150A', '#0A2914', '#061D0F', '#0F331A'];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeWedge(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function truncateLabel(text: string, maxLen = 15): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

export function EkoRouletteWheel({
  premios,
  rotationDeg,
  spinning,
  canSpin,
  onSpin,
  winningIndex,
}: {
  premios: RouletteSlice[];
  rotationDeg: number;
  spinning: boolean;
  canSpin: boolean;
  onSpin: () => void;
  winningIndex: number | null;
}) {
  const slices = useMemo<RouletteSlice[]>(() => {
    if (premios.length >= 2) return premios;
    if (premios.length === 1) {
      return [premios[0], { ...premios[0], id: `${premios[0].id}-dup` }];
    }
    return [
      { id: 'd1', titulo: 'SHOT GRATIS', tipo: 'BEBIDA', stock: 1 },
      { id: 'd2', titulo: '2X1 BARRA', tipo: 'DESCUENTO', stock: 1 },
      { id: 'd3', titulo: 'STICKER D3KO', tipo: 'MERCH', stock: 1 },
      { id: 'd4', titulo: 'TICKET EXTRA', tipo: 'BONUS', stock: 1 },
    ];
  }, [premios]);

  const count = slices.length;
  const sliceAngle = 360 / count;
  const cx = 160;
  const cy = 160;
  const outerR = 148;
  const wheelR = 136;

  return (
    <div className="relative mx-auto flex flex-col items-center justify-center select-none">
      {/* Puntero superior CRT fijo a las 12 en punto */}
      <div className="relative z-20 -mb-3.5 flex flex-col items-center">
        <div
          className={`h-0 w-0 border-l-[12px] border-r-[12px] border-t-[22px] border-l-transparent border-r-transparent border-t-[#C9F72D] drop-shadow-[0_0_10px_rgba(201,247,45,0.85)] transition-transform duration-150 ${
            spinning ? 'scale-110' : ''
          }`}
        />
      </div>

      {/* Marco exterior de la ruleta */}
      <div className="relative h-[300px] w-[300px] sm:h-[328px] sm:w-[328px] rounded-full border-2 border-[#067432] bg-[#020804] p-2 shadow-[0_0_32px_rgba(6,116,50,0.35)]">
        <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
          {/* Anillo exterior con pines luminosos */}
          <circle
            cx={cx}
            cy={cy}
            r={outerR}
            fill="#020804"
            stroke="#067432"
            strokeWidth="2.5"
          />
          {Array.from({ length: Math.max(count * 2, 12) }).map((_, i, arr) => {
            const pegAngle = (i * 360) / arr.length;
            const pos = polarToCartesian(cx, cy, outerR - 5, pegAngle);
            const isAcid = i % 2 === 0;
            return (
              <circle
                key={`peg-${i}`}
                cx={pos.x}
                cy={pos.y}
                r={isAcid ? 2.6 : 1.8}
                fill={isAcid ? '#C9F72D' : '#6ABD45'}
                opacity={spinning ? 0.95 : 0.75}
              />
            );
          })}

          {/* Disco giratorio con los gajos reales */}
          <g
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: spinning
                ? 'transform 4.6s cubic-bezier(0.12, 0.85, 0.16, 1)'
                : 'transform 0.35s ease-out',
            }}
          >
            {slices.map((slice, idx) => {
              const startDeg = idx * sliceAngle;
              const endDeg = startDeg + sliceAngle;
              const midDeg = startDeg + sliceAngle / 2;
              const isWinner = !spinning && winningIndex === idx;
              const outOfStock = slice.stock <= 0;
              const fill = isWinner
                ? '#154720'
                : outOfStock
                  ? '#050B07'
                  : SLICE_FILLS[idx % SLICE_FILLS.length];

              return (
                <g key={slice.id}>
                  <path
                    d={describeWedge(cx, cy, wheelR, startDeg, endDeg)}
                    fill={fill}
                    stroke={isWinner ? '#C9F72D' : '#067432'}
                    strokeWidth={isWinner ? 2.4 : 1.4}
                  />
                  {/* Etiqueta radial alineada al gajo */}
                  <g transform={`rotate(${midDeg - 90} ${cx} ${cy})`}>
                    <text
                      x={cx + wheelR * 0.62}
                      y={cy}
                      fill={isWinner ? '#C9F72D' : outOfStock ? '#5C6F62' : '#EBF1FF'}
                      fontSize={count > 8 ? '8.5' : '10'}
                      fontWeight="700"
                      fontFamily="monospace"
                      textAnchor="middle"
                      dominantBaseline="central"
                      letterSpacing="0.06em"
                    >
                      {truncateLabel(slice.titulo.toUpperCase(), count > 6 ? 12 : 15)}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Anillo interno decorativo */}
            <circle
              cx={cx}
              cy={cy}
              r={38}
              fill="#020804"
              stroke="#6ABD45"
              strokeWidth="2"
            />
          </g>
        </svg>

        {/* Botón central de giro */}
        <button
          type="button"
          onClick={onSpin}
          disabled={!canSpin || spinning}
          className="absolute left-1/2 top-1/2 z-10 flex h-[68px] w-[68px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-[#C9F72D] bg-[#020804] text-[10px] font-bold tracking-widest text-[#C9F72D] shadow-[0_0_18px_rgba(201,247,45,0.4)] transition hover:bg-[#C9F72D] hover:text-black active:scale-95 disabled:border-[#067432] disabled:text-[#6ABD45]/50 disabled:shadow-none disabled:hover:bg-[#020804]"
        >
          <span>{spinning ? '...' : 'GIRAR'}</span>
        </button>
      </div>
    </div>
  );
}
