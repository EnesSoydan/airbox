// Mürekkep: kalem, kuyruk kırpma, yeniden örnekleme, kutu koordinatları. Saf TypeScript.
//
// Çizgiler kutunun mürekkep uzayında saklanır: ekran = origin + yerel × scale.
// - Taşıma origin'i kaydırır, yazı kutuyla gider.
// - Zoom origin'i ve scale'i sabit merkeze göre ölçekler, yazı büyür.
// - Kenar çekme ve L kadrajı ink'e dokunmaz: yazı ekranda yerinde kalır, kutu çevresinde değişir.

import type { Point, Stroke } from '../types';

export type Ink = {
  origin: Point;
  scale: number;
  strokes: Stroke[];
  /** Şu an çizilen çizgi (kalem basılı); bitince strokes'a eklenir. */
  live: Stroke | null;
};

export const newInk = (origin: Point): Ink => ({ origin: { ...origin }, scale: 1, strokes: [], live: null });

export const toLocal = (ink: Ink, p: Point): Point => ({
  x: (p.x - ink.origin.x) / ink.scale,
  y: (p.y - ink.origin.y) / ink.scale,
});

export const toScreen = (ink: Ink, p: Point): Point => ({
  x: ink.origin.x + p.x * ink.scale,
  y: ink.origin.y + p.y * ink.scale,
});

/** Zoom: ink, about merkezine göre s kat. */
export function scaleInk(start: { origin: Point; scale: number }, about: Point, s: number): { origin: Point; scale: number } {
  return {
    origin: { x: about.x + (start.origin.x - about.x) * s, y: about.y + (start.origin.y - about.y) * s },
    scale: start.scale * s,
  };
}

type TimedPoint = { x: number; y: number; t: number };

/**
 * Kalem: bir yazma tutmasının noktalarını çizgilere çevirir. Bir tutmada birden çok çizgi olabilir.
 * - Kalem tutma başında iner.
 * - Oran upAbove'u aşınca kalkar: bekleyen noktalar atılır, çizgi biter. Tutma sürse de çizilmez.
 * - Kalkıkken oran downBelow'un altına inince yeniden iner, yeni çizgi başlar.
 * - Kuyruk kırpma: basılıyken oran downBelow'un üstündeki noktalar bekletilir. Oran geri inerse
 *   çizgiye eklenir, kalem kalkarsa atılır.
 */
export class Pen {
  /** Kalem basılıyken çizilen çizgi; kalkıkken null. */
  current: Stroke | null = { points: [] };
  private pending: TimedPoint[] = [];

  constructor(
    private downBelow: number,
    private upAbove: number,
  ) {}

  /** p: mürekkep uzayında nokta, tMs: milisaniye, ratio: yoksa basılı sayılır. Kalem kalktıysa biten çizgiyi döndürür. */
  add(p: Point, tMs: number, ratio?: number): Stroke | null {
    const pt = { x: p.x, y: p.y, t: tMs };
    if (!this.current) {
      if (ratio === undefined || ratio < this.downBelow) this.current = { points: [pt] };
      return null;
    }
    if (ratio !== undefined && ratio > this.upAbove) return this.lift();
    if (ratio !== undefined && ratio > this.downBelow) {
      this.pending.push(pt);
      return null;
    }
    this.current.points.push(...this.pending, pt);
    this.pending = [];
    return null;
  }

  /** Tutma bitti: kalem kalkar. Biten çizgi (boşsa null). */
  finish(): Stroke | null {
    return this.lift();
  }

  private lift(): Stroke | null {
    const s = this.current;
    this.current = null;
    this.pending = [];
    return s && s.points.length > 0 ? s : null;
  }
}

/**
 * Çizgiyi yol boyunca eşit aralıklı noktalara böler (doğrusal ara değer). İlk ve son nokta korunur.
 * Tek noktalı çizgi (i'nin noktası) olduğu gibi döner.
 */
export function resample(points: TimedPoint[], step: number): TimedPoint[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out: TimedPoint[] = [{ ...points[0] }];
  let need = step; // bir sonraki noktaya kalan yol
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1];
    const b = points[i];
    let seg = Math.hypot(b.x - a.x, b.y - a.y);
    while (seg >= need) {
      const k = need / seg;
      const p = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, t: a.t + (b.t - a.t) * k };
      out.push(p);
      a = p;
      seg -= need;
      need = step;
    }
    need -= seg;
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (tail.x !== last.x || tail.y !== last.y) out.push({ ...last });
  return out;
}
