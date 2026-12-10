// 1€ filter (Casiez, Roussel, Vogel 2012): hıza göre ayarlanan low-pass filter.
// Yavaşken kesim frekansı düşük, yani çok yumuşatır. Hızlıyken yükselir, yani az gecikir.

import type { OneEuroParams } from '../config';
import type { Point } from '../types';

/** Üstel yumuşatma katsayısı: dt saniyede, cutoff Hz cinsinden. */
function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuroFilter {
  private x: number | null = null;
  private dx = 0;
  private t = 0;

  constructor(private p: OneEuroParams) {}

  /** t: saniye. */
  filter(value: number, t: number): number {
    if (this.x === null || t <= this.t) {
      // İlk değer ya da zaman geri gitti: olduğu gibi al.
      if (this.x === null) this.x = value;
      this.t = t;
      return this.x;
    }
    const dt = t - this.t;
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.p.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.p.minCutoff + this.p.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    this.t = t;
    return this.x;
  }

  reset() {
    this.x = null;
    this.dx = 0;
  }
}

/** x ve y için ayrı birer filtre. */
export class PointFilter {
  private fx: OneEuroFilter;
  private fy: OneEuroFilter;

  constructor(p: OneEuroParams) {
    this.fx = new OneEuroFilter(p);
    this.fy = new OneEuroFilter(p);
  }

  filter(pt: Point, t: number): Point {
    return { x: this.fx.filter(pt.x, t), y: this.fy.filter(pt.y, t) };
  }

  reset() {
    this.fx.reset();
    this.fy.reset();
  }
}
