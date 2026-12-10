import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { OneEuroFilter } from '../src/signals/oneEuro';
import { fingerOpenness, pinchRatio } from '../src/signals/pinch';
import { handAt, loadRecording } from './fixture';

const rec = loadRecording();

describe('pinchRatio', () => {
  it('kameraya yaklaşınca değişmez (ölçekten bağımsız)', () => {
    const p = handAt(rec, 'left', 2.5).points;
    const big = p.map((q) => ({ x: q.x * 2 + 100, y: q.y * 2 - 50 }));
    expect(pinchRatio(big)).toBeCloseTo(pinchRatio(p), 10);
  });

  it('kayıtta tutarken küçük, el açıkken büyük', () => {
    // 1,3-3,4 sn: iki elde pinch. 4,0-5,5 sn: "L" kadrajı, parmaklar ayrık.
    for (const t of [1.5, 2.0, 2.5, 3.0]) {
      expect(pinchRatio(handAt(rec, 'left', t).points), `sol t=${t}`).toBeLessThan(config.pinch.startBelow);
      expect(pinchRatio(handAt(rec, 'right', t).points), `sağ t=${t}`).toBeLessThan(config.pinch.startBelow);
    }
    for (const t of [4.0, 4.5, 5.0]) {
      expect(pinchRatio(handAt(rec, 'left', t).points)).toBeGreaterThan(1);
      expect(pinchRatio(handAt(rec, 'right', t).points)).toBeGreaterThan(1);
    }
  });
});

describe('fingerOpenness', () => {
  it('gerçek pinch sırasında açık, gevşek elde ve L kadrajında kapalı', () => {
    expect(fingerOpenness(handAt(rec, 'left', 2.5).points)).toBeGreaterThan(config.pinch.minOpenness);
    // 0,0-0,5 sn: sol el göğüs önünde gevşek; oran pinch gibi ama parmaklar kıvrık.
    for (const t of [0.0, 0.2, 0.47]) {
      const p = handAt(rec, 'left', t).points;
      expect(pinchRatio(p), `t=${t}`).toBeLessThan(config.pinch.startBelow);
      expect(fingerOpenness(p), `t=${t}`).toBeLessThan(config.pinch.minOpenness);
    }
    expect(fingerOpenness(handAt(rec, 'right', 4.5).points)).toBeLessThan(1);
  });
});

describe('OneEuroFilter', () => {
  const params = { ...config.oneEuro };

  it('sabit girişte sabit kalır', () => {
    const f = new OneEuroFilter(params);
    for (let i = 0; i < 30; i++) expect(f.filter(100, i / 15)).toBe(100);
  });

  it('titremeyi azaltır', () => {
    const f = new OneEuroFilter(params);
    const noise = (i: number) => (i % 2 ? 3 : -3); // ±3 px titreme
    const out: number[] = [];
    for (let i = 0; i < 60; i++) out.push(f.filter(200 + noise(i), i / 15));
    const tail = out.slice(30);
    const spread = Math.max(...tail) - Math.min(...tail);
    expect(spread).toBeLessThan(6 * 0.5);
  });

  it('beta büyüdükçe hızlı harekette gecikme azalır', () => {
    const lagAfterRamp = (beta: number) => {
      const f = new OneEuroFilter({ ...params, beta });
      let y = 0;
      for (let i = 0; i <= 15; i++) y = f.filter(i * 40, i / 15); // 1 sn'de 600 px
      return 600 - y;
    };
    expect(lagAfterRamp(0.05)).toBeLessThan(lagAfterRamp(0));
  });
});
