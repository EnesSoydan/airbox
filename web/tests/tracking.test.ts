import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toHandFrames } from '../src/tracking/convert';
import type { HandRecording } from '../src/types';

const rec: HandRecording = JSON.parse(
  readFileSync(resolve(__dirname, 'fixtures', 'hands-WIN_20261210_01_12_34_Pro.json'), 'utf-8'),
);

describe('toHandFrames', () => {
  const raw = {
    landmarks: [Array.from({ length: 21 }, () => ({ x: 0.25, y: 0.5 }))],
    handedness: [[{ categoryName: 'Right', score: 0.98765 }]],
  };
  const [h] = toHandFrames(raw, 1280, 720, 1.5);

  it('normalize koordinatı aynalanmış piksele çevirir', () => {
    expect(h.points[0]).toEqual({ x: 960, y: 360 }); // (1 - 0.25) * 1280
  });

  it('MediaPipe etiketini çevirmeden kullanır', () => {
    expect(h.hand).toBe('right');
    expect(h.score).toBe(0.988);
    expect(h.t).toBe(1.5);
  });
});

describe('Faz 1 kaydı: WIN_20261210_01_12_34_Pro', () => {
  const window = rec.frames.filter((f) => f.t >= 0.9 && f.t <= 7.4);

  it('kayıt dolu ve 1280×720', () => {
    expect(rec.width).toBe(1280);
    expect(rec.height).toBe(720);
    expect(window.length).toBeGreaterThan(90); // ~15 FPS × 6,5 sn
  });

  it('0,9-7,4 sn arasında her karede iki farklı el var', () => {
    const bad = window.filter((f) => f.hands.length !== 2 || f.hands[0].hand === f.hands[1].hand);
    expect(bad.map((f) => f.t)).toEqual([]);
  });

  it('sağ el ekranın sağında (aynalama ve etiket tutarlı)', () => {
    for (const f of window) {
      const left = f.hands.find((h) => h.hand === 'left')!;
      const right = f.hands.find((h) => h.hand === 'right')!;
      expect(right.points[0].x, `t=${f.t}`).toBeGreaterThan(left.points[0].x);
    }
  });

  it('her elde 21 nokta var ve görüntünün içinde', () => {
    for (const f of rec.frames)
      for (const h of f.hands) {
        expect(h.points).toHaveLength(21);
        for (const p of h.points) {
          expect(p.y).toBeGreaterThanOrEqual(-50);
          expect(p.y).toBeLessThanOrEqual(rec.height + 50);
        }
      }
  });
});
