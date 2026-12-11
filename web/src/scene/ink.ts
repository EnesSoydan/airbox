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
 * Kalem: bir tutmanın noktalarını çizgiye çevirir.
 * Kuyruk kırpma: oran tailAbove'u aşınca gelen noktalar bekletilir (pending).
 * Oran geri inerse bekleyenler çizgiye eklenir, kalem kalkarsa atılır.
 */
export class Pen {
  readonly stroke: Stroke = { points: [] };
  private pending: TimedPoint[] = [];

  constructor(private tailAbove: number) {}

  /** p: mürekkep uzayında nokta, tMs: milisaniye, ratio: yoksa basılı sayılır. */
  add(p: Point, tMs: number, ratio?: number) {
    const pt = { x: p.x, y: p.y, t: tMs };
    if (ratio !== undefined && ratio > this.tailAbove) {
      this.pending.push(pt);
      return;
    }
    this.stroke.points.push(...this.pending, pt);
    this.pending = [];
  }

  /** Kalem kalktı: bekleyen kuyruk atılır. */
  finish(): Stroke {
    this.pending = [];
    return this.stroke;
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
