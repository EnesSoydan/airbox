// El noktalarından sayısal sinyaller. Saf TypeScript.
// Nokta numaraları: 0 bilek, 4 başparmak ucu, 8 işaret ucu, 9 orta parmak kökü,
// 10/14/18 orta-yüzük-serçe orta eklem (PIP), 12/16/20 uçlar.

import type { Point } from '../types';

export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Başparmak-işaret ucu mesafesi / el boyu (bilek-orta parmak kökü). Kameraya uzaklıktan bağımsız. */
export function pinchRatio(p: Point[]): number {
  return dist(p[4], p[8]) / dist(p[0], p[9]);
}

const OTHER_FINGERS: [tip: number, pip: number][] = [
  [12, 10],
  [16, 14],
  [20, 18],
];

/**
 * Orta, yüzük ve serçe parmağın açıklığı: uç-bilek / orta eklem-bilek, üçünün ortalaması.
 * Parmak açıkken uç eklemden uzaktadır (>1), kıvrıkken bileğe yaklaşır (<1).
 */
export function fingerOpenness(p: Point[]): number {
  let sum = 0;
  for (const [tip, pip] of OTHER_FINGERS) sum += dist(p[tip], p[0]) / dist(p[pip], p[0]);
  return sum / OTHER_FINGERS.length;
}

/** Tutma noktası: başparmak ve işaret ucunun ortası. */
export const pinchPoint = (p: Point[]): Point => mid(p[4], p[8]);
