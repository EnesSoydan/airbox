import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { FrameMachine } from '../src/gestures/frameMachine';
import { isLPose, lCorner, poseSignals } from '../src/signals/pose';
import type { FrameEvent, HandRecording } from '../src/types';
import { handAt, loadRecording } from './fixture';
import { replay } from './replay';

const video = loadRecording();
const camera = loadRecording('hands-camera-2026-12-10T19-03-52-583Z.json');
const isL = (rec: HandRecording, hand: 'left' | 'right', t: number) =>
  isLPose(poseSignals(handAt(rec, hand, t).points), { ...config.frame });

describe('L pozu sinyalleri', () => {
  it('videoda 4,0-5,5 sn arası iki el de L', () => {
    for (const t of [4.0, 4.5, 5.0, 5.5]) {
      expect(isL(video, 'left', t), `sol ${t}`).toBe(true);
      expect(isL(video, 'right', t), `sağ ${t}`).toBe(true);
    }
  });

  it('gevşek el (0,2 sn), pinch (2,5 sn) ve açık el (6,8 sn) L değil', () => {
    for (const t of [0.2, 2.5, 6.8]) {
      for (const h of ['left', 'right'] as const) {
        if (video.frames.find((f) => Math.abs(f.t - t) < 0.02)?.hands.some((x) => x.hand === h)) {
          expect(isL(video, h, t), `${h} ${t}`).toBe(false);
        }
      }
    }
  });

  it('kamera kaydının hiçbir karesinde (kutu açma, çekme, zoom, taşıma) L görülmez', () => {
    for (const f of camera.frames) {
      for (const h of f.hands) expect(isLPose(poseSignals(h.points), { ...config.frame }), `${h.hand} ${f.t}`).toBe(false);
    }
  });

  it('L köşesi: sol el solda aşağıda, sağ el sağda yukarıda', () => {
    const l = lCorner(handAt(video, 'left', 4.5).points);
    const r = lCorner(handAt(video, 'right', 4.5).points);
    expect(l.x).toBeLessThan(r.x - 300);
    expect(l.y).toBeGreaterThan(r.y);
  });
});

describe('Kadraj makinesi, örnek video', () => {
  const run = (rec: HandRecording) => {
    const m = new FrameMachine({ ...config.frame }, { ...config.oneEuro });
    const evs: FrameEvent[] = [];
    for (const f of rec.frames) evs.push(...m.update(f));
    return evs;
  };
  const evs = run(video);

  it('tek kadraj: bir frameStart, bir frameEnd, arası frameMove', () => {
    const types = evs.map((e) => e.type);
    expect(types[0]).toBe('frameStart');
    expect(types.at(-1)).toBe('frameEnd');
    expect(types.slice(1, -1).every((t) => t === 'frameMove')).toBe(true);
  });

  it('başlangıç iki el L olduktan en az 0,5 sn sonra', () => {
    // İki el 3,80'den beri L (sağ el 2 kare onayıyla ~3,87).
    expect(evs[0].t).toBeGreaterThanOrEqual(3.8 + config.frame.stableSec);
    expect(evs[0].t).toBeLessThan(4.5);
  });

  it('kamera kaydında hiç kadraj olayı yok', () => {
    expect(run(camera)).toHaveLength(0);
  });
});

describe('Kadraj makinesi, kurulmuş durumlar', () => {
  // Videodaki L karelerinden birini alıp kaydırarak sabitlik şartını dener.
  const L = handAt(video, 'left', 4.5);
  const R = handAt(video, 'right', 4.5);
  const shift = (h: typeof L, dx: number) => ({ ...h, points: h.points.map((p) => ({ x: p.x + dx, y: p.y })) });
  const step = 1 / 15;

  it('köşe 40 px\'ten çok oynarsa bekleme süresi yeniden başlar', () => {
    const m = new FrameMachine({ ...config.frame }, { ...config.oneEuro });
    const out: FrameEvent[] = [];
    for (let i = 0; i < 30; i++) {
      const t = i * step;
      const left = i >= 6 ? shift(L, 60) : L; // 0,4 sn'de sol el 60 px kayar
      out.push(...m.update({ t, hands: [left, R] }));
    }
    // Kayma olmasaydı ~0,57 sn'de başlardı; kaymayla süre 0,4'ten yeniden sayılır.
    expect(out[0].type).toBe('frameStart');
    expect(out[0].t).toBeGreaterThanOrEqual(6 * step + config.frame.stableSec - 1e-9);
  });

  it('bir el 1 kare L dışı görünse kadraj bitmez, 2 karede biter', () => {
    const m = new FrameMachine({ ...config.frame }, { ...config.oneEuro });
    let t = 0;
    for (; t < 1; t += step) m.update({ t, hands: [L, R] });
    expect(m.state).toBe('framing');
    expect(m.update({ t: (t += step), hands: [R] })).toEqual([expect.objectContaining({ type: 'frameMove' })]);
    m.update({ t: (t += step), hands: [L, R] });
    expect(m.state).toBe('framing');
    m.update({ t: (t += step), hands: [R] });
    expect(m.update({ t: (t += step), hands: [R] })[0].type).toBe('frameEnd');
  });
});

describe('L kadrajı, kamera kaydı (hands-camera-2026-12-11T21-18-49-776Z)', () => {
  // Kayıt boş sahneden alındı. Sırayla: L ile kutu aç ve elleri aç (2,3-8,0 sn), zoom (9,1-10,6), taşı (12,8-18,2).
  const rec = loadRecording('hands-camera-2026-12-11T21-18-49-776Z.json');
  type Snap = { t: number; n: number; rect: { x: number; y: number; w: number; h: number } | null; framed: boolean; kinds: string[] };
  const snaps: Snap[] = [];
  const evs: FrameEvent[] = [];
  const scene = replay(rec, ({ t, frameEvents, scene }) => {
    evs.push(...frameEvents);
    snaps.push({
      t,
      n: scene.boxes.length,
      rect: scene.boxes[0] ? { ...scene.boxes[0].rect } : null,
      framed: scene.framedBoxId !== null,
      kinds: Object.values(scene.grabs).map((g) => g!.kind),
    });
  });
  const at = (t: number) => snaps.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));

  it('kutu yokken L kadrajı ~2,9 sn\'de yeni kutu açar', () => {
    expect(at(2.7).n).toBe(0);
    const start = evs.find((e) => e.type === 'frameStart')!;
    expect(start.t).toBeGreaterThan(2.7);
    expect(start.t).toBeLessThan(3.1);
    expect(at(3.0).n).toBe(1);
  });

  it('tek kadraj; eller açıldıkça kutu büyür, bitince son halinde kalır', () => {
    expect(evs.filter((e) => e.type === 'frameStart')).toHaveLength(1);
    const end = evs.find((e) => e.type === 'frameEnd')!;
    expect(end.t).toBeGreaterThan(7.8);
    expect(end.t).toBeLessThan(8.2);
    expect(at(7.5).rect!.w).toBeGreaterThan(at(3.0).rect!.w * 3);
    expect(at(8.8).rect).toEqual(at(8.2).rect);
  });

  it('kadrajdan sonraki zoom ve taşımada L yanlışlıkla başlamaz', () => {
    expect(snaps.filter((s) => s.t > 8.2).some((s) => s.framed)).toBe(false);
    expect(at(9.5).kinds).toEqual(['zoom', 'zoom']);
    expect(at(15).kinds).toEqual(['move']);
    expect(scene.boxes).toHaveLength(1);
  });
});
