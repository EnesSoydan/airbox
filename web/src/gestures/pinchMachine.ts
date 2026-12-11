// Bir elin pinch durum makinesi. Saf TypeScript.
//
//   yok ──el görünür──▶ geziniyor ──oran < başla ve parmaklar açık, N kare──▶ tutuyor
//    ▲                     ▲                                                     │
//    └──el kayboldu────────┴──────── oran > bitir, ya da el grace'ten uzun yok ──┘
//
// Karar ham orana bakar (gecikme olmasın). 1€ filter yalnızca "at" konumunu yumuşatır.

import type { OneEuroParams, PinchParams } from '../config';
import { PointFilter } from '../signals/oneEuro';
import { fingerOpenness, pinchPoint, pinchRatio } from '../signals/pinch';
import type { GestureEvent, HandFrame, Handedness, Point } from '../types';

export type PinchState = 'absent' | 'hover' | 'pinching';

/** Debug paneli için son karenin sinyalleri. */
export type PinchSignals = {
  t: number;
  ratio: number | null;
  openness: number | null;
  state: PinchState;
  /** Yumuşatılmış tutma noktası; el yoksa null. */
  at: Point | null;
};

export class PinchMachine {
  state: PinchState = 'absent';
  last: PinchSignals = { t: 0, ratio: null, openness: null, state: 'absent', at: null };

  private candidate = 0;
  private lost = 0;
  private lastAt: Point = { x: 0, y: 0 };
  private filter: PointFilter;

  constructor(
    readonly hand: Handedness,
    private p: PinchParams,
    euro: OneEuroParams,
  ) {
    this.filter = new PointFilter(euro);
  }

  /** Her karede bir kez çağrılır. frame: bu el bu karede yoksa null. t: saniye. */
  update(frame: HandFrame | null, t: number): GestureEvent[] {
    if (!frame) return this.onLost(t);
    this.lost = 0;

    const ratio = pinchRatio(frame.points);
    const openness = fingerOpenness(frame.points);
    const at = this.filter.filter(pinchPoint(frame.points), t);
    this.lastAt = at;
    const events: GestureEvent[] = [];

    if (this.state === 'pinching') {
      if (ratio > this.p.endAbove) {
        this.state = 'hover';
        this.candidate = 0;
        events.push(this.event('pinchEnd', at, t, ratio));
      } else {
        events.push(this.event('pinchMove', at, t, ratio));
      }
    } else {
      this.state = 'hover';
      const ok = ratio < this.p.startBelow && openness > this.p.minOpenness;
      this.candidate = ok ? this.candidate + 1 : 0;
      if (this.candidate >= this.p.startFrames) {
        this.state = 'pinching';
        events.push(this.event('pinchStart', at, t, ratio));
      }
    }

    this.last = { t, ratio, openness, state: this.state, at };
    return events;
  }

  private onLost(t: number): GestureEvent[] {
    this.lost++;
    this.candidate = 0;
    this.last = { t, ratio: null, openness: null, state: this.state, at: null };
    // Tutarken kısa kayıpları tolere et: yazarken tek kare kaybı çizgiyi koparmasın.
    if (this.state === 'pinching' && this.lost <= this.p.lostGraceFrames) return [];

    const events = this.state === 'pinching' ? [this.event('pinchEnd', this.lastAt, t)] : [];
    this.state = 'absent';
    this.filter.reset();
    this.last.state = 'absent';
    return events;
  }

  private event(type: GestureEvent['type'], at: Point, t: number, ratio?: number): GestureEvent {
    return ratio === undefined ? { type, hand: this.hand, at, t } : { type, hand: this.hand, at, t, ratio };
  }
}
