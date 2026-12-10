import { describe, expect, it } from 'vitest';
import { hitTest, rectFromPoints, resizeRect, scaleRect } from '../src/scene/geometry';

const box = { x: 100, y: 100, w: 400, h: 300 }; // sağ 500, alt 400
const hit = (x: number, y: number) => hitTest(box, { x, y }, 40, 60);

describe('hitTest', () => {
  it('kutunun uzağı: hiçbiri', () => {
    expect(hit(50, 50)).toBeNull();
    expect(hit(600, 250)).toBeNull();
  });

  it('kenar bandı kenarın iki yanına 20 px taşar', () => {
    expect(hit(515, 250)).toEqual({ kind: 'resize', sides: { left: false, right: true, top: false, bottom: false } });
    expect(hit(485, 250)).toMatchObject({ kind: 'resize', sides: { right: true } });
    expect(hit(521, 250)).toBeNull();
  });

  it('köşe iki kenarı birden çeker', () => {
    expect(hit(505, 405)).toEqual({ kind: 'resize', sides: { left: false, right: true, top: false, bottom: true } });
    expect(hit(95, 95)).toEqual({ kind: 'resize', sides: { left: true, right: false, top: true, bottom: false } });
  });

  it('üst kenarın hemen altı taşıma, daha aşağısı iç', () => {
    expect(hit(300, 140)).toEqual({ kind: 'move' });
    expect(hit(300, 250)).toEqual({ kind: 'inside' });
  });

  it('dar kutuda yakın olan kenar seçilir', () => {
    const thin = { x: 100, y: 100, w: 30, h: 300 };
    const r = hitTest(thin, { x: 125, y: 250 }, 40, 60);
    expect(r).toMatchObject({ kind: 'resize', sides: { left: false, right: true } });
  });
});

describe('dikdörtgen işlemleri', () => {
  it('iki noktadan kutu, sıra önemsiz', () => {
    expect(rectFromPoints({ x: 300, y: 50 }, { x: 100, y: 150 })).toEqual({ x: 100, y: 50, w: 200, h: 100 });
  });

  it('sağ kenarı çekmek yalnızca genişliği değiştirir', () => {
    const r = resizeRect(box, box, { left: false, right: true, top: false, bottom: false }, 50, 30, 80, 60);
    expect(r).toEqual({ x: 100, y: 100, w: 450, h: 300 });
  });

  it('kenar en küçük boyutu geçemez', () => {
    const r = resizeRect(box, box, { left: false, right: true, top: false, bottom: false }, -1000, 0, 80, 60);
    expect(r.w).toBe(80);
    expect(r.x).toBe(100);
  });

  it('başka bir elin bu arada çektiği kenarı korur', () => {
    // Tutma anında kutu `box`; o sırada öbür el sol kenarı 50'ye çekmiş (current).
    const current = { x: 50, y: 100, w: 450, h: 300 };
    const r = resizeRect(current, box, { left: false, right: true, top: false, bottom: false }, 100, 0, 80, 60);
    expect(r).toEqual({ x: 50, y: 100, w: 550, h: 300 });
  });

  it('merkez etrafında ölçekleme merkezi sabit tutar', () => {
    const c = { x: 300, y: 250 };
    const r = scaleRect(box, c, 2, 80, 60);
    expect(r).toEqual({ x: -100, y: -50, w: 800, h: 600 });
    expect(r.x + r.w / 2).toBe(300);
    expect(r.y + r.h / 2).toBe(250);
  });
});
