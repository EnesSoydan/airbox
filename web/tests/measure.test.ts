import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { cleanCandidates } from '../src/recognize/candidates';
import { Measure, WORDS } from '../src/recognize/measure';
import { cer, levenshtein, summarize, trLower } from '../src/recognize/metrics';
import { Recognition } from '../src/recognize/session';
import { candidateRects, hitTest } from '../src/scene/geometry';
import { Scene } from '../src/scene/scene';
import type { GestureEvent, Handedness } from '../src/types';
import { loadRecording } from './fixture';
import { replay } from './replay';

describe('Ölçüler', () => {
  it('Türkçe küçük harf: I → ı, İ → i', () => {
    expect(trLower('IĞDIR')).toBe('ığdır');
    expect(trLower('İstanbul')).toBe('istanbul');
    expect(trLower('Şeker')).toBe('şeker');
  });

  it('düzeltme sayısı: ekleme, silme, değiştirme', () => {
    expect(levenshtein('kitap', 'kitap')).toBe(0);
    expect(levenshtein('kitap', 'kitab')).toBe(1);
    expect(levenshtein('ağaç', 'agac')).toBe(2); // ğ→g, ç→c: Türkçe harf tek karakter sayılır
    expect(levenshtein('merhaba', 'merhab')).toBe(1);
    expect(levenshtein('', 'abc')).toBe(3);
  });

  it('CER büyük/küçük harfi saymaz, beklenen uzunluğa böler', () => {
    expect(cer('şeker', 'Şeker')).toBe(0);
    expect(cer('ığdır', 'Iğdır')).toBe(0);
    expect(cer('kalem', 'kalam')).toBeCloseTo(0.2, 9);
  });

  it('özet: ilk aday (büyük/küçük hariç), harfi harfine, ilk üç, atlanan', () => {
    const s = summarize([
      { expected: 'şeker', candidates: ['Şeker', 'şeker'] },
      { expected: 'kitap', candidates: ['kitap'] },
      { expected: 'ığdır', candidates: ['Iğdlr', 'Iğdır'] },
      { expected: 'deniz', candidates: [], skipped: true },
    ]);
    expect(s).toMatchObject({ total: 4, top1: 2, top1Exact: 1, top3: 3, skipped: 1 });
    expect(s.meanCer).toBeCloseTo((0 + 0 + 0.2) / 3, 9);
  });
});

describe('Aday temizliği', () => {
  it('baştaki/sondaki işaretler atılır, tekrarlar sırayla çıkarılır (ilk ölçümden gerçek listeler)', () => {
    expect(cleanCandidates(['defter', '•defter', 'defter.', 'defler', 'deftere'])).toEqual(['defter', 'defler', 'deftere']);
    expect(cleanCandidates(['Merhaba', 'merhaba', 'Merhaba,', ' merhaba ', '(Merhaba'])).toEqual(['Merhaba', 'merhaba']);
    expect(cleanCandidates(['Iğdır', 'Iğdır.', 'Iğdın'])).toEqual(['Iğdır', 'Iğdın']);
  });

  it('ortadaki işaret ve rakam kalır; yalnızca işaret varsa ham aday döner', () => {
    expect(cleanCandidates(["Türkiye'nin.", 'ağaç0'])).toEqual(["Türkiye'nin", 'ağaç0']);
    expect(cleanCandidates(['?', ' ? ', '!'])).toEqual(['?', '!']);
    expect(cleanCandidates([])).toEqual([]);
  });

  it('tanıma oturumu önizlemeyi temizlenmiş adaylarla tutar', () => {
    const r = new Recognition({ ...config.recognize });
    const scene = replay(loadRecording('hands-camera-2026-12-11T21-32-44-853Z.json'), ({ t, scene: s, hands }) => {
      for (const a of r.update(t, s, hands)) if (a.type === 'request') r.onResult(a.boxId, a.seq, ['Merhaba', 'Merhaba.', '•merhaba']);
    });
    expect(scene.boxes[0].text).toBe('Merhaba');
    expect(scene.boxes[0].candidates).toEqual(['Merhaba', 'merhaba']);
  });
});

describe('Ölçüm oturumu', () => {
  it('liste 20 kelime ve Türkçe harflerin her biri en az iki kelimede', () => {
    expect(WORDS).toHaveLength(20);
    for (const ch of 'çğıöşü') expect(WORDS.filter((w) => w.includes(ch)).length, ch).toBeGreaterThanOrEqual(2);
  });

  it('kesinleştirme, atlama ve geri alma sırayı yürütür', () => {
    const m = new Measure(['ev', 'su', 'göz']);
    expect(m.current).toBe('ev');
    m.commit(['Ev', 'eu'], [{ points: [{ x: 0, y: 0, t: 0 }] }]);
    m.commit(['şu'], []);
    m.undo(); // su yanlış yazıldı, yeniden
    expect(m.current).toBe('su');
    m.commit(['su'], []);
    m.skip();
    expect(m.done).toBe(true);
    m.commit(['fazla'], []); // bitince yok sayılır
    expect(m.trials).toHaveLength(3);
    expect(m.summary()).toMatchObject({ top1: 2, top1Exact: 1, skipped: 1 });
  });

  it('rapor: bitti koşulu satırı ve her kelimenin ilk üç adayı', () => {
    const m = new Measure(['ev', 'su']);
    m.commit(['Ev', 'eu', 'ew', 'ey'], []);
    m.skip();
    const r = m.report('2026-12-12T10:00:00Z', '- not');
    expect(r).toContain('**1/1**');
    expect(r).toContain('| 1 | ev | Ev, eu, ew |');
    expect(r).toContain('| 2 | su | (atlandı) |');
  });
});

describe('Aday düğmeleri', () => {
  const ev = (type: GestureEvent['type'], hand: Handedness, x: number, y: number, t: number, ratio = 0.15): GestureEvent => ({
    type,
    hand,
    at: { x, y },
    t,
    ratio,
  });
  const { edgeGrabPx: e, moveStripPx: m, candidatePx: h, candidateCount: n } = config.scene;
  const rect = { x: 200, y: 200, w: 400, h: 200 };

  it('kutunun altında, kenar bandının üstünde, eşit genişlikte üç düğme', () => {
    const c = candidateRects(rect, e, m, n, h);
    expect(c).toHaveLength(3);
    expect(c[0]).toEqual({ x: 200 + e / 2, y: 400 - e / 2 - h, w: (400 - e) / 3, h });
    expect(c[2].x + c[2].w).toBeCloseTo(600 - e / 2, 9);
    expect(hitTest(rect, { x: 400, y: 400 - e / 2 - h / 2 }, e, m, 0, n, h)).toEqual({ kind: 'candidate', index: 1 });
    expect(hitTest(rect, { x: 400, y: 300 }, e, m, 0, n, h)).toEqual({ kind: 'inside' });
  });

  it('alçak kutuda düğme yok', () => {
    expect(candidateRects({ x: 0, y: 0, w: 400, h: 120 }, e, m, n, h)).toEqual([]);
  });

  const committed = () => {
    const s = new Scene({ ...config.scene }, { ...config.ink });
    s.apply([ev('pinchStart', 'left', 400, 300, 0), ev('pinchStart', 'right', 450, 300, 0.05)]);
    s.apply([ev('pinchMove', 'left', 200, 200, 0.2), ev('pinchMove', 'right', 600, 400, 0.2)]);
    s.apply([ev('pinchEnd', 'left', 200, 200, 0.3), ev('pinchEnd', 'right', 600, 400, 0.3)]);
    const b = s.boxes[0];
    Object.assign(b, { text: 'iyi Gunler', wordStart: 4, candidates: ['Gunler', 'günler', 'Günler', 'gunler'] });
    return { s, b };
  };

  it('kesinleştirmeden sonra ilk üç aday görünür; yeniden yazmaya başlayınca kaybolur', () => {
    const { s, b } = committed();
    expect(s.shownCandidates(b)).toEqual(['Gunler', 'günler', 'Günler']);
    s.apply([ev('pinchStart', 'left', 300, 300, 1)]);
    expect(s.shownCandidates(b)).toEqual([]);
  });

  it('adaya pinch yapınca yalnızca son kelime değişir, el boşta kalır, çizgi oluşmaz', () => {
    const { s, b } = committed();
    const r = candidateRects(b.rect, e, m, n, h)[1];
    s.apply([ev('pinchStart', 'right', r.x + r.w / 2, r.y + r.h / 2, 1)]);
    expect(b.text).toBe('iyi günler');
    expect(b.chosen).toBe(1);
    expect(s.grabs.right?.kind).toBe('idle');
    s.apply([ev('pinchEnd', 'right', r.x + r.w / 2, r.y + r.h / 2, 1.2, 0.4)]);
    expect(b.ink.strokes).toHaveLength(0);
  });
});

describe('Ölçüm, "merhaba" kaydı ile uçtan uca (sahte servis)', () => {
  // Kayıtta kutu L ile açılıyor, "merhaba" yazılıyor, el 27,8 sn'de çıkınca kesinleşiyor.
  const r = new Recognition({ ...config.recognize });
  const measure = new Measure(['merhaba', 'şeker']);
  let scene!: Scene;
  replay(loadRecording('hands-camera-2026-12-11T21-32-44-853Z.json'), ({ t, scene: s, hands }) => {
    scene = s;
    for (const a of r.update(t, s, hands)) {
      if (a.type === 'request') r.onResult(a.boxId, a.seq, a.strokes.length === 7 ? ['Merhaba', 'merhaba', 'nerhaba'] : ['?']);
      if (a.type === 'commit') measure.commit(a.candidates, a.strokes);
    }
  });

  it('kesinleşen yazı listedeki ilk kelimenin denemesi olur, çizgileriyle', () => {
    expect(measure.trials).toHaveLength(1);
    expect(measure.trials[0]).toMatchObject({ expected: 'merhaba', candidates: ['Merhaba', 'merhaba', 'nerhaba'] });
    expect(measure.trials[0].strokes).toHaveLength(7);
    expect(measure.summary()).toMatchObject({ top1: 1, top1Exact: 0 });
    expect(measure.current).toBe('şeker');
  });

  it('kesinleştirmeden sonra kutuda adaylar görünür ve ikincisi seçilebilir', () => {
    const b = scene.boxes[0];
    expect(b.text).toBe('Merhaba');
    expect(scene.shownCandidates(b)).toEqual(['Merhaba', 'merhaba', 'nerhaba']);
    scene.choose(b, 1);
    expect(b.text).toBe('merhaba');
  });
});
