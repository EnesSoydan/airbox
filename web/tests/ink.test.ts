import { describe, expect, it } from 'vitest';
import { config, type InkParams } from '../src/config';
import { buttonRects } from '../src/scene/geometry';
import { Pen, resample, toScreen } from '../src/scene/ink';
import { Scene } from '../src/scene/scene';
import type { GestureEvent, Handedness } from '../src/types';
import { loadRecording } from './fixture';
import { replay } from './replay';

const ev = (type: GestureEvent['type'], hand: Handedness, x: number, y: number, t: number, ratio = 0.15): GestureEvent => ({
  type,
  hand,
  at: { x, y },
  t,
  ratio,
});

/** 200,200 400×200 kutu. */
const withBox = (ink: Partial<InkParams> = {}) => {
  const s = new Scene({ ...config.scene }, { ...config.ink, ...ink });
  s.apply([ev('pinchStart', 'left', 400, 300, 0), ev('pinchStart', 'right', 450, 300, 0.05)]);
  s.apply([ev('pinchMove', 'left', 200, 200, 0.2), ev('pinchMove', 'right', 600, 400, 0.2)]);
  s.apply([ev('pinchEnd', 'left', 200, 200, 0.3), ev('pinchEnd', 'right', 600, 400, 0.3)]);
  return s;
};

/** Sol elle (x0,y)'den (x1,y)'ye 5 adımda yatay çizgi; t0'da başlar. */
const line = (s: Scene, x0: number, x1: number, y: number, t0: number) => {
  s.apply([ev('pinchStart', 'left', x0, y, t0)]);
  for (let i = 1; i <= 5; i++) s.apply([ev('pinchMove', 'left', x0 + ((x1 - x0) * i) / 5, y, t0 + i / 15)]);
  s.apply([ev('pinchEnd', 'left', x1, y, t0 + 6 / 15, 0.4)]);
};

const screenPts = (s: Scene, strokeIdx = 0) => {
  const ink = s.boxes[0].ink;
  return ink.strokes[strokeIdx].points.map((p) => toScreen(ink, p));
};

describe('Yeniden örnekleme', () => {
  it('15 FPS\'teki seyrek noktalar yol boyunca eşit aralıklı noktalara bölünür, uçlar korunur', () => {
    const pts = [
      { x: 0, y: 0, t: 0 },
      { x: 30, y: 0, t: 66 },
      { x: 30, y: 9, t: 133 },
    ];
    const r = resample(pts, 4);
    expect(r[0]).toEqual(pts[0]);
    expect(r.at(-1)).toEqual(pts[2]);
    // Yol 39 px: 4 px'lik 9 adım + kalan 3 px'lik son adım. Köşede (30,0) yolu dönen nokta (28,0)→(30,2).
    expect(r).toHaveLength(11);
    expect(r[7]).toEqual({ x: 28, y: 0, t: expect.closeTo(61.6, 1) });
    expect(r[8].x).toBe(30);
    expect(r[8].y).toBeCloseTo(2, 9);
  });

  it('zaman da ara değerle dağıtılır', () => {
    const r = resample([{ x: 0, y: 0, t: 0 }, { x: 40, y: 0, t: 100 }], 10);
    expect(r.map((p) => p.t)).toEqual([0, 25, 50, 75, 100]);
  });

  it('tek nokta (i\'nin noktası) olduğu gibi kalır', () => {
    expect(resample([{ x: 5, y: 5, t: 0 }], 4)).toEqual([{ x: 5, y: 5, t: 0 }]);
  });
});

describe('Kalem ve kuyruk kırpma', () => {
  const xs = (st: { points: { x: number }[] } | null) => st?.points.map((p) => p.x);

  it('oran penDownBelow\'u aşınca gelen noktalar kalem kalkarsa atılır', () => {
    const pen = new Pen(0.18, 0.25);
    pen.add({ x: 0, y: 0 }, 0, 0.1);
    pen.add({ x: 10, y: 0 }, 66, 0.15);
    pen.add({ x: 20, y: 5 }, 133, 0.22); // parmaklar açılıyor
    expect(xs(pen.add({ x: 25, y: 15 }, 200, 0.27))).toEqual([0, 10]); // 0,25'i aştı: kalem kalktı
    expect(pen.finish()).toBeNull();
  });

  it('oran geri inerse bekleyen noktalar çizgiye eklenir', () => {
    const pen = new Pen(0.18, 0.25);
    pen.add({ x: 0, y: 0 }, 0, 0.1);
    pen.add({ x: 10, y: 0 }, 66, 0.22);
    pen.add({ x: 20, y: 0 }, 133, 0.15);
    expect(xs(pen.finish())).toEqual([0, 10, 20]);
  });

  it('tutma başındaki kapanma kareleri (0,18-0,25) oran inince çizginin başı olur', () => {
    const pen = new Pen(0.18, 0.25);
    pen.add({ x: 0, y: 0 }, 0, 0.24);
    pen.add({ x: 10, y: 0 }, 66, 0.2);
    pen.add({ x: 20, y: 0 }, 133, 0.12);
    expect(xs(pen.finish())).toEqual([0, 10, 20]);
  });

  it('aynı tutmada yarım açılan el yazmaz, kesin sıkınca yeni çizgi başlar (harfler bağlanmaz)', () => {
    const pen = new Pen(0.18, 0.25);
    pen.add({ x: 0, y: 0 }, 0, 0.1);
    pen.add({ x: 10, y: 0 }, 66, 0.12);
    const first = pen.add({ x: 20, y: 0 }, 133, 0.27); // kalkış
    expect(xs(first)).toEqual([0, 10]);
    pen.add({ x: 40, y: 0 }, 200, 0.22); // yarım açık, sonraki harfe gidiyor
    pen.add({ x: 60, y: 0 }, 266, 0.2);
    expect(pen.current).toBeNull();
    pen.add({ x: 70, y: 0 }, 333, 0.15); // yeniden iniş
    pen.add({ x: 80, y: 0 }, 400, 0.1);
    expect(xs(pen.finish())).toEqual([70, 80]);
  });

  it('hiç kesin sıkılmayan kısa dokunuş çizgi bırakmaz', () => {
    const pen = new Pen(0.18, 0.25);
    for (const r of [0.21, 0.2, 0.21]) pen.add({ x: 0, y: 0 }, 0, r);
    expect(pen.add({ x: 0, y: 0 }, 0, 0.29)).toBeNull();
    expect(pen.finish()).toBeNull();
  });
});

describe('Sahnede kalem', () => {
  it('tek tutmada yarım açıp sonraki harfe geçmek iki ayrı çizgi yapar', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 300, 330, 1), ev('pinchMove', 'left', 320, 330, 1.07)]);
    s.apply([ev('pinchMove', 'left', 330, 330, 1.13, 0.27), ev('pinchMove', 'left', 360, 330, 1.2, 0.22)]);
    expect(s.boxes[0].ink.strokes).toHaveLength(1);
    expect(s.boxes[0].ink.live).toBeNull();
    s.apply([ev('pinchMove', 'left', 370, 330, 1.27, 0.12), ev('pinchMove', 'left', 390, 330, 1.33)]);
    s.apply([ev('pinchEnd', 'left', 390, 330, 1.4, 0.4)]);
    const ink = s.boxes[0].ink;
    expect(ink.strokes.map((st) => st.points.map((p) => toScreen(ink, p).x))).toEqual([
      [300, 320],
      [370, 390],
    ]);
  });
});

describe('Sahnede yazma', () => {
  it('içten tutup çekmek kutuya bir çizgi ekler; bırakma noktası (açılmış parmak) eklenmez', () => {
    const s = withBox();
    line(s, 300, 400, 330, 1);
    expect(s.boxes[0].ink.strokes).toHaveLength(1);
    expect(s.boxes[0].ink.live).toBeNull();
    const pts = screenPts(s);
    expect(pts[0]).toEqual({ x: 300, y: 330 });
    expect(pts.at(-1)).toEqual({ x: 400, y: 330 });
    expect(pts).toHaveLength(6);
  });

  it('yazarken çizgi live\'da görünür', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 300, 330, 1), ev('pinchMove', 'left', 320, 330, 1.07)]);
    expect(s.boxes[0].ink.live?.points).toHaveLength(2);
  });

  it('taşıyınca yazı kutuyla gider', () => {
    const s = withBox();
    line(s, 300, 400, 330, 1);
    s.apply([ev('pinchStart', 'right', 300, 240, 3), ev('pinchMove', 'right', 350, 200, 3.1)]); // şerit
    expect(screenPts(s)[0]).toEqual({ x: 350, y: 290 });
  });

  it('kenar çekince yazı ekranda yerinde kalır', () => {
    const s = withBox();
    line(s, 300, 400, 330, 1);
    s.apply([ev('pinchStart', 'right', 195, 330, 3), ev('pinchMove', 'right', 95, 330, 3.1)]); // sol kenar
    expect(s.boxes[0].rect.x).toBe(100);
    expect(screenPts(s)[0]).toEqual({ x: 300, y: 330 });
  });

  it('zoom yazıyı kutuyla aynı merkezden ölçekler', () => {
    const s = withBox();
    line(s, 300, 400, 330, 1); // merkez 400,300
    s.apply([ev('pinchStart', 'left', 300, 350, 3), ev('pinchStart', 'right', 500, 350, 3.1)]);
    s.apply([ev('pinchMove', 'right', 700, 350, 3.2)]); // 2 kat
    expect(s.boxes[0].rect).toEqual({ x: 0, y: 100, w: 800, h: 400 });
    const p = screenPts(s);
    expect(p[0].x).toBeCloseTo(200, 9); // 400 + (300 − 400) × 2
    expect(p[0].y).toBeCloseTo(360, 9); // 300 + (330 − 300) × 2
    expect(s.boxes[0].ink.scale).toBe(2);
  });

  it('yazan elin yanına ikinci el gelip zoom başlarsa yarım çizgi silinir', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 300, 330, 1), ev('pinchMove', 'left', 320, 330, 1.07)]);
    s.apply([ev('pinchStart', 'right', 500, 330, 2)]);
    expect(s.grabs.left?.kind).toBe('zoom');
    expect(s.boxes[0].ink.live).toBeNull();
    s.apply([ev('pinchEnd', 'left', 320, 330, 2.5), ev('pinchEnd', 'right', 500, 330, 2.5)]);
    expect(s.boxes[0].ink.strokes).toHaveLength(0);
  });

  it('kısa tutma tek noktalı çizgi olur (i\'nin noktası)', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 300, 330, 1), ev('pinchEnd', 'left', 300, 330, 1.07, 0.4)]);
    expect(s.boxes[0].ink.strokes[0].points).toHaveLength(1);
  });
});

describe('Kazanç', () => {
  it('kazanç 2: el 100 px giderse çizgi 200 px; çapa çizginin başı', () => {
    const s = withBox({ gain: 2 });
    line(s, 300, 350, 330, 1);
    const p = screenPts(s);
    expect(p[0]).toEqual({ x: 300, y: 330 });
    expect(p.at(-1)).toEqual({ x: 400, y: 330 });
  });

  it('kalem kısa kalkarsa çapa korunur: ikinci harf ilkinin yanına, el kadar değil kazanç kadar uzağa düşer', () => {
    const s = withBox({ gain: 2 });
    line(s, 300, 310, 330, 1);
    line(s, 320, 330, 330, 1.6); // 0,2 sn sonra; çapa 300
    expect(screenPts(s, 1)[0].x).toBe(340);
  });

  it('kalem uzun kalkarsa yeni çizginin başı yeni çapa', () => {
    const s = withBox({ gain: 2 });
    line(s, 300, 310, 330, 1);
    line(s, 320, 330, 330, 1.4 + config.ink.gainResetSec + 0.1);
    expect(screenPts(s, 1)[0].x).toBe(320);
  });
});

describe('Geri al ve sil düğmeleri', () => {
  const { edgeGrabPx: e, moveStripPx: m } = config.scene;
  const b = buttonRects({ x: 200, y: 200, w: 400, h: 200 }, e, m, config.ink.buttonPx);
  const press = (s: Scene, r: { x: number; y: number; w: number; h: number }, t: number) =>
    s.apply([ev('pinchStart', 'right', r.x + r.w / 2, r.y + r.h / 2, t), ev('pinchEnd', 'right', r.x + r.w / 2, r.y + r.h / 2, t + 0.1, 0.4)]);

  it('düğmeler şeridin sağında, sağ kenar bandının dışında', () => {
    expect(b.clear!.x + b.clear!.w).toBe(600 - e / 2);
    expect(b.clear!.y + b.clear!.h).toBeLessThanOrEqual(200 + m);
    expect(b.undo!.x + b.undo!.w).toBe(b.clear!.x);
  });

  it('geri al son çizgiyi, sil hepsini kaldırır; kutu yerinde kalır', () => {
    const s = withBox();
    line(s, 300, 400, 330, 1);
    line(s, 300, 400, 360, 2);
    press(s, b.undo!, 3);
    expect(s.boxes[0].ink.strokes).toHaveLength(1);
    expect(screenPts(s)[0].y).toBe(330); // ilk çizgi kaldı
    line(s, 300, 400, 360, 4);
    press(s, b.clear!, 5);
    expect(s.boxes[0].ink.strokes).toHaveLength(0);
    expect(s.boxes[0].rect).toEqual({ x: 200, y: 200, w: 400, h: 200 });
  });

  it('dar kutuda düğme yok, şerit taşır', () => {
    expect(buttonRects({ x: 0, y: 0, w: 120, h: 100 }, e, m, config.ink.buttonPx)).toEqual({});
  });
});

describe('Kayıtlar: yazma kuralları eski davranışı bozmaz', () => {
  // 2026-12-10T19-03-52 kaydı bunun dışında: boş sahneden oynatınca 9,4 ve 28,5 sn'deki tek el tutmaları
  // kutunun içine düşüyor (ikincisi eski kuralla alınmış kısım), yani orada yazma doğru davranış.
  it('örnek videoda ve L kaydında çizgi kalmaz (içten tutmalar zoom\'a döndü)', () => {
    for (const name of [undefined, 'hands-camera-2026-12-11T21-18-49-776Z.json']) {
      const scene = replay(loadRecording(name));
      for (const box of scene.boxes) expect(box.ink.strokes, name).toHaveLength(0);
    }
  });
});

describe('Kamera kaydı: "merhaba" (hands-camera-2026-12-11T21-32-44-853Z)', () => {
  // Kutu L ile açıldı. 6,96'da kazara kısa bir dokunuş (oran 0,20-0,29, kesin sıkılmadı: çizgi bırakmaz),
  // 8,2-18,8 m e r h a b a, 21,5'te ↶ ile son "a" geri alındı, 22,8'de yeniden yazıldı, 26'da zoom.
  const rec = loadRecording('hands-camera-2026-12-11T21-32-44-853Z.json');
  const ratios = new Map<number, number>();
  const strokeCounts: { t: number; n: number }[] = [];
  let frames = 0;
  const scene = replay(rec, ({ t, events, frameEvents, scene }) => {
    for (const e of events) if (e.hand === 'right' && e.ratio !== undefined) ratios.set(Math.round(t * 1000), e.ratio);
    frames += frameEvents.filter((e) => e.type === 'frameStart').length;
    strokeCounts.push({ t, n: scene.boxes[0]?.ink.strokes.length ?? 0 });
  });
  const box = scene.boxes[0];
  const letters = box.ink.strokes;
  const at = (t: number) => strokeCounts.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a)).n;

  it('kutu L kadrajıyla açıldı, tek kutu', () => {
    expect(frames).toBe(1);
    expect(scene.boxes).toHaveLength(1);
  });

  it('her harf ayrı çizgi: 7 harf, kazara dokunuş yok, harfler arasında bağlantı yok', () => {
    expect(box.ink.strokes).toHaveLength(7);
    // Harfler soldan sağa: her harfin başı bir öncekinin başından sağda.
    const startX = letters.map((s) => Math.min(...s.points.map((p) => p.x)));
    for (let i = 1; i < startX.length; i++) expect(startX[i], `harf ${i}`).toBeGreaterThan(startX[i - 1]);
  });

  it('↶ son çizgiyi siler, yeniden yazılan "a" yerine gelir', () => {
    expect(at(19.5)).toBe(7);
    expect(at(22)).toBe(6);
    expect(at(25)).toBe(7);
  });

  it('kuyruk kırpılır: her çizgi kalem kesin basılıyken (oran ≤ penDownBelow) görülen bir karede biter', () => {
    for (const s of box.ink.strokes) {
      const last = s.points.at(-1)!;
      expect(ratios.get(Math.round(last.t))!, `${(last.t / 1000).toFixed(2)} sn`).toBeLessThanOrEqual(config.ink.penDownBelow);
    }
  });

  it('26 sn: yazarken ikinci el gelince zoom; yarım çizgi yok, yazı kutuyla büyür', () => {
    expect(box.ink.live).toBeNull();
    expect(at(27.5)).toBe(7);
    expect(box.ink.scale).toBeGreaterThan(1.5);
  });
});
