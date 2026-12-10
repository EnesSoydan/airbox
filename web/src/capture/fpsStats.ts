// Kare zaman damgalarından gerçek FPS istatistiği. DOM bilmez.

export type FpsStats = {
  fps: number; // son penceredeki gerçek FPS
  meanMs: number; // ortalama kare aralığı
  p95Ms: number; // aralıkların %95'i bundan kısa
  maxMs: number; // en kötü aralık
  drops: number; // ortancanın dropFactor katından uzun aralık sayısı
  frames: number; // penceredeki kare sayısı
};

/**
 * times: kameranın verdiği kare zamanları (saniye, artan sırada).
 * Yalnızca son windowSec saniyeye bakar.
 */
export function computeFpsStats(times: number[], windowSec: number, dropFactor: number): FpsStats | null {
  if (times.length < 2) return null;
  const last = times[times.length - 1];
  const win = times.filter((t) => t >= last - windowSec);
  if (win.length < 2) return null;

  const gaps: number[] = [];
  for (let i = 1; i < win.length; i++) gaps.push((win[i] - win[i - 1]) * 1000);
  const sorted = [...gaps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const span = win[win.length - 1] - win[0];

  return {
    fps: (win.length - 1) / span,
    meanMs: gaps.reduce((a, b) => a + b, 0) / gaps.length,
    p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))],
    maxMs: sorted[sorted.length - 1],
    drops: gaps.filter((g) => g > median * dropFactor).length,
    frames: win.length,
  };
}
