// Tanıma ölçüleri. Saf TypeScript.

/** Türkçe küçük harf: JS'in toLowerCase'i 'I'yı 'i' yapar, doğrusu 'ı'; 'İ' de 'i' olmalı. */
export const trLower = (s: string) => s.replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();

/** Bir metni ötekine çevirmek için en az kaç harf eklemek, silmek ya da değiştirmek gerekir. */
export function levenshtein(a: string, b: string): number {
  const A = [...a], B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[B.length];
}

/** Karakter hata oranı: düzeltme sayısı / beklenen uzunluk. Büyük/küçük harf farkı hata sayılmaz. */
export const cer = (expected: string, got: string) =>
  levenshtein(trLower(expected), trLower(got)) / Math.max(1, [...expected].length);

export type Trial = { expected: string; candidates: string[]; skipped?: boolean };

export type Summary = {
  total: number;
  /** İlk aday doğru (büyük/küçük harf farkı sayılmaz). "Bitti" koşulu bu. */
  top1: number;
  /** İlk aday harfi harfine aynı. */
  top1Exact: number;
  /** Doğru kelime ilk üç adaydan birinde. */
  top3: number;
  /** İlk adayların ortalama CER'i. */
  meanCer: number;
  skipped: number;
};

export function summarize(trials: Trial[]): Summary {
  const done = trials.filter((t) => !t.skipped);
  const same = (a: string, b: string) => trLower(a) === trLower(b);
  const first = (t: Trial) => t.candidates[0] ?? '';
  return {
    total: trials.length,
    top1: done.filter((t) => same(first(t), t.expected)).length,
    top1Exact: done.filter((t) => first(t) === t.expected).length,
    top3: done.filter((t) => t.candidates.slice(0, 3).some((c) => same(c, t.expected))).length,
    meanCer: done.length ? done.reduce((s, t) => s + cer(t.expected, first(t)), 0) / done.length : 0,
    skipped: trials.length - done.length,
  };
}
