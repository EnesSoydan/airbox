// Dikdörtgen geometrisi ve hit test. Saf TypeScript.

import type { Point, Rect } from '../types';

export type { Rect };

/** Hangi kenarlar çekiliyor. Köşe = iki kenar. */
export type Sides = { left: boolean; right: boolean; top: boolean; bottom: boolean };

/** Noktanın kutuda denk geldiği bölge. Öncelik: köşe/kenar > taşıma şeridi > iç. */
export type Region =
  | { kind: 'resize'; sides: Sides }
  | { kind: 'move' }
  | { kind: 'button'; action: 'undo' | 'clear' }
  | { kind: 'candidate'; index: number }
  | { kind: 'inside' };

/** İki noktayı köşe kabul eden dikdörtgen. */
export function rectFromPoints(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
}

export const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * p kutunun neresinde? edgeGrab: kenarın toplam tutma kalınlığı (iki yana yarısı).
 * Kenar bandı kutunun biraz dışına da taşar; havada kenarı ıskalamak kolay olmasın.
 */
export function hitTest(
  r: Rect,
  p: Point,
  edgeGrab: number,
  moveStrip: number,
  buttonPx = 0,
  candidates = 0,
  candidatePx = 0,
): Region | null {
  const half = edgeGrab / 2;
  const right = r.x + r.w;
  const bottom = r.y + r.h;
  if (p.x < r.x - half || p.x > right + half || p.y < r.y - half || p.y > bottom + half) return null;

  const dl = Math.abs(p.x - r.x);
  const dr = Math.abs(p.x - right);
  const dt = Math.abs(p.y - r.y);
  const db = Math.abs(p.y - bottom);
  // Kutu çok darsa iki kenar da yakın olabilir: yakın olanı seç.
  const sides: Sides = {
    left: dl <= half && dl <= dr,
    right: dr <= half && dr < dl,
    top: dt <= half && dt <= db,
    bottom: db <= half && db < dt,
  };
  if (sides.left || sides.right || sides.top || sides.bottom) return { kind: 'resize', sides };
  if (p.y < r.y + moveStrip) {
    const b = buttonRects(r, edgeGrab, moveStrip, buttonPx);
    for (const action of ['undo', 'clear'] as const) {
      const q = b[action];
      if (q && p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h) return { kind: 'button', action };
    }
    return { kind: 'move' };
  }
  const c = candidateRects(r, edgeGrab, moveStrip, candidates, candidatePx);
  for (let i = 0; i < c.length; i++) {
    const q = c[i];
    if (p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h) return { kind: 'candidate', index: i };
  }
  return { kind: 'inside' };
}

/**
 * Yalnızca çekilen kenarları değiştirir: o kenar, tutma anındaki yerinden (start) dx, dy kadar gider.
 * Öteki kenarlar kutunun şimdiki halinden (current) alınır; böylece iki el aynı kutunun
 * iki kenarını aynı anda, birbirini ezmeden çekebilir. Kutu en küçük boyutun altına inmez.
 */
export function resizeRect(
  current: Rect,
  start: Rect,
  sides: Sides,
  dx: number,
  dy: number,
  minW: number,
  minH: number,
): Rect {
  let left = current.x;
  let right = current.x + current.w;
  let top = current.y;
  let bottom = current.y + current.h;
  if (sides.left) left = Math.min(start.x + dx, right - minW);
  if (sides.right) right = Math.max(start.x + start.w + dx, left + minW);
  if (sides.top) top = Math.min(start.y + dy, bottom - minH);
  if (sides.bottom) bottom = Math.max(start.y + start.h + dy, top + minH);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Kutuyu sabit bir merkezin etrafında ölçekler; en küçük boyutun altına inmez. */
export function scaleRect(start: Rect, about: Point, s: number, minW: number, minH: number): Rect {
  const sx = Math.max(s, minW / start.w);
  const sy = Math.max(s, minH / start.h);
  return {
    x: about.x + (start.x - about.x) * sx,
    y: about.y + (start.y - about.y) * sy,
    w: start.w * sx,
    h: start.h * sy,
  };
}

/**
 * Üst şeridin sağ ucundaki geri al ve sil düğmeleri: sağ kenar bandının hemen solunda, şeridin
 * kenar bandından aşağı kalan kısmında dikeyde ortalı. Kutu darsa (taşıma şeridine yer kalmazsa) yok.
 */
export function buttonRects(r: Rect, edgeGrab: number, moveStrip: number, size: number): { undo?: Rect; clear?: Rect } {
  const half = edgeGrab / 2;
  if (size <= 0 || r.w < 2 * half + 3 * size) return {};
  const y = r.y + half + Math.max(0, (moveStrip - half - size) / 2);
  const clear = { x: r.x + r.w - half - size, y, w: size, h: size };
  const undo = { x: clear.x - size, y, w: size, h: size };
  return { undo, clear };
}

/**
 * Aday düğmeleri: kutunun altında, alt kenar bandının hemen üstünde, eşit genişlikte yan yana.
 * Kutu, taşıma şeridi ile düğmeler arasında yazıya yer kalmayacak kadar alçaksa yok.
 */
export function candidateRects(r: Rect, edgeGrab: number, moveStrip: number, count: number, h: number): Rect[] {
  const half = edgeGrab / 2;
  if (count <= 0 || h <= 0 || r.h < moveStrip + h + half + h) return [];
  const w = (r.w - 2 * half) / count;
  const y = r.y + r.h - half - h;
  return Array.from({ length: count }, (_, i) => ({ x: r.x + half + i * w, y, w, h }));
}
