export interface EkoClockCalibration {
  offsetMs: number;
  rttMs: number;
}

/**
 * Calibra el reloj local contra /api/time usando 5 pings estilo NTP.
 * Descarta muestras lentas para reducir jitter en redes móviles.
 */
export async function calibrateEkoClock(samples = 5): Promise<EkoClockCalibration> {
  const results: EkoClockCalibration[] = [];

  for (let i = 0; i < samples; i++) {
    try {
      const t0 = performance.now();
      const localBefore = Date.now();
      const res = await fetch(`/api/time?n=${i}&t=${localBefore}`, {
        cache: 'no-store',
      });
      const t1 = performance.now();
      if (!res.ok) continue;
      const data = (await res.json()) as { serverTime: number };
      const rttMs = t1 - t0;
      const estimatedClientAtServer = localBefore + rttMs / 2;
      const offsetMs = data.serverTime - estimatedClientAtServer;
      results.push({ offsetMs, rttMs });
    } catch {
      // Ignora pings fallidos
    }
    await new Promise((r) => setTimeout(r, 75));
  }

  if (results.length === 0) {
    return { offsetMs: 0, rttMs: 0 };
  }

  results.sort((a, b) => a.rttMs - b.rttMs);
  const best = results.slice(0, Math.min(3, results.length));
  const avgOffset = best.reduce((acc, item) => acc + item.offsetMs, 0) / best.length;
  const avgRtt = best.reduce((acc, item) => acc + item.rttMs, 0) / best.length;

  return {
    offsetMs: Math.round(avgOffset),
    rttMs: Math.round(avgRtt),
  };
}

export function getServerNow(offsetMs: number): number {
  return Date.now() + offsetMs;
}

/**
 * Estima latencia de salida de audio (compensa audífonos Bluetooth en navegadores compatibles).
 */
export function getAudioOutputLatencySec(ctx: AudioContext): number {
  const anyCtx = ctx as AudioContext & { outputLatency?: number; baseLatency?: number };
  if (typeof anyCtx.outputLatency === 'number' && anyCtx.outputLatency > 0) {
    return anyCtx.outputLatency;
  }
  if (typeof anyCtx.baseLatency === 'number' && anyCtx.baseLatency > 0) {
    return anyCtx.baseLatency;
  }
  return 0;
}

/**
 * Calcula un playbackRate suave (0.96 - 1.04) para absorber micro-desfases sin cortes audibles.
 * driftSec > 0 significa que el cliente va atrasado respecto al borde en vivo.
 */
export function computeSyncPlaybackRate(driftSec: number): number {
  if (Math.abs(driftSec) < 0.05) return 1.0;
  if (driftSec > 0) {
    return Math.min(1.04, 1 + driftSec * 0.15);
  }
  return Math.max(0.96, 1 + driftSec * 0.15);
}
