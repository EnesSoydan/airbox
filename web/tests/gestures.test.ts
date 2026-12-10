import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { HandGestures, gripIntervals } from '../src/gestures/hands';
import type { PinchParams } from '../src/config';
import type { GestureEvent, HandRecording } from '../src/types';
import { loadRecording } from './fixture';

const rec = loadRecording();

function run(r: HandRecording, pinch: PinchParams = { ...config.pinch }): GestureEvent[] {
  const g = new HandGestures(pinch, { ...config.oneEuro });
  return r.frames.flatMap((f) => g.update(f));
}

/** Bir elin belirli zaman aralığındaki karelerini kayıttan siler (MediaPipe kaybı benzetimi). */
function dropHand(r: HandRecording, hand: 'left' | 'right', from: number, to: number): HandRecording {
  return {
    ...r,
    frames: r.frames.map((f) =>
      f.t >= from && f.t <= to ? { ...f, hands: f.hands.filter((h) => h.hand !== hand) } : f,
    ),
  };
}

const TOL = 0.15;
const expectGrips = (got: [number, number][], want: [number, number][]) => {
  expect(got.length, JSON.stringify(got)).toBe(want.length);
  got.forEach(([s, e], i) => {
    expect(Math.abs(s - want[i][0]), `başlangıç ${s} ≈ ${want[i][0]}`).toBeLessThanOrEqual(TOL);
    expect(Math.abs(e - want[i][1]), `bitiş ${e} ≈ ${want[i][1]}`).toBeLessThanOrEqual(TOL);
  });
};

describe('PinchMachine, Faz 2 bitti koşulu', () => {
  const events = run(rec);

  it('sol el: 1,12-3,66 ve 6,00-6,40, başka tutma yok', () => {
    expectGrips(gripIntervals(events, 'left'), [[1.12, 3.66], [6.0, 6.4]]);
  });

  it('sağ el: 1,06-3,60 ve 5,92-6,40, başka tutma yok', () => {
    expectGrips(gripIntervals(events, 'right'), [[1.06, 3.6], [5.92, 6.4]]);
  });

  it('olaylar sıralı: her tutma start, move…, end', () => {
    for (const hand of ['left', 'right'] as const) {
      let inside = false;
      for (const e of events.filter((x) => x.hand === hand)) {
        if (e.type === 'pinchStart') {
          expect(inside).toBe(false);
          inside = true;
        } else {
          expect(inside, `${hand} ${e.type} t=${e.t}`).toBe(true);
          if (e.type === 'pinchEnd') inside = false;
        }
      }
      expect(inside).toBe(false);
    }
  });
});

describe('PinchMachine, yanlış pinch tuzakları', () => {
  it('parmak açıklığı şartı olmasa gevşek el ve inen el tutma sayılırdı', () => {
    const loose = run(rec, { ...config.pinch, minOpenness: 0 });
    // Kural kapalıyken sol elde fazladan tutmalar çıkar (0,0-0,5 sn gevşek el, 7,4 sn inen el).
    expect(gripIntervals(loose, 'left').length).toBeGreaterThan(2);
  });

  it('tek kare şartı olsa fazladan tutma çıkar mı: iki kare şartı en az onun kadar sıkı', () => {
    const one = run(rec, { ...config.pinch, startFrames: 1 });
    const two = run(rec);
    expect(gripIntervals(two, 'left').length).toBeLessThanOrEqual(gripIntervals(one, 'left').length);
  });
});

describe('PinchMachine, el kaybı', () => {
  it('tutarken tek kare kaybı tutmayı koparmaz', () => {
    const t = rec.frames.find((f) => f.t > 2.0)!.t;
    const events = run(dropHand(rec, 'left', t, t));
    expectGrips(gripIntervals(events, 'left'), [[1.12, 3.66], [6.0, 6.4]]);
  });

  it('grace süresinden uzun kayıpta tutma biter ve el dönünce yeniden başlar', () => {
    // 2,0-2,3 sn arası sol el yok: ~5 kare, grace 2 kare.
    const events = run(dropHand(rec, 'left', 2.0, 2.3));
    const grips = gripIntervals(events, 'left');
    expect(grips.length).toBe(3);
    expect(grips[0][1]).toBeGreaterThan(2.0);
    expect(grips[0][1]).toBeLessThan(2.3);
    expect(grips[1][0]).toBeGreaterThan(2.3);
  });
});

describe('PinchMachine, tutma noktası', () => {
  // config.oneEuro ile ölçülen en büyük gecikme ~16 px; 25 px ayarın bozulduğunu yakalar.
  it('at, iki parmak ucunun ortasına yakın (1€ fazla geride bırakmıyor)', () => {
    const events = run(rec).filter((e) => e.hand === 'right' && e.type === 'pinchMove');
    for (const e of events) {
      const f = rec.frames.find((x) => x.t === e.t)!;
      const p = f.hands.find((h) => h.hand === 'right')!.points;
      const mx = (p[4].x + p[8].x) / 2;
      const my = (p[4].y + p[8].y) / 2;
      expect(Math.hypot(e.at.x - mx, e.at.y - my), `t=${e.t}`).toBeLessThan(25);
    }
  });
});
