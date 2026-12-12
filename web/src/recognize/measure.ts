// Faz 5 ölçümü: sabit kelime listesi sırayla yazılır, her kesinleştirme bir deneme olur. Saf TypeScript.

import type { Stroke } from '../types';
import { summarize, type Trial } from './metrics';

/** Bitti koşulunun listesi: Türkçe'ye özgü harflerin hepsi (ç ğ ı ö ş ü) en az iki kez geçer. */
export const WORDS = [
  'merhaba', 'şeker', 'ığdır', 'çiçek', 'güneş', 'öğretmen', 'kitap', 'kalem', 'defter', 'ağaç',
  'köprü', 'üzüm', 'şarkı', 'yıldız', 'deniz', 'bulut', 'çocuk', 'gözlük', 'ışık', 'pencere',
] as const;

export type MeasureTrial = Trial & { strokes: Stroke[] };

export class Measure {
  readonly trials: MeasureTrial[] = [];

  constructor(readonly words: readonly string[] = WORDS) {}

  /** Şimdi yazılacak kelime; bittiyse null. */
  get current(): string | null {
    return this.words[this.trials.length] ?? null;
  }

  get done(): boolean {
    return this.current === null;
  }

  /** Kesinleşen yazı bu kelimenin denemesi olur. */
  commit(candidates: string[], strokes: Stroke[]) {
    const expected = this.current;
    if (expected === null) return;
    this.trials.push({ expected, candidates: [...candidates], strokes: strokes.map((s) => ({ points: s.points.map((p) => ({ ...p })) })) });
  }

  skip() {
    const expected = this.current;
    if (expected !== null) this.trials.push({ expected, candidates: [], strokes: [], skipped: true });
  }

  /** Son denemeyi geri al (yanlış kelime yazıldıysa yeniden yazmak için). */
  undo() {
    this.trials.pop();
  }

  summary() {
    return summarize(this.trials);
  }

  /** Ölçüm dosyası (markdown). date: ISO zaman, notes: ortam (FPS, ışık, ayarlar). */
  report(date: string, notes: string): string {
    const s = this.summary();
    const n = s.total - s.skipped;
    const rows = this.trials.map((t, i) => {
      const got = t.skipped ? '(atlandı)' : t.candidates.slice(0, 3).join(', ') || '(aday yok)';
      return `| ${i + 1} | ${t.expected} | ${got} |`;
    });
    return [
      `# Faz 5 ölçümü, ${date}`,
      '',
      notes,
      '',
      `- İlk aday doğru (büyük/küçük harf hariç): **${s.top1}/${n}** (bitti koşulu en az 15/20)`,
      `- İlk aday harfi harfine aynı: ${s.top1Exact}/${n}`,
      `- İlk üç adayda: ${s.top3}/${n}`,
      `- Ortalama CER (ilk aday): ${(s.meanCer * 100).toFixed(1)}%`,
      s.skipped ? `- Atlanan: ${s.skipped}` : '',
      '',
      '| # | Beklenen | İlk üç aday |',
      '|---|---|---|',
      ...rows,
      '',
    ]
      .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
      .join('\n');
  }
}
