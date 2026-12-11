import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { Recognition, type RecognizeAction } from '../src/recognize/session';
import { Scene } from '../src/scene/scene';
import type { GestureEvent, Handedness, HandRecording, Point } from '../src/types';
import { loadRecording } from './fixture';
import { replay } from './replay';

/** Sahte servis: cevap latency saniye sonra gelir, aday "<çizgi sayısı>çizgi". */
function run(rec: HandRecording, latency: number) {
  const r = new Recognition({ ...config.recognize });
  const queue: { due: number; boxId: number; seq: number; n: number }[] = [];
  const log: (RecognizeAction & { t: number })[] = [];
  const writing: number[] = [];
  const results: { t: number; seq: number }[] = [];
  let scene!: Scene;
  replay(rec, ({ t, scene: s, hands }) => {
    scene = s;
    for (const q of queue.filter((q) => q.due <= t)) {
      r.onResult(q.boxId, q.seq, [`${q.n}çizgi`]);
      results.push({ t, seq: q.seq });
    }
    queue.splice(0, queue.length, ...queue.filter((q) => q.due > t));
    if (s.boxes.some((b) => b.ink.live)) writing.push(t);
    for (const a of r.update(t, s, hands)) {
      log.push({ ...a, t });
      if (a.type === 'request') queue.push({ due: t + latency, boxId: a.boxId, seq: a.seq, n: a.strokes.length });
      if (a.type === 'cancel') queue.splice(0, queue.length, ...queue.filter((q) => q.seq !== a.seq));
    }
  });
  return { log, writing, scene, recog: r, results };
}

describe('Tanıma, "merhaba" kaydı (hands-camera-2026-12-11T21-32-44-853Z)', () => {
  const rec = loadRecording('hands-camera-2026-12-11T21-32-44-853Z.json');
  const fast = run(rec, 0.05);
  const requests = fast.log.filter((a) => a.type === 'request');

  it('kalem basılıyken istek gitmez', () => {
    for (const q of requests) expect(fast.writing.includes(q.t), `${q.t}`).toBe(false);
  });

  it('kısa aralarda (≤0,4 sn) istek gitmez: harf arası değil, duraklama başına bir istek', () => {
    // Uzun aralar: 7,2→8,2  9,9→10,3  12,6→13,1  18,8→(geri al 21,5)  21,5→22,8  24,4→26. Kısa aralar 0,16-0,34 sn.
    expect(requests.length).toBeGreaterThanOrEqual(5);
    expect(requests.length).toBeLessThanOrEqual(7);
    expect(requests.some((q) => q.t > 11.44 && q.t < 11.78)).toBe(false); // e→r arası 0,34 sn
  });

  it('el kutudan çıkınca (27,8 sn\'de kayboldu) 0,6 sn sonra tek kez kesinleşir', () => {
    const commits = fast.log.filter((a) => a.type === 'commit');
    expect(commits).toHaveLength(1);
    expect(commits[0].t).toBeGreaterThan(28.3);
    expect(commits[0].t).toBeLessThan(28.6);
    const box = fast.scene.boxes[0];
    expect(box.text).toBe('7çizgi'); // 7 harfin önizlemesi: geri alınan "a" yok
    expect(box.ink.strokes).toHaveLength(0);
  });

  it('yazarken el kutunun içinde kaldığı için (↶ düğmesi dahil) erken kesinleşmez', () => {
    expect(fast.log.some((a) => a.type === 'commit' && a.t < 27.7)).toBe(false);
  });

  it('servis yavaşsa yeni çizgi başlayınca uçuştaki istek iptal edilir, cevabı yok sayılır', () => {
    const slow = run(rec, 0.5);
    const cancels = slow.log.filter((a) => a.type === 'cancel');
    expect(cancels.length).toBeGreaterThan(0);
    // İptal edilen hiçbir istek cevap üretmez.
    for (const c of cancels) expect(slow.results.some((x) => x.seq === (c as { seq: number }).seq)).toBe(false);
    expect(slow.scene.boxes[0].text).toBe('7çizgi');
  });
});

describe('Tanıma, kurulmuş durumlar', () => {
  const p = { ...config.recognize };
  const ev = (type: GestureEvent['type'], hand: Handedness, x: number, y: number, t: number, ratio = 0.15): GestureEvent => ({
    type,
    hand,
    at: { x, y },
    t,
    ratio,
  });
  /** 200,200 400×200 kutu, içinde sol elle bir çizgi (t 1,0-1,2). */
  const setup = () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.apply([ev('pinchStart', 'left', 400, 300, 0), ev('pinchStart', 'right', 450, 300, 0.05)]);
    s.apply([ev('pinchMove', 'left', 200, 200, 0.2), ev('pinchMove', 'right', 600, 400, 0.2)]);
    s.apply([ev('pinchEnd', 'left', 200, 200, 0.3), ev('pinchEnd', 'right', 600, 400, 0.3)]);
    const r = new Recognition(p);
    const inside: Record<Handedness, Point | null> = { left: { x: 350, y: 330 }, right: null };
    s.apply([ev('pinchStart', 'left', 300, 330, 1)]);
    r.update(1, s, inside);
    s.apply([ev('pinchMove', 'left', 350, 330, 1.1)]);
    s.apply([ev('pinchEnd', 'left', 350, 330, 1.2, 0.4)]);
    r.update(1.2, s, inside); // sayfada her karede çağrılır; değişiklik bu anda görülür
    return { s, r, inside };
  };
  const away: Record<Handedness, Point | null> = { left: { x: 900, y: 330 }, right: null };

  it('el 0,6 sn dolmadan geri gelirse kesinleşmez', () => {
    const { s, r, inside } = setup();
    const req = r.update(1.7, s, inside).find((a) => a.type === 'request')!;
    r.onResult(1, req.seq, ['ev']);
    expect(r.preview(1)).toBe('ev');
    r.update(2.0, s, away);
    r.update(2.5, s, away);
    r.update(2.55, s, inside);
    expect(r.update(3.5, s, away)).toEqual([]);
    expect(s.boxes[0].text).toBe('');
  });

  it('önizleme yokken el çıkarsa istek beklemeden gider, cevap gelince kesinleşir', () => {
    const { s, r } = setup();
    expect(r.update(1.25, s, away)).toEqual([]); // 0,4 sn dolmadı, 0,6 sn de dolmadı
    const req = r.update(1.9, s, away).find((a) => a.type === 'request');
    expect(req).toBeDefined();
    expect(s.boxes[0].text).toBe('');
    r.onResult(1, req!.seq, ['ev', 'eş']);
    const commit = r.update(1.95, s, away).find((a) => a.type === 'commit');
    expect(commit).toMatchObject({ text: 'ev', candidates: ['ev', 'eş'] });
    expect(s.boxes[0].text).toBe('ev');
    expect(s.boxes[0].candidates).toEqual(['ev', 'eş']);
    expect(s.boxes[0].ink.strokes).toHaveLength(0);
  });

  it('el görünmez olursa da kesinleşir', () => {
    const { s, r } = setup();
    const gone = { left: null, right: null };
    const req = r.update(1.7, s, gone).find((a) => a.type === 'request')!;
    r.onResult(1, req.seq, ['ev']);
    expect(r.update(2.4, s, gone).map((a) => a.type)).toEqual(['commit']);
  });

  it('ikinci kesinleştirme yazının sonuna boşlukla eklenir', () => {
    const { s, r } = setup();
    const q1 = r.update(1.7, s, away).find((a) => a.type === 'request')!;
    r.onResult(1, q1.seq, ['iyi']);
    r.update(2.4, s, away);
    s.apply([ev('pinchStart', 'left', 300, 330, 3), ev('pinchMove', 'left', 350, 330, 3.1)]);
    r.update(3.1, s, away);
    s.apply([ev('pinchEnd', 'left', 350, 330, 3.2, 0.4)]);
    r.update(3.2, s, away);
    const q2 = r.update(3.7, s, away).find((a) => a.type === 'request')!;
    r.onResult(1, q2.seq, ['günler']);
    r.update(3.85, s, away); // el 3,2'den beri dışarıda
    expect(s.boxes[0].text).toBe('iyi günler');
  });

  it('servis aday döndürmezse mürekkep silinmez', () => {
    const { s, r } = setup();
    const req = r.update(1.7, s, away).find((a) => a.type === 'request')!;
    r.onResult(1, req.seq, []);
    expect(r.update(2.4, s, away)).toEqual([]);
    expect(s.boxes[0].ink.strokes).toHaveLength(1);
  });

  it('geri alma sürümü değiştirir: uçuştaki istek iptal, eski cevap yok sayılır, yeni istek gider', () => {
    const { s, r, inside } = setup();
    const req = r.update(1.7, s, inside).find((a) => a.type === 'request')!;
    s.boxes[0].ink.strokes.pop(); // ↶
    s.apply([ev('pinchStart', 'left', 300, 330, 1.8), ev('pinchMove', 'left', 320, 330, 1.85)]);
    s.apply([ev('pinchEnd', 'left', 320, 330, 1.9, 0.4)]);
    expect(r.update(1.9, s, inside).map((a) => a.type)).toEqual(['cancel']);
    r.onResult(1, req.seq, ['eski']);
    expect(r.preview(1)).toBeNull();
    expect(r.update(2.35, s, inside).map((a) => a.type)).toEqual(['request']);
  });
});
