// Tanıyıcının aday listesini temizler.
// Windows Ink aynı kelimeyi baştaki/sondaki işaretlerle tekrar önerebiliyor ("defter", "•defter", "defter.").
// Kelimenin başındaki ve sonundaki harf/rakam olmayan karakterler atılır, sıra korunarak tekrarlar çıkarılır.
// Ortadaki işaretler kalır ("Türkiye'nin"). Büyük/küçük harf farkı ayrı aday sayılır (Merhaba / merhaba seçilebilir).
// Temizlik her şeyi boşaltırsa (yalnızca "?" yazılmışsa) ham adaylar tekrarsız döner.

const EDGES = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

const unique = (xs: string[]) => [...new Set(xs)];

export function cleanCandidates(candidates: string[]): string[] {
  const cleaned = unique(candidates.map((c) => c.trim().replace(EDGES, '')).filter((c) => c.length > 0));
  return cleaned.length > 0 ? cleaned : unique(candidates.map((c) => c.trim()).filter((c) => c.length > 0));
}
