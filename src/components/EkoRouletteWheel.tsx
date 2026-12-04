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
      osc.type = 'square';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.025);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
      window.setTimeout(() => ctx.close().catch(() => {}), 80);
    } else {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now + i * 0.075);
        gain.gain.setValueAtTime(0.055, now + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.24);
      });
      window.setTimeout(() => ctx.close().catch(() => {}), 700);
    }
  } catch {
    // ignore audio lock
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function EkoRouletteWheel({
  premios,
  rotationDeg,
  spinning,
  winningIndex,
}: {
  premios: RouletteSlice[];
  rotationDeg: number;
  spinning: boolean;
  winningIndex: number | null;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevSpinRef = useRef(false);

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

  // Sonido retro chiptune de pines al girar y fanfarria al caer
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

  // Render pixel-art genuino en un buffer 96x96 escalado con image-rendering: pixelated
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const N = 96;
    canvas.width = N;
    canvas.height = N;
    const imgData = ctx.createImageData(N, N);
    const data = imgData.data;

    const cx = N / 2 - 0.5;
    const cy = N / 2 - 0.5;
    const outerBezelR = 46.5;
    const innerBezelR = 42.2;
    const wheelR = 40.5;
    const hubOuterR = 7.5;
    const hubInnerR = 4.2;
    const count = slices.length;
    const sliceAngle = 360 / count;

    const metas = slices.map((s) => {
      const m = getBenefitMeta(s.tipo, s.titulo);
      return {
        c0: hexToRgb(m.sliceBg[0]),
        c1: hexToRgb(m.sliceBg[1]),
        accent: hexToRgb(m.accent),
        outOfStock: s.stock <= 0,
      };
    });

    const bezelDark = hexToRgb('#04140A');
    const bezelBorder = hexToRgb('#067432');
    const bezelBright = hexToRgb('#6ABD45');
    const acid = hexToRgb('#C9F72D');
    const gold = hexToRgb('#BD9945');
    const winBg = hexToRgb('#1C5412');
    const hubDark = hexToRgb('#020804');

    const setPixel = (x: number, y: number, rgb: [number, number, number], a = 255) => {
      const idx = (y * N + x) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = a;
    };

    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);

        if (dist > outerBezelR) {
          continue; // transparente fuera del círculo pixelado
        }

        // Borde exterior pixelado
        if (dist >= outerBezelR - 1.5) {
          setPixel(x, y, bezelBright);
          continue;
        }

        // Anillo biselado con focos pixelados cada 22.5 grados
        if (dist >= innerBezelR) {
          let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          if (deg < 0) deg += 360;
          const bulbIdx = Math.round(deg / 22.5) % 16;
          const bulbDeg = bulbIdx * 22.5;
          const bRad = ((bulbDeg - 90) * Math.PI) / 180;
          const bx = cx + 44.3 * Math.cos(bRad);
          const by = cy + 44.3 * Math.sin(bRad);
          if (Math.hypot(x - bx, y - by) <= 1.25) {
            setPixel(x, y, bulbIdx % 2 === 0 ? acid : gold);
          } else {
            setPixel(x, y, (x + y) % 2 === 0 ? bezelDark : bezelBorder);
          }
          continue;
        }

        // Aro interior del bisel
        if (dist >= wheelR) {
          setPixel(x, y, bezelBorder);
          continue;
        }

        // Eje central pequeño pixelado (sin botón)
        if (dist <= hubInnerR) {
          setPixel(x, y, dist <= 1.8 ? acid : hubDark);
          continue;
        }
        if (dist <= hubOuterR) {
          setPixel(x, y, dist >= hubOuterR - 1.2 ? acid : bezelBorder);
          continue;
        }

        // Gajos pixelados con textura dither retro
        let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (deg < 0) deg += 360;
        const sliceIdx = Math.min(count - 1, Math.floor(deg / sliceAngle));
        const localDeg = deg - sliceIdx * sliceAngle;
        const distToEdgeDeg = Math.min(localDeg, sliceAngle - localDeg);
        const arcPx = (distToEdgeDeg * Math.PI * dist) / 180;

        const isWinner = !spinning && winningIndex === sliceIdx;
        const m = metas[sliceIdx];

        // Línea divisoria pixelada entre gajos
        if (arcPx < 0.85) {
          setPixel(x, y, isWinner ? acid : bezelBorder);
          continue;
        }

        // Borde acento pixelado en la orilla exterior de cada gajo
        if (dist >= wheelR - 2.3) {
          setPixel(x, y, isWinner ? acid : m.outOfStock ? bezelDark : m.accent);
          continue;
        }

        // Relleno con dither ajedrezado pixel-art
        const checker = (x + y) % 2 === 0;
        if (isWinner) {
          setPixel(x, y, checker ? winBg : bezelBorder);
        } else if (m.outOfStock) {
          setPixel(x, y, checker ? hubDark : bezelDark);
        } else {
          setPixel(x, y, dist < 24 ? (checker ? m.c0 : m.c1) : m.c1);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }, [slices, spinning, winningIndex]);

  const count = slices.length;
  const sliceAngle = 360 / count;
  const spinTransition = spinning
    ? 'transform 4.6s cubic-bezier(0.1, 0.86, 0.14, 1)'
    : 'transform 0.35s ease-out';

  return (
    <div className="relative mx-auto flex flex-col items-center justify-center select-none py-2">
      {/* Halo de fósforo CRT */}
      <div
        className={`pointer-events-none absolute h-[280px] w-[280px] sm:h-[320px] sm:w-[320px] rounded-full blur-3xl transition-opacity duration-500 ${
          spinning
            ? 'bg-[#C9F72D]/25 opacity-100'
            : winningIndex !== null
              ? 'bg-[#6ABD45]/25 opacity-95'
              : 'bg-[#067432]/25 opacity-75'
        }`}
      />

      {/* Puntero pixel-art fijo arriba a las 12 en punto */}
      <div className="relative z-30 -mb-3.5 flex flex-col items-center">
        <svg
          width="32"
          height="28"
          viewBox="0 0 16 14"
          shapeRendering="crispEdges"
          className={`drop-shadow-[0_0_10px_rgba(201,247,45,0.9)] transition-transform duration-150 ${
            spinning ? 'scale-110' : ''
          }`}
        >
          <rect x="2" y="0" width="12" height="2" fill="#020804" />
          <rect x="3" y="1" width="10" height="2" fill="#C9F72D" />
          <rect x="4" y="3" width="8" height="2" fill="#C9F72D" />
          <rect x="5" y="5" width="6" height="2" fill="#C9F72D" />
          <rect x="6" y="7" width="4" height="2" fill="#C9F72D" />
          <rect x="7" y="9" width="2" height="3" fill="#C9F72D" />
          <rect x="7" y="12" width="2" height="1" fill="#020804" />
        </svg>
      </div>

      {/* Ruleta pixelada giratoria */}
      <div className="relative h-[292px] w-[292px] sm:h-[336px] sm:w-[336px]">
        <div
          className="relative h-full w-full"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transition: spinTransition,
          }}
        >
          <canvas
            ref={canvasRef}
            className="h-full w-full"
            style={{ imageRendering: 'pixelated' }}
          />

          {/* Íconos de los premios SIEMPRE DERECHOS (contra-rotados al mismo ángulo exacto) */}
          {slices.map((slice, idx) => {
            const midDeg = idx * sliceAngle + sliceAngle / 2;
            const rad = ((midDeg - 90) * Math.PI) / 180;
            // Radio al 58% del centro al borde
            const leftPct = 50 + 27.5 * Math.cos(rad);
            const topPct = 50 + 27.5 * Math.sin(rad);
            const meta = getBenefitMeta(slice.tipo, slice.titulo);
            const isWinner = !spinning && winningIndex === idx;
            const outOfStock = slice.stock <= 0;

            return (
              <div
                key={slice.id}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
              >
                <div
                  className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center border-2 text-xl sm:text-2xl shadow-md ${
                    isWinner
                      ? 'border-[#C9F72D] bg-[#041A0B] shadow-[0_0_16px_rgba(201,247,45,0.8)]'
                      : outOfStock
                        ? 'border-[#067432]/40 bg-[#020804]/80 opacity-40'
                        : 'border-[#6ABD45]/75 bg-[#020804]/90'
                  }`}
                  style={{
                    transform: `rotate(${-rotationDeg}deg)`,
                    transition: spinTransition,
                  }}
                >
                  <span role="img" aria-label={slice.titulo}>
                    {meta.icon}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
