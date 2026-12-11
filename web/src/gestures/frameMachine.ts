// L kadrajı: iki el L pozunda durunca, iki köşenin gerdiği dikdörtgen. Saf TypeScript.
//
// Her el için:  L değil --(startFrames kare L)--> L --(endFrames kare L değil / el yok)--> L değil
// İkisi birlikte:
//   idle --(iki el L)--> arming --(stableSec boyunca köşeler stablePx içinde)--> framing
//   arming: bir köşe stablePx'ten fazla kayarsa süre o andan yeniden başlar.
//   framing: her karede frameMove; bir el L'den çıkınca frameEnd ve idle.

import type { FrameParams, OneEuroParams } from '../config';
import { lCorner, isLPose, poseSignals, type PoseSignals } from '../signals/pose';
import { PointFilter } from '../signals/oneEuro';
import { dist } from '../signals/pinch';
import type { FrameEvent, FrameRecord, Handedness, Point, Rect } from '../types';

type HandL = { inL: boolean; run: number; corner: Point | null; signals: PoseSignals | null };

export type FrameState = 'idle' | 'arming' | 'framing';

const rectOf = (a: Point, b: Point): Rect => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
});

export class FrameMachine {
  state: FrameState = 'idle';
  readonly hands: Record<Handedness, HandL> = {
    left: { inL: false, run: 0, corner: null, signals: null },
    right: { inL: false, run: 0, corner: null, signals: null },
  };
  /** Kadraj sürerken son dikdörtgen (yumuşatılmış). */
  rect: Rect | null = null;

  /** arming: sabitlik süresinin başladığı an (saniye). */
  armSince = 0;
  private anchor: Record<Handedness, Point> | null = null;
  private filters: Record<Handedness, PointFilter>;

  constructor(private p: FrameParams, euro: OneEuroParams) {
    this.filters = { left: new PointFilter(euro), right: new PointFilter(euro) };
  }

  update(frame: FrameRecord): FrameEvent[] {
    for (const h of ['left', 'right'] as const) this.updateHand(h, frame);
    const L = this.hands.left, R = this.hands.right;
    const both = L.inL && R.inL;
    const t = frame.t;

    if (this.state === 'framing') {
      if (!both) {
        this.state = 'idle';
        const rect = this.rect!;
        this.rect = null;
        return [{ type: 'frameEnd', rect, t }];
      }
      this.rect = this.smoothRect(t);
      return [{ type: 'frameMove', rect: this.rect, t }];
    }

    if (!both) {
      this.state = 'idle';
      this.anchor = null;
      return [];
    }

    const now = { left: L.corner!, right: R.corner! };
    if (this.state === 'idle' || !this.anchor) {
      this.state = 'arming';
      this.armSince = t;
      this.anchor = now;
      return [];
    }
    // arming
    if (dist(now.left, this.anchor.left) > this.p.stablePx || dist(now.right, this.anchor.right) > this.p.stablePx) {
      this.armSince = t;
      this.anchor = now;
      return [];
    }
    if (t - this.armSince < this.p.stableSec) return [];

    this.state = 'framing';
    this.filters.left.reset();
    this.filters.right.reset();
    this.rect = this.smoothRect(t);
    return [{ type: 'frameStart', rect: this.rect, t }];
  }

  private updateHand(h: Handedness, frame: FrameRecord) {
    const s = this.hands[h];
    const hf = frame.hands.find((x) => x.hand === h);
    s.signals = hf ? poseSignals(hf.points) : null;
    const isL = s.signals ? isLPose(s.signals, this.p) : false;
    if (hf && isL) s.corner = lCorner(hf.points);
    // run: şimdiki durumun tersini gösteren art arda kare sayısı.
    if (isL === s.inL) s.run = 0;
    else if (++s.run >= (s.inL ? this.p.endFrames : this.p.startFrames)) {
      s.inL = isL;
      s.run = 0;
    }
  }

  private smoothRect(t: number): Rect {
    const a = this.filters.left.filter(this.hands.left.corner!, t);
    const b = this.filters.right.filter(this.hands.right.corner!, t);
    return rectOf(a, b);
  }
}
