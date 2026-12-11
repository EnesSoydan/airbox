import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import type { Rect } from '../src/scene/geometry';
import { newBox, Scene } from '../src/scene/scene';
import type { FrameEvent, GestureEvent, Handedness } from '../src/types';
import { loadRecording } from './fixture';
import { replay } from './replay';

describe('Sahne, örnek video (WIN_20261210_01_12_34_Pro)', () => {
  // Sırayla: 1,1-3,6 sn iki elle kutu aç; 3,7-5,6 sn L kadrajı, eller yaklaşır; 5,9-6,4 sn zoom.
  type Snap = { t: number; rect: Rect | null; framed: number | null; grabs: Record<string, string> };
  const snaps: Snap[] = [];
  const scene = replay(loadRecording(), ({ t, scene }) => {
    const grabs: Record<string, string> = {};
    for (const [h, g] of Object.entries(scene.grabs)) grabs[h] = g!.kind;
    snaps.push({ t, rect: scene.boxes[0] ? { ...scene.boxes[0].rect } : null, framed: scene.framedBoxId, grabs });
  });
  const at = (t: number) => snaps.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const ctr = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

  it('tek kutu açılır; L kadrajı yeni kutu açmaz, var olanı alır', () => {
    expect(scene.boxes).toHaveLength(1);
    expect(snaps.some((s) => s.framed !== null && s.framed !== scene.boxes[0].id)).toBe(false);
  });

  it('1,1-3,6 sn: iki elle açılan kutu tek satır ve eller kadar geniş', () => {
    const r = at(3.73).rect!;
    expect(r.h).toBe(config.scene.lineHeightPx); // eller aynı yükseklikte çekti
    expect(r.w).toBeGreaterThan(280);
    expect(r.w).toBeLessThan(380);
  });

  it('L kadrajı iki el 0,5 sn durduktan sonra başlar (≈4,4 sn), L bozulunca biter (≈5,7 sn)', () => {
    const framed = snaps.filter((s) => s.framed !== null).map((s) => s.t);
    expect(framed[0]).toBeGreaterThan(4.3);
    expect(framed[0]).toBeLessThan(4.5);
    expect(framed.at(-1)!).toBeGreaterThan(5.6);
    expect(framed.at(-1)!).toBeLessThan(5.8);
    expect(at(4.0).rect).toEqual(at(3.73).rect); // beklerken kutu değişmez
  });

  it('kadraj başlayınca kutu iki L köşesinin arasına oturur', () => {
    const r = at(4.5).rect!;
    expect(r.x).toBeGreaterThan(400);
    expect(r.x).toBeLessThan(470);
    expect(r.x + r.w).toBeGreaterThan(830);
    expect(r.x + r.w).toBeLessThan(890);
    expect(r.h).toBeGreaterThan(at(3.73).rect!.h); // tek satırdan yüksek
  });

  it('5,0-5,6 sn: eller yaklaşınca kutu küçülür, bitince son halinde kalır', () => {
    const wide = at(4.9).rect!, narrow = at(5.6).rect!;
    expect(narrow.w).toBeLessThan(wide.w * 0.6);
    expect(narrow.h).toBeLessThan(wide.h);
    expect(at(5.9).rect).toEqual(at(5.8).rect);
  });

  it('5,9-6,4 sn: sağ el üst kenardan, sol el içten tutunca zoom; kenar çekmesi geri alınır', () => {
    // Kutu küçüldüğü için sağ elin tuttuğu nokta üst şerit değil üst kenar bandı.
    expect(at(5.95).grabs.right).toBe('resize');
    expect(at(6.1).grabs).toEqual({ left: 'zoom', right: 'zoom' });
    const before = at(5.85).rect!, after = scene.boxes[0].rect;
    expect(after.w / before.w).toBeGreaterThan(1.4);
    expect(ctr(after).x).toBeCloseTo(ctr(before).x, 5);
    expect(ctr(after).y).toBeCloseTo(ctr(before).y, 5);
  });
});

describe('Sahne, kamera kaydı (hands-camera-2026-12-10T19-03-52-583Z)', () => {
  // Kayıt "Kaydı başlat" ile boş sahneden alındı. Sırayla: kutu aç, sağ alt köşe, iki kenar birlikte,
  // sağ kenar, zoom, taşı, zoom.
  type Snap = { t: number; rect: { x: number; y: number; w: number; h: number } | null; grabs: Record<string, string> };
  const snaps: Snap[] = [];
  const scene = replay(loadRecording('hands-camera-2026-12-10T19-03-52-583Z.json'), ({ t, scene }) => {
    const b = scene.boxes[0];
    const grabs: Record<string, string> = {};
    for (const [h, g] of Object.entries(scene.grabs)) {
      grabs[h] = g!.kind === 'resize' ? `resize:${Object.entries(g!.sides).filter(([, v]) => v).map(([k]) => k).join('+')}` : g!.kind;
    }
    snaps.push({ t, rect: b ? { ...b.rect } : null, grabs });
  });
  const at = (t: number) => snaps.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const right = (r: Snap['rect']) => r!.x + r!.w;
  const cx = (r: Snap['rect']) => r!.x + r!.w / 2;
  const cy = (r: Snap['rect']) => r!.y + r!.h / 2;

  it('baştan sona tek kutu var', () => {
    expect(at(4.2).rect).toBeNull();
    expect(scene.boxes).toHaveLength(1);
  });

  it('4,4-6,6 sn: iki elle açılan kutu tek satır', () => {
    expect(at(4.5).grabs).toEqual({ left: 'create', right: 'create' });
    expect(at(6.7).rect!.h).toBe(120);
    expect(at(6.7).rect!.w).toBeGreaterThan(400);
  });

  it('7,3-8,5 sn: sağ alt köşe hem genişletir hem uzatır', () => {
    expect(at(7.5).grabs.right).toBe('resize:right+bottom');
    expect(at(8.6).rect!.h).toBeGreaterThan(at(7.2).rect!.h);
  });

  it('11,5-15,3 sn: iki kenar aynı anda, birbirini ezmeden çekilir', () => {
    expect(at(12.5).grabs).toEqual({ left: 'resize:left', right: 'resize:right' });
    const before = at(11.4).rect;
    const wide = at(13.4).rect;
    // İki kenar da aynı anda dışarı gitti.
    expect(wide!.x).toBeLessThan(before!.x - 100);
    expect(right(wide)).toBeGreaterThan(right(before) + 100);
    // Her karede kenarlar ayrı ayrı hareket ediyor: aradaki karelerde de ikisi birden genişlemiş.
    for (const t of [12.2, 12.4, 12.6]) {
      expect(at(t).rect!.x, `t=${t}`).toBeLessThan(before!.x - 20);
      expect(right(at(t).rect), `t=${t}`).toBeGreaterThan(right(before) + 20);
    }
  });

  it('19,3-23,3 sn: ikinci el 1,6 sn sonra içeriden tutunca da zoom (kullanıcı zoom denedi)', () => {
    expect(at(20).grabs).toEqual({ right: 'write' });
    expect(at(21).grabs).toEqual({ left: 'zoom', right: 'zoom' });
  });

  it('üç zoom da merkezi sabit tutar', () => {
    for (const [t0, t1] of [
      [19.2, 23.4],
      [24.2, 27.8],
      [32.6, 34.6],
    ]) {
      expect(cx(at(t1).rect)).toBeCloseTo(cx(at(t0).rect), 5);
      expect(cy(at(t1).rect)).toBeCloseTo(cy(at(t0).rect), 5);
    }
    expect(at(26).grabs).toEqual({ left: 'zoom', right: 'zoom' });
    expect(at(34.6).rect!.w / at(32.6).rect!.w).toBeGreaterThan(1.8);
  });

  it('28,5-31,4 sn: üst şeritten taşıma boyutu değiştirmez', () => {
    // Kayıt eski kuralla alındı: o zaman 19-23 sn zoom olmamıştı ve kutu daha küçüktü. Yeni kuralda
    // kutu büyüdüğü için el şeride değil içe denk geliyor. Bu bölüm canlıdaki kutudan oynatılıyor.
    const live = { x: 361, y: 288, w: 386, h: 119 };
    const kinds: string[] = [];
    let before: Snap['rect'] = null;
    let after: Snap['rect'] = null;
    replay(
      loadRecording('hands-camera-2026-12-10T19-03-52-583Z.json'),
      ({ t, scene }) => {
        if (scene.grabs.right) kinds.push(scene.grabs.right.kind);
        if (Math.abs(t - 28.4) < 0.04) before = { ...scene.boxes[0].rect };
        if (Math.abs(t - 31.5) < 0.04) after = { ...scene.boxes[0].rect };
      },
      { from: 27.8, boxes: [live] },
    );
    expect(kinds).toContain('move');
    expect(after!.w).toBeCloseTo(before!.w, 5);
    expect(after!.h).toBeCloseTo(before!.h, 5);
    expect(Math.hypot(after!.x - before!.x, after!.y - before!.y)).toBeGreaterThan(20);
  });
});

// Kayıtta olmayan ya da kesin değerle denenmesi gereken durumlar için elle kurulmuş olay dizileri.
describe('Sahne, tek elli eylemler', () => {
  const ev = (type: GestureEvent['type'], hand: Handedness, x: number, y: number, t: number): GestureEvent => ({
    type,
    hand,
    at: { x, y },
    t,
  });
  const withBox = () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.apply([ev('pinchStart', 'left', 400, 300, 0), ev('pinchStart', 'right', 450, 300, 0.05)]);
    s.apply([ev('pinchMove', 'left', 200, 200, 0.2), ev('pinchMove', 'right', 600, 400, 0.2)]);
    s.apply([ev('pinchEnd', 'left', 200, 200, 0.3), ev('pinchEnd', 'right', 600, 400, 0.3)]);
    return s; // kutu 200,200 400×200
  };

  it('çapraz çekilen kutuda eller iki köşe olur', () => {
    expect(withBox().boxes[0].rect).toEqual({ x: 200, y: 200, w: 400, h: 200 });
  });

  it('sağ kenardan tutup çekmek genişletir, sola kutunun içine kaysa da yazmaya geçmez', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'right', 605, 300, 1)]);
    s.apply([ev('pinchMove', 'right', 705, 310, 1.2)]);
    expect(s.boxes[0].rect).toEqual({ x: 200, y: 200, w: 500, h: 200 });
    s.apply([ev('pinchMove', 'right', 500, 300, 1.4)]); // içeri kaydı
    expect(s.grabs.right?.kind).toBe('resize');
    expect(s.boxes[0].rect.w).toBe(295);
  });

  it('üst şeritten tutmak taşır', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 400, 240, 1), ev('pinchMove', 'left', 450, 140, 1.2)]);
    expect(s.boxes[0].rect).toEqual({ x: 250, y: 100, w: 400, h: 200 });
  });

  it('içten tek elle tutmak write olarak yakalanır, kutuyu değiştirmez', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 400, 330, 1), ev('pinchMove', 'left', 480, 360, 1.2)]);
    expect(s.grabs.left?.kind).toBe('write');
    expect(s.boxes[0].rect).toEqual({ x: 200, y: 200, w: 400, h: 200 });
  });

  it('boşlukta uzak iki el ya da geç gelen ikinci el kutu açmaz', () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.apply([ev('pinchStart', 'left', 100, 300, 0), ev('pinchStart', 'right', 400, 300, 0.05)]);
    expect(s.boxes).toHaveLength(0);
    const s2 = new Scene({ ...config.scene }, { ...config.ink });
    s2.apply([ev('pinchStart', 'left', 400, 300, 0), ev('pinchStart', 'right', 450, 300, 0.5)]);
    expect(s2.boxes).toHaveLength(0);
  });

  it('çok küçük bırakılan yeni kutu silinir', () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.apply([ev('pinchStart', 'left', 400, 300, 0), ev('pinchStart', 'right', 430, 300, 0.05)]);
    expect(s.boxes).toHaveLength(1);
    s.apply([ev('pinchEnd', 'left', 400, 300, 0.2)]);
    expect(s.boxes).toHaveLength(0);
  });

  it('iki el iki kenarı aynı anda çekince iki taraf da uzar (kamera denemesindeki hata)', () => {
    const s = withBox(); // 200..600
    s.apply([ev('pinchStart', 'left', 195, 300, 1)]);
    s.apply([ev('pinchStart', 'right', 605, 300, 1.5)]);
    for (let i = 1; i <= 5; i++) {
      s.apply([ev('pinchMove', 'left', 195 - i * 20, 300, 1.5 + i / 15), ev('pinchMove', 'right', 605 + i * 20, 300, 1.5 + i / 15)]);
      expect(s.boxes[0].rect.x, `kare ${i}`).toBe(200 - i * 20);
      expect(s.boxes[0].rect.x + s.boxes[0].rect.w, `kare ${i}`).toBe(600 + i * 20);
    }
    // Sağ el bırakınca sol kenar zıplamaz, sağ kenar geri dönmez.
    s.apply([ev('pinchEnd', 'right', 705, 300, 2)]);
    s.apply([ev('pinchMove', 'left', 95, 300, 2.1)]);
    expect(s.boxes[0].rect).toEqual({ x: 100, y: 200, w: 600, h: 200 });
  });

  it('iki kenar 300 ms içinde tutulsa da zoom değil, iki ayrı çekme', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 195, 300, 1), ev('pinchStart', 'right', 605, 300, 1.05)]);
    expect(s.grabs.left?.kind).toBe('resize');
    expect(s.grabs.right?.kind).toBe('resize');
  });

  it('bir el taşırken öbürü kenar çekerse ikisi de uygulanır', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 400, 240, 1), ev('pinchStart', 'right', 605, 300, 1.5)]);
    s.apply([ev('pinchMove', 'left', 400, 260, 1.6)]); // 20 aşağı taşı
    s.apply([ev('pinchMove', 'right', 705, 320, 1.6)]); // sağ kenar 100 sağa
    expect(s.boxes[0].rect).toEqual({ x: 200, y: 220, w: 500, h: 200 });
  });

  it('içeriden tutan elin yanına ikinci el geç gelse de zoom olur', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 300, 330, 1), ev('pinchStart', 'right', 500, 330, 3)]);
    expect(s.grabs.left?.kind).toBe('zoom');
    s.apply([ev('pinchMove', 'right', 700, 330, 3.2)]); // mesafe 200 → 400: 2 kat
    expect(s.boxes[0].rect).toEqual({ x: 0, y: 100, w: 800, h: 400 });
  });

  it('taşıyan elin yanına ikinci el geç gelirse zoom olmaz, kutu geri zıplamaz', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'left', 400, 240, 1), ev('pinchMove', 'left', 450, 240, 1.5)]);
    s.apply([ev('pinchStart', 'right', 500, 330, 2)]);
    expect(s.grabs.left?.kind).toBe('move');
    expect(s.grabs.right?.kind).toBe('write');
    expect(s.boxes[0].rect.x).toBe(250);
  });

  it('el kaybolunca (pinchEnd) eylem biter, kutu yerinde kalır', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'right', 605, 300, 1), ev('pinchMove', 'right', 655, 300, 1.1)]);
    s.apply([ev('pinchEnd', 'right', 655, 300, 1.3)]);
    expect(s.grabs.right).toBeUndefined();
    expect(s.boxes[0].rect.w).toBe(450);
  });
  it('kenar tutan elin yanına ikinci el 300 ms içinde içten gelirse zoom, kenar çekmesi geri alınır', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'right', 400, 195, 1), ev('pinchMove', 'right', 400, 175, 1.1)]); // üst kenar
    expect(s.boxes[0].rect.y).toBe(180);
    s.apply([ev('pinchStart', 'left', 300, 330, 1.2)]);
    expect(s.grabs.right?.kind).toBe('zoom');
    expect(s.boxes[0].rect).toEqual({ x: 200, y: 200, w: 400, h: 200 });
  });

  it('kenar tutan elin yanına ikinci el geç gelirse zoom olmaz', () => {
    const s = withBox();
    s.apply([ev('pinchStart', 'right', 400, 195, 1), ev('pinchStart', 'left', 300, 330, 1.5)]);
    expect(s.grabs.right?.kind).toBe('resize');
    expect(s.grabs.left?.kind).toBe('write');
  });
});

describe('Sahne, L kadrajı olayları', () => {
  const fe = (type: FrameEvent['type'], x: number, y: number, w: number, h: number, t: number): FrameEvent => ({
    type,
    rect: { x, y, w, h },
    t,
  });

  it('kutu yokken kadraj yeni kutu açar; kadraj bitince kutu kalır', () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.applyFrame([fe('frameStart', 100, 100, 300, 200, 0)]);
    expect(s.boxes).toHaveLength(1);
    s.applyFrame([fe('frameMove', 120, 110, 260, 180, 0.1), fe('frameEnd', 120, 110, 260, 180, 0.2)]);
    expect(s.boxes[0].rect).toEqual({ x: 120, y: 110, w: 260, h: 180 });
    expect(s.framedBoxId).toBeNull();
  });

  it('en çok örtüşen kutuyu alır; hiçbiriyle örtüşmezse yeni kutu açar', () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.boxes = [
      newBox(1, { x: 0, y: 0, w: 200, h: 200 }),
      newBox(2, { x: 300, y: 0, w: 200, h: 200 }),
    ];
    s.applyFrame([fe('frameStart', 150, 50, 300, 100, 0)]); // 1 ile 50, 2 ile 150 genişlik örtüşür
    expect(s.framedBoxId).toBe(2);
    expect(s.box(1)!.rect).toEqual({ x: 0, y: 0, w: 200, h: 200 });
    s.applyFrame([fe('frameEnd', 150, 50, 300, 100, 0.1), fe('frameStart', 700, 400, 200, 100, 1)]);
    expect(s.boxes).toHaveLength(3);
  });

  it('kadraj en küçük boyuttan darsa kutu merkezi sabit en küçük boyutta kalır', () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.applyFrame([fe('frameStart', 400, 300, 20, 10, 0)]);
    const { minWidthPx: w, minHeightPx: h } = config.scene;
    expect(s.boxes[0].rect).toEqual({ x: 410 - w / 2, y: 305 - h / 2, w, h });
  });
});
