// İki elin durum makinelerini birlikte yürütür. Saf TypeScript.
// Şimdilik eller MediaPipe etiketiyle eşleşiyor; PLAN'daki "eller yaklaşınca karışır"
// riski görülürse burada önceki konuma göre eşleştirmeye geçilir.

import type { OneEuroParams, PinchParams } from '../config';
import type { FrameRecord, GestureEvent } from '../types';
import { PinchMachine } from './pinchMachine';

export class HandGestures {
  readonly left: PinchMachine;
  readonly right: PinchMachine;

  constructor(pinch: PinchParams, euro: OneEuroParams) {
    this.left = new PinchMachine('left', pinch, euro);
    this.right = new PinchMachine('right', pinch, euro);
  }

  update(frame: FrameRecord): GestureEvent[] {
    const find = (h: 'left' | 'right') => frame.hands.find((x) => x.hand === h) ?? null;
    return [...this.left.update(find('left'), frame.t), ...this.right.update(find('right'), frame.t)];
  }
}

/** Olay akışından tutma aralıklarını çıkarır: [başlangıç, bitiş] saniye. */
export function gripIntervals(events: GestureEvent[], hand: 'left' | 'right'): [number, number][] {
  const out: [number, number][] = [];
  let start: number | null = null;
  for (const e of events) {
    if (e.hand !== hand) continue;
    if (e.type === 'pinchStart') start = e.t;
    if (e.type === 'pinchEnd' && start !== null) {
      out.push([start, e.t]);
      start = null;
    }
  }
  return out;
}
