'use client';

import { useEffect, useMemo, useRef } from 'react';
import { getBenefitMeta } from '@/lib/beneficios-nativos';

export interface RouletteSlice {
  id: string;
  titulo: string;
  tipo: string;
  stock: number;
  valor_beneficio?: number;
}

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

function splitLabel(text: string, maxChars = 13): [string, string?] {
  const clean = text.trim().toUpperCase();
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  let line1 = '';
  let line2 = '';
  for (const w of words) {
    if ((line1 + ' ' + w).trim().length <= maxChars && !line2) {
      line1 = (line1 + ' ' + w).trim();
    } else {
      line2 = (line2 + ' ' + w).trim();
    }
  }
  if (!line1) line1 = clean.slice(0, maxChars);
  if (line2.length > maxChars) line2 = `${line2.slice(0, maxChars - 1)}…`;
  return line2 ? [line1, line2] : [line1];
}

function playRouletteSound(kind: 'tick' | 'win') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'tick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.03);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.04);
      window.setTimeout(() => ctx.close().catch(() => {}), 80);
    } else {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.08, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.26);
      });
      window.setTimeout(() => ctx.close().catch(() => {}), 700);
    }
  } catch {
    // ignore audio lock
  }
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
  const prevSpinRef = useRef(false);

  // Sonido sutil de pines al girar y fanfarria CRT al caer el premio
  useEffect(() => {
    if (spinning && !prevSpinRef.current) {
      const delays = [80, 170, 270, 390, 530, 700, 910, 1170, 1490, 1880, 2360, 2940, 3620, 4250];
      const timers = delays.map((ms) => window.setTimeout(() => playRouletteSound('tick'), ms));
      prevSpinRef.current = true;
      return () => timers.forEach((t) => window.clearTimeout(t));
    }
    if (!spinning && prevSpinRef.current) {
      prevSpinRef.current = false;
      if (winningIndex !== null) {
        playRouletteSound('win');
      }
    }
  }, [spinning, winningIndex]);

  const slices = useMemo<RouletteSlice[]>(() => {
    if (premios.length >= 2) return premios;
    if (premios.length === 1) {
      return [premios[0], { ...premios[0], id: `${premios[0].id}-dup` }];
    }
    return [
      { id: 'd1', titulo: 'SIN FILA BARRA', tipo: 'SIN_FILA', stock: 1 },
      { id: 'd2', titulo: '15% OFF BEBIDA', tipo: 'DESCUENTO', stock: 1 },
      { id: 'd3', titulo: 'SHOT GRATIS', tipo: 'SHOT_GRATIS', stock: 1 },
      { id: 'd4', titulo: 'TRAGO GRATIS', tipo: 'TRAGO_GRATIS', stock: 1 },
    ];
  }, [premios]);

  const count = slices.length;
  const sliceAngle = 360 / count;
  const cx = 180;
  const cy = 180;
  const bezelR = 172;
  const wheelR = 152;
  const bulbCount = 24;

  return (
    <div className="relative mx-auto flex flex-col items-center justify-center select-none py-2">
      {/* Halo de fósforo detrás de la ruleta */}
      <div
        className={`pointer-events-none absolute h-[310px] w-[310px] sm:h-[350px] sm:w-[350px] rounded-full blur-3xl transition-opacity duration-500 ${
          spinning
            ? 'bg-[#C9F72D]/25 opacity-100'
            : winningIndex !== null
              ? 'bg-[#6ABD45]/25 opacity-95'
              : 'bg-[#067432]/25 opacity-75'
        }`}
      />

      {/* Puntero mecánico superior con brillo neón */}
      <div className="relative z-30 -mb-5 flex flex-col items-center">
        <div className="h-3 w-3 rounded-full border-2 border-[#020804] bg-[#C9F72D] shadow-[0_0_12px_#C9F72D]" />
        <div
          className={`-mt-1 h-0 w-0 border-l-[14px] border-r-[14px] border-t-[28px] border-l-transparent border-r-transparent border-t-[#C9F72D] drop-shadow-[0_0_14px_rgba(201,247,45,0.95)] transition-transform duration-150 ${
            spinning ? 'scale-110' : ''
          }`}
        />
      </div>

      {/* Chasis circular CRT-Arcade */}
      <div className="relative h-[320px] w-[320px] sm:h-[364px] sm:w-[364px] rounded-full border-[3px] border-[#6ABD45]/75 bg-gradient-to-b from-[#071D10] via-[#020804] to-[#04140A] p-2 shadow-[0_0_45px_rgba(6,116,50,0.45),inset_0_0_24px_rgba(201,247,45,0.12)]">
        <svg viewBox="0 0 360 360" className="h-full w-full overflow-visible">
          <defs>
            {slices.map((slice, idx) => {
              const meta = getBenefitMeta(slice.tipo, slice.titulo);
              return (
                <radialGradient
                  key={`grad-${slice.id}`}
                  id={`eko-slice-grad-${idx}`}
                  cx="50%"
                  cy="50%"
                  r="65%"
                >
                  <stop offset="0%" stopColor={meta.sliceBg[0]} />
                  <stop offset="100%" stopColor={meta.sliceBg[1]} />
                </radialGradient>
              );
            })}
            <radialGradient id="eko-winner-grad" cx="50%" cy="50%" r="70%">
              <stop offset="0%" stopColor="#266318" />
              <stop offset="100%" stopColor="#12380C" />
            </radialGradient>
            <radialGradient id="eko-bezel-grad" cx="50%" cy="50%" r="55%">
              <stop offset="82%" stopColor="#020804" />
              <stop offset="94%" stopColor="#0A2814" />
              <stop offset="100%" stopColor="#041209" />
            </radialGradient>
          </defs>

          {/* Bisel exterior metálico CRT */}
          <circle
            cx={cx}
            cy={cy}
            r={bezelR}
            fill="url(#eko-bezel-grad)"
            stroke="#067432"
            strokeWidth="2.5"
          />
          <circle
            cx={cx}
            cy={cy}
            r={wheelR + 4}
            fill="none"
            stroke="#C9F72D"
            strokeOpacity="0.35"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* 24 focos LED perimetrales estilo arcade */}
          {Array.from({ length: bulbCount }).map((_, i) => {
            const angle = (i * 360) / bulbCount;
            const pos = polarToCartesian(cx, cy, bezelR - 9, angle);
            const isGold = i % 3 === 0;
            const isAcid = i % 3 === 1;
            const fill = isAcid ? '#C9F72D' : isGold ? '#BD9945' : '#6ABD45';
            return (
              <g key={`bulb-${i}`}>
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={spinning ? 4.4 : 3.2}
                  fill={fill}
                  opacity={spinning ? 0.28 : 0.16}
                />
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={isAcid ? 2.7 : 2.1}
                  fill={fill}
                  opacity={spinning ? 1 : 0.85}
                />
              </g>
            );
          })}

          {/* Disco giratorio con gajos, íconos y tipografía */}
          <g
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transformOrigin: `${cx}px ${cy}px`,
              transition: spinning
                ? 'transform 4.6s cubic-bezier(0.1, 0.86, 0.14, 1)'
                : 'transform 0.35s ease-out',
            }}
          >
            {slices.map((slice, idx) => {
              const startDeg = idx * sliceAngle;
              const endDeg = startDeg + sliceAngle;
              const midDeg = startDeg + sliceAngle / 2;
              const meta = getBenefitMeta(slice.tipo, slice.titulo);
              const isWinner = !spinning && winningIndex === idx;
              const outOfStock = slice.stock <= 0;
              const [line1, line2] = splitLabel(slice.titulo, count > 5 ? 11 : 14);
              const edgePos = polarToCartesian(cx, cy, wheelR - 3, startDeg);

              return (
                <g key={slice.id}>
                  <path
                    d={describeWedge(cx, cy, wheelR, startDeg, endDeg)}
                    fill={
                      isWinner
                        ? 'url(#eko-winner-grad)'
                        : outOfStock
                          ? '#050B07'
                          : `url(#eko-slice-grad-${idx})`
                    }
                    stroke={isWinner ? '#C9F72D' : '#067432'}
                    strokeWidth={isWinner ? 2.8 : 1.5}
                  />

                  {/* Borde acento por tipo de beneficio en el borde exterior del gajo */}
                  <path
                    d={describeWedge(cx, cy, wheelR, startDeg + 1, endDeg - 1)}
                    fill="none"
                    stroke={meta.accent}
                    strokeOpacity={isWinner ? 0.95 : outOfStock ? 0.15 : 0.45}
                    strokeWidth={isWinner ? 2.5 : 1.2}
                  />

                  {/* Pin metálico divisorio en cada frontera */}
                  <circle
                    cx={edgePos.x}
                    cy={edgePos.y}
                    r="2.4"
                    fill="#EBF1FF"
                    stroke="#020804"
                    strokeWidth="1"
                  />

                  {/* Ícono + etiqueta radial alineada al centro del gajo */}
                  <g transform={`rotate(${midDeg - 90} ${cx} ${cy})`}>
                    <text
                      x={cx + wheelR * 0.83}
                      y={cy}
                      fontSize="14"
                      textAnchor="middle"
                      dominantBaseline="central"
                      opacity={outOfStock ? 0.35 : 1}
                    >
                      {meta.icon}
                    </text>
                    <text
                      x={cx + wheelR * 0.54}
                      y={line2 ? cy - 5.5 : cy}
                      fill={isWinner ? '#C9F72D' : outOfStock ? '#5C6F62' : '#EBF1FF'}
                      fontSize={count > 6 ? '8.5' : '9.8'}
                      fontWeight="800"
                      fontFamily="monospace"
                      textAnchor="middle"
                      dominantBaseline="central"
                      letterSpacing="0.05em"
                    >
                      {line1}
                    </text>
                    {line2 && (
                      <text
                        x={cx + wheelR * 0.54}
                        y={cy + 6.5}
                        fill={isWinner ? '#EBF1FF' : outOfStock ? '#47574C' : meta.accent}
                        fontSize={count > 6 ? '7.8' : '8.8'}
                        fontWeight="700"
                        fontFamily="monospace"
                        textAnchor="middle"
                        dominantBaseline="central"
                        letterSpacing="0.04em"
                      >
                        {line2}
                      </text>
                    )}
                  </g>
                </g>
              );
            })}

            {/* Anillo central técnico */}
            <circle cx={cx} cy={cy} r={47} fill="#020804" stroke="#067432" strokeWidth="2.5" />
            <circle
              cx={cx}
              cy={cy}
              r={42}
              fill="none"
              stroke="#C9F72D"
              strokeOpacity="0.5"
              strokeWidth="1.2"
              strokeDasharray="3 3"
            />
          </g>
        </svg>

        {/* Botón central táctil GIRAR */}
        <button
          type="button"
          onClick={onSpin}
          disabled={!canSpin || spinning}
          className="absolute left-1/2 top-1/2 z-20 flex h-[80px] w-[80px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border-2 border-[#C9F72D] bg-gradient-to-b from-[#0E2B14] to-[#020804] text-xs font-extrabold tracking-widest text-[#C9F72D] shadow-[0_0_24px_rgba(201,247,45,0.5),inset_0_0_12px_rgba(201,247,45,0.2)] transition hover:bg-[#C9F72D] hover:text-black active:scale-95 disabled:border-[#067432] disabled:text-[#6ABD45]/50 disabled:shadow-none"
        >
          <span className="text-[9px] tracking-[0.2em] opacity-80">EKO</span>
          <span className="text-xs">{spinning ? '•••' : 'GIRAR'}</span>
        </button>
      </div>
    </div>
  );
}
