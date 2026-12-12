import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import {
  COLLECT_WORDS,
  Collect,
  DIR_RE,
  FILE_RE,
  LETTERS,
  LETTER_ROUNDS,
  dayAndSession,
  prompts,
  sampleFile,
  seeded,
  shuffled,
} from '../src/recognize/collect';
import { WORDS as MEASURE_WORDS } from '../src/recognize/measure';
import { Recognition } from '../src/recognize/session';
import { loadRecording } from './fixture';
import { replay } from './replay';

const stroke = (n = 3) => ({ points: Array.from({ length: n }, (_, i) => ({ x: i, y: i, t: i / 30 })) });

describe('Veri toplama listeleri', () => {
  it('29 harf, Türk alfabesi sırasıyla ve tekrarsız', () => {
    expect(LETTERS).toHaveLength(29);
    expect(new Set(LETTERS).size).toBe(29);
    expect(LETTERS.join('')).toBe('abcçdefgğhıijklmnoöprsştuüvyz');
  });

  it('kelime listesi: tekrarsız, küçük harf, her harf en az 5 kelimede, ölçüm kelimeleri yok', () => {
    expect(new Set(COLLECT_WORDS).size).toBe(COLLECT_WORDS.length);
    expect(COLLECT_WORDS.length).toBeGreaterThanOrEqual(200);
    for (const w of COLLECT_WORDS) expect(w, w).toMatch(/^[a-zçğıöşü]+$/);
    for (const ch of LETTERS) expect(COLLECT_WORDS.filter((w) => w.includes(ch)).length, ch).toBeGreaterThanOrEqual(5);
    for (const w of MEASURE_WORDS) expect(COLLECT_WORDS).not.toContain(w);
  });

  it('tohumlu karıştırma: aynı tohum aynı sıra, öğeler korunur', () => {
    const a = shuffled(LETTERS, seeded(7));
    expect(shuffled(LETTERS, seeded(7))).toEqual(a);
    expect(shuffled(LETTERS, seeded(8))).not.toEqual(a);
    expect([...a].sort()).toEqual([...LETTERS].sort());
  });

  it('harf modu: her tur 29 harfin tamamı, toplam 3 tur', () => {
    const p = prompts('letter', seeded(1));
    expect(p).toHaveLength(29 * LETTER_ROUNDS);
    for (let r = 0; r < LETTER_ROUNDS; r++) expect(new Set(p.slice(r * 29, r * 29 + 29)).size).toBe(29);
    expect(prompts('word', seeded(1)).sort()).toEqual([...COLLECT_WORDS].sort());
  });
});

describe('Veri toplama oturumu', () => {
  const make = () => new Collect('letter', '2026-12-12', '10-00-00', seeded(3));

  it('kesinleştirme örnek üretir ve sıradaki isteme geçer; boş çizgi örnek olmaz', () => {
    const c = make();
    const first = c.current!;
    expect(c.commit(['x'], [])).toBeNull();
    const s = c.commit(['A', 'a'], [stroke()], { fps: 28 })!;
    expect(s).toMatchObject({ lang: 'tr', expected: first, mode: 'letter', day: '2026-12-12', index: 1, candidates: ['A', 'a'], meta: { fps: 28 } });
    expect(c.current).toBe(c.queue[1]);
    expect(c.progress).toBe(`1/${29 * LETTER_ROUNDS}`);
  });

  it('geri alma son örneği döndürür ve istemi yeniden yazdırır; dosya adı tekrar etmez', () => {
    const c = make();
    const a = c.commit([], [stroke()])!;
    c.skip();
    const b = c.commit([], [stroke()])!;
    expect(c.undo()).toBe(b);
    expect(c.current).toBe(b.expected);
    const b2 = c.commit([], [stroke()])!;
    expect(b2.expected).toBe(b.expected);
    expect(sampleFile(b2)).not.toBe(sampleFile(b));
    expect(c.samples.map((s) => s.index)).toEqual([a.index, b2.index]);
  });

  it('bitince kesinleştirme ve atlama yok sayılır', () => {
    const c = make();
    while (!c.done) c.skip();
    expect(c.commit([], [stroke()])).toBeNull();
    c.skip();
    expect(c.current).toBeNull();
  });

  it('klasör ve dosya adları sunucu denetiminden geçer, dışarı çıkan yol geçmez', () => {
    const c = new Collect('word', '2026-12-12', '10-00-00', seeded(3));
    expect(c.dir).toBe('collect/2026-12-12/10-00-00-word');
    expect(DIR_RE.test(c.dir)).toBe(true);
    for (const w of [...COLLECT_WORDS, ...LETTERS]) expect(FILE_RE.test(sampleFile({ index: 12, expected: w })), w).toBe(true);
    expect(DIR_RE.test('collect/2026-12-12/../../x')).toBe(false);
    expect(FILE_RE.test('../001-a.json')).toBe(false);
  });

  it('gün ve oturum yerel saatten', () => {
    expect(dayAndSession(new Date(2026, 0, 5, 9, 3, 7))).toEqual({ day: '2026-01-05', session: '09-03-07' });
  });
});

describe('Veri toplama, "merhaba" kaydı ile uçtan uca (sahte servis)', () => {
  it('kesinleşen yazı istemin örneği olur, çizgiler kopyalanır', () => {
    const r = new Recognition({ ...config.recognize });
    const c = new Collect('word', '2026-12-11', '21-32-44', seeded(5));
    const expected = c.current;
    replay(loadRecording('hands-camera-2026-12-11T21-32-44-853Z.json'), ({ t, scene, hands }) => {
      for (const a of r.update(t, scene, hands)) {
        if (a.type === 'request') r.onResult(a.boxId, a.seq, ['Merhaba']);
        if (a.type === 'commit') {
          c.commit(a.candidates, a.strokes);
          a.strokes[0].points[0].x = -1; // sahnedeki çizgi değişse de örnek etkilenmez
        }
      }
    });
    expect(c.samples).toHaveLength(1);
    expect(c.samples[0]).toMatchObject({ expected, index: 1, candidates: ['Merhaba'] });
    expect(c.samples[0].strokes).toHaveLength(7);
    expect(c.samples[0].strokes[0].points[0].x).not.toBe(-1);
  });
});

describe('Veri toplamada adaysız kesinleştirme', () => {
  const run = (commitEmpty: boolean) => {
    const r = new Recognition({ ...config.recognize });
    r.commitEmpty = commitEmpty;
    const commits: { text: string; n: number }[] = [];
    const scene = replay(loadRecording('hands-camera-2026-12-11T21-32-44-853Z.json'), ({ t, scene: s, hands }) => {
      for (const a of r.update(t, s, hands)) {
        if (a.type === 'request') r.onResult(a.boxId, a.seq, []); // Windows Ink boş döndü
        if (a.type === 'commit') commits.push({ text: a.text, n: a.strokes.length });
      }
    });
    return { commits, box: scene.boxes[0] };
  };

  it('kapalıyken (normal kullanım) boş cevapta kesinleşmez, mürekkep kalır', () => {
    const { commits, box } = run(false);
    expect(commits).toEqual([]);
    expect(box.ink.strokes).toHaveLength(7);
  });

  it('açıkken boş cevapta da kesinleşir: yazı değişmez, mürekkep silinir, çizgiler örneğe gider', () => {
    const { commits, box } = run(true);
    expect(commits).toEqual([{ text: '', n: 7 }]);
    expect(box.text).toBe('');
    expect(box.ink.strokes).toHaveLength(0);
  });
});
