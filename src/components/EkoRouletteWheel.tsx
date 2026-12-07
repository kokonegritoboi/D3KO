'use client';

import { useEffect, useMemo, useRef } from 'react';
import { getBenefitMeta } from '@/lib/beneficios-nativos';
import { useThemeLab } from '@/components/ThemeLabProvider';

export interface RouletteSlice {
  id: string;
  titulo: string;
  tipo: string;
  stock: number;
  valor_beneficio?: number;
}

function playRouletteSound(kind: 'tick' | 'win', isWii: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const wave: OscillatorType = isWii ? 'sine' : 'square';

    if (kind === 'tick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(isWii ? 1040 : 760, now);
      osc.frequency.exponentialRampToValueAtTime(isWii ? 620 : 280, now + 0.028);
      gain.gain.setValueAtTime(isWii ? 0.055 : 0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.036);
      window.setTimeout(() => ctx.close().catch(() => {}), 80);
    } else {
      const notes = isWii ? [587.33, 783.99, 987.77, 1174.66] : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + i * 0.075);
        gain.gain.setValueAtTime(isWii ? 0.07 : 0.055, now + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.27);
      });
      window.setTimeout(() => ctx.close().catch(() => {}), 720);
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

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeWedge(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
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
  const { theme, mode } = useThemeLab();
  const isWii = theme === 'tema-2';
  const isAura = theme === 'tema-3';
  const isDark = mode === 'dark';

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

  useEffect(() => {
    if (spinning && !prevSpinRef.current) {
      const delays = [80, 170, 270, 390, 530, 700, 910, 1170, 1490, 1880, 2360, 2940, 3620, 4250];
      const timers = delays.map((ms) => window.setTimeout(() => playRouletteSound('tick', isWii || isAura), ms));
      prevSpinRef.current = true;
      return () => timers.forEach((t) => window.clearTimeout(t));
    }
    if (!spinning && prevSpinRef.current) {
      prevSpinRef.current = false;
      if (winningIndex !== null) {
        playRouletteSound('win', isWii || isAura);
      }
    }
  }, [spinning, winningIndex, isWii, isAura]);

  // Render pixel-art 96x96 únicamente para Tema 1 (Terminal)
  useEffect(() => {
    if (isWii || isAura) return;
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

        if (dist > outerBezelR) continue;
        if (dist >= outerBezelR - 1.5) {
          setPixel(x, y, bezelBright);
          continue;
        }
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
        if (dist >= wheelR) {
          setPixel(x, y, bezelBorder);
          continue;
        }
        if (dist <= hubInnerR) {
          setPixel(x, y, dist <= 1.8 ? acid : hubDark);
          continue;
        }
        if (dist <= hubOuterR) {
          setPixel(x, y, dist >= hubOuterR - 1.2 ? acid : bezelBorder);
          continue;
        }

        let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (deg < 0) deg += 360;
        const sliceIdx = Math.min(count - 1, Math.floor(deg / sliceAngle));
        const localDeg = deg - sliceIdx * sliceAngle;
        const distToEdgeDeg = Math.min(localDeg, sliceAngle - localDeg);
        const arcPx = (distToEdgeDeg * Math.PI * dist) / 180;

        const isWinner = !spinning && winningIndex === sliceIdx;
        const m = metas[sliceIdx];

        if (arcPx < 0.85) {
          setPixel(x, y, isWinner ? acid : bezelBorder);
          continue;
        }
        if (dist >= wheelR - 2.3) {
          setPixel(x, y, isWinner ? acid : m.outOfStock ? bezelDark : m.accent);
          continue;
        }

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
  }, [isWii, isAura, slices, spinning, winningIndex]);

  const count = slices.length;
  const sliceAngle = 360 / count;
  const spinTransition = spinning
    ? 'transform 4.6s cubic-bezier(0.1, 0.86, 0.14, 1)'
    : 'transform 0.35s ease-out';

  /* ========================================================================
     RULETA ESTILO CONSOLA WII (DISCO PERLADO + BRILLO CYAN + ICONOS DERECHOS)
     ======================================================================== */
  if (isAura) {
    const auraPalette = [
      ['#10B981', '#064E3B'],
      ['#06B6D4', '#164E63'],
      ['#8B5CF6', '#3B0764'],
      ['#F43F5E', '#4C0519'],
      ['#F59E0B', '#451A03'],
      ['#84CC16', '#1A2E05'],
    ];
    const isLight = mode === 'light';
    const count = Math.max(slices.length, 1);
    const sliceDeg = 360 / count;

    return (
      <div className="relative mx-auto flex w-full max-w-[320px] flex-col items-center select-none py-2">
        {/* Puntero luminoso superior */}
        <div
          className="relative z-20 -mb-3 flex h-7 w-7 items-center justify-center rounded-full"
          style={{
            background: 'linear-gradient(135deg, #34D399 0%, #22D3EE 100%)',
            boxShadow: '0 0 18px rgba(34, 211, 238, 0.75), inset 0 1px 1px rgba(255,255,255,0.8)',
          }}
        >
          <div className="h-0 w-0 border-l-[6px] border-r-[6px] border-t-[9px] border-l-transparent border-r-transparent border-t-black translate-y-[2px]" />
        </div>

        {/* Chasis Chromatic Orb */}
        <div
          className="relative flex aspect-square w-[284px] items-center justify-center rounded-full p-2.5"
          style={{
            background: isLight
              ? 'linear-gradient(145deg, #FFFFFF 0%, #E2E8F0 100%)'
              : 'linear-gradient(145deg, #161B26 0%, #06080D 100%)',
            border: isLight ? '1px solid rgba(15,23,42,0.12)' : '1px solid rgba(255,255,255,0.16)',
            boxShadow: isLight
              ? '0 22px 46px rgba(15, 23, 42, 0.14), inset 0 1px 0 #FFFFFF'
              : '0 24px 54px rgba(0, 0, 0, 0.75), 0 0 38px rgba(16, 185, 129, 0.16), inset 0 1px 0 rgba(255,255,255,0.18)',
          }}
        >
          {/* Disco giratorio SVG */}
          <div
            className="relative h-full w-full rounded-full overflow-hidden"
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transition: spinning
                ? 'transform 4.6s cubic-bezier(0.14, 0.88, 0.22, 1)'
                : 'transform 300ms ease-out',
            }}
          >
            <svg viewBox="0 0 200 200" className="h-full w-full">
              <defs>
                {slices.map((s, idx) => {
                  const [c1, c2] = auraPalette[idx % auraPalette.length];
                  return (
                    <radialGradient key={s.id} id={`aura-grad-${idx}`} cx="50%" cy="50%" r="55%">
                      <stop offset="18%" stopColor={c2} stopOpacity="0.96" />
                      <stop offset="100%" stopColor={c1} stopOpacity="0.88" />
                    </radialGradient>
                  );
                })}
                <radialGradient id="aura-dome" cx="35%" cy="25%" r="70%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
                  <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.03" />
                  <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
                </radialGradient>
              </defs>

              {slices.map((s, idx) => {
                const start = idx * sliceDeg - 90;
                const end = start + sliceDeg;
                const d = describeWedge(100, 100, 98, start, end);
                const isWinner = !spinning && winningIndex === idx;
                return (
                  <path
                    key={s.id}
                    d={d}
                    fill={`url(#aura-grad-${idx})`}
                    stroke={isWinner ? '#FFFFFF' : 'rgba(255,255,255,0.18)'}
                    strokeWidth={isWinner ? 2.2 : 0.8}
                  />
                );
              })}

              {/* Anillos de telemetría */}
              <circle cx="100" cy="100" r="95" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" strokeDasharray="2 5" />
              <circle cx="100" cy="100" r="32" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="0.7" />
              <circle cx="100" cy="100" r="98" fill="url(#aura-dome)" pointerEvents="none" />
            </svg>

            {/* Íconos en cápsulas vítreas siempre derechos */}
            {slices.map((s, idx) => {
              const midDeg = idx * sliceDeg + sliceDeg / 2 - 90;
              const rad = (midDeg * Math.PI) / 180;
              const x = 50 + Math.cos(rad) * 32;
              const y = 50 + Math.sin(rad) * 32;
              const meta = getBenefitMeta(s.tipo);
              const isWinner = !spinning && winningIndex === idx;
              return (
                <div
                  key={s.id}
                  className="absolute flex h-10 w-10 items-center justify-center rounded-full text-lg"
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    transform: `translate(-50%, -50%) rotate(${-rotationDeg}deg)`,
                    transition: spinning
                      ? 'transform 4.6s cubic-bezier(0.14, 0.88, 0.22, 1)'
                      : 'transform 300ms ease-out',
                    background: isWinner ? 'rgba(255,255,255,0.95)' : 'rgba(6, 8, 13, 0.65)',
                    border: isWinner ? '2px solid #34D399' : '1px solid rgba(255,255,255,0.28)',
                    boxShadow: isWinner
                      ? '0 0 18px rgba(52, 211, 153, 0.85)'
                      : 'inset 0 1px 0 rgba(255,255,255,0.25)',
                    backdropFilter: 'blur(6px)',
                  }}
                  title={s.titulo}
                >
                  <span>{meta.icon}</span>
                </div>
              );
            })}
          </div>

          {/* Núcleo central minimalista Aura */}
          <div
            className="pointer-events-none absolute flex h-11 w-11 items-center justify-center rounded-full"
            style={{
              background: isLight ? '#FFFFFF' : '#0B0D12',
              border: '1px solid rgba(255,255,255,0.25)',
              boxShadow: '0 6px 18px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.35)',
            }}
          >
            <img src="/logo.svg" alt="D3KO" className="h-6 w-6 rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  if (isWii) {
    const cx = 160;
    const cy = 160;
    const wheelR = 136;
    const wiiLightSlices = ['#FFFFFF', '#E6F4FE', '#F1F5FA', '#DCEEFB'];
    const wiiDarkSlices = ['#1C2C42', '#132236', '#18273B', '#101C2D'];
    const palette = isDark ? wiiDarkSlices : wiiLightSlices;

    return (
      <div className="relative mx-auto flex flex-col items-center justify-center select-none py-2">
        {/* Puntero brillante estilo Wii Cyan */}
        <div className="relative z-30 -mb-4 flex flex-col items-center">
          <svg
            width="34"
            height="30"
            viewBox="0 0 34 30"
            className={`drop-shadow-[0_3px_8px_rgba(0,168,232,0.55)] transition-transform duration-150 ${
              spinning ? 'scale-110' : ''
            }`}
          >
            <defs>
              <linearGradient id="wii-ptr-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#7CE0FF" />
                <stop offset="55%" stopColor="#1EB2F5" />
                <stop offset="100%" stopColor="#0082C8" />
              </linearGradient>
            </defs>
            <path
              d="M5 4 Q17 0 29 4 L19 26 Q17 29 15 26 Z"
              fill="url(#wii-ptr-grad)"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </svg>
        </div>

        {/* Marco circular estilo Disco Wii */}
        <div
          className="relative h-[296px] w-[296px] sm:h-[336px] sm:w-[336px] rounded-full p-2.5"
          style={{
            background: isDark
              ? 'linear-gradient(180deg, #273A54 0%, #121D2E 100%)'
              : 'linear-gradient(180deg, #FFFFFF 0%, #DCE4EE 100%)',
            border: `3px solid ${isDark ? '#38BDF8' : '#34B6F4'}`,
            boxShadow: isDark
              ? '0 10px 30px rgba(0,0,0,0.5), 0 0 0 4px rgba(56,189,248,0.18), inset 0 2px 2px rgba(255,255,255,0.15)'
              : '0 10px 26px rgba(43,54,69,0.15), 0 0 0 4px rgba(52,182,244,0.2), inset 0 2px 2px #FFFFFF',
          }}
        >
          <div
            className="relative h-full w-full"
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transition: spinTransition,
            }}
          >
            <svg viewBox="0 0 320 320" className="h-full w-full">
              <defs>
                <linearGradient id="wii-glass-shine" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? '0.16' : '0.55'} />
                  <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
                <radialGradient id="wii-hub-grad" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor={isDark ? '#47658A' : '#FFFFFF'} />
                  <stop offset="100%" stopColor={isDark ? '#142033' : '#C6D2E0'} />
                </radialGradient>
              </defs>

              {/* Aro metálico exterior con 16 puntos LED cyan */}
              <circle
                cx={cx}
                cy={cy}
                r={154}
                fill={isDark ? '#0F1826' : '#E7EDF4'}
                stroke={isDark ? '#334E70' : '#B7C5D6'}
                strokeWidth="2"
              />
              {Array.from({ length: 16 }).map((_, i) => {
                const pos = polarToCartesian(cx, cy, 146, i * 22.5);
                const isCyan = i % 2 === 0;
                return (
                  <circle
                    key={`wii-led-${i}`}
                    cx={pos.x}
                    cy={pos.y}
                    r={isCyan ? 3.2 : 2.2}
                    fill={isCyan ? '#34B6F4' : isDark ? '#54739A' : '#A8B8CB'}
                  />
                );
              })}

              {/* Gajos brillantes */}
              {slices.map((slice, idx) => {
                const startDeg = idx * sliceAngle;
                const endDeg = startDeg + sliceAngle;
                const isWinner = !spinning && winningIndex === idx;
                const outOfStock = slice.stock <= 0;
                const fill = isWinner
                  ? isDark
                    ? '#0C4A6E'
                    : '#CBEBFE'
                  : outOfStock
                    ? isDark
                      ? '#0B121D'
                      : '#E2E7EE'
                    : palette[idx % palette.length];

                return (
                  <path
                    key={slice.id}
                    d={describeWedge(cx, cy, wheelR, startDeg, endDeg)}
                    fill={fill}
                    stroke={isWinner ? '#34B6F4' : isDark ? '#2B4260' : '#C2CFE0'}
                    strokeWidth={isWinner ? 3 : 1.6}
                  />
                );
              })}

              {/* Brillo vítreo estilo Frutiger Aero sobre la mitad superior */}
              <ellipse cx={cx} cy={cy - 44} rx={104} ry={66} fill="url(#wii-glass-shine)" />

              {/* Eje central estilo agujero de Disco Wii (sin botón) */}
              <circle
                cx={cx}
                cy={cy}
                r={26}
                fill="url(#wii-hub-grad)"
                stroke={isDark ? '#38BDF8' : '#9EB0C5'}
                strokeWidth="2.5"
              />
              <circle
                cx={cx}
                cy={cy}
                r={11}
                fill={isDark ? '#0B121D' : '#EBF0F6'}
                stroke="#34B6F4"
                strokeWidth="2"
              />
            </svg>

            {/* Íconos en medallones plásticos Wii SIEMPRE DERECHOS */}
            {slices.map((slice, idx) => {
              const midDeg = idx * sliceAngle + sliceAngle / 2;
              const rad = ((midDeg - 90) * Math.PI) / 180;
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
                    className="flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-full text-xl sm:text-2xl"
                    style={{
                      transform: `rotate(${-rotationDeg}deg)`,
                      transition: spinTransition,
                      opacity: outOfStock ? 0.4 : 1,
                      background: isWinner
                        ? 'linear-gradient(180deg, #5FD5FF 0%, #0095E0 100%)'
                        : isDark
                          ? 'linear-gradient(180deg, #2B405D 0%, #152236 100%)'
                          : 'linear-gradient(180deg, #FFFFFF 0%, #E1E8F0 100%)',
                      border: `2px solid ${
                        isWinner ? '#FFFFFF' : isDark ? '#46678F' : '#AEBDCE'
                      }`,
                      boxShadow: isWinner
                        ? '0 0 16px rgba(52,182,244,0.85), inset 0 2px 2px rgba(255,255,255,0.6)'
                        : '0 3px 8px rgba(0,0,0,0.18), inset 0 2px 1px rgba(255,255,255,0.45)',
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

  /* ========================================================================
     RULETA PIXEL-ART CRT PARA TEMA 1 (TERMINAL)
     ======================================================================== */
  return (
    <div className="relative mx-auto flex flex-col items-center justify-center select-none py-2">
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

          {slices.map((slice, idx) => {
            const midDeg = idx * sliceAngle + sliceAngle / 2;
            const rad = ((midDeg - 90) * Math.PI) / 180;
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
