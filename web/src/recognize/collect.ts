// Faz 6 veri toplama: uygulama harf ya da kelime gösterir, sen havada yazarsın, her kesinleştirme bir örnek olur.
// Örnekler hemen samples/air/collect/<gün>/<oturum>/ altına yazılır (git'e girmez).
// Gün klasörü önemli: test seti eğitimden farklı günlerde kaydedilmiş olmalı.
// Saf TypeScript; rastgelelik dışarıdan verilir (testte sabit tohum).

import type { Stroke } from '../types';
import { WORDS as MEASURE_WORDS } from './measure';

/** Türk alfabesinin 29 küçük harfi. */
export const LETTERS = [...'abcçdefgğhıijklmnoöprsştuüvyz'];

/** Harf modunda her harf bu kadar tur yazılır (her tur kendi içinde karışık). */
export const LETTER_ROUNDS = 3;

/**
 * Kelime modu listesi: günlük, 2-9 harfli kelimeler; her harf en az birkaç kez geçer.
 * Faz 5 ölçüm kelimeleri bilerek yok: modelin hiç görmediği kelimelerde de denenebilsin.
 */
export const COLLECT_WORDS = [
  // aile ve ev
  'anne', 'baba', 'kardeş', 'abla', 'ağabey', 'dede', 'nine', 'teyze', 'amca', 'dayı', 'hala',
  'ev', 'oda', 'kapı', 'masa', 'sandalye', 'yatak', 'dolap', 'halı', 'perde', 'lamba', 'duvar', 'çatı', 'bahçe',
  'kaşık', 'çatal', 'bıçak', 'tabak', 'fincan', 'bardak', 'şişe', 'tencere', 'ütü', 'düğme', 'çorap', 'şapka', 'çanta',
  // yiyecek
  'su', 'ekmek', 'peynir', 'zeytin', 'bal', 'reçel', 'çay', 'kahve', 'süt', 'yoğurt', 'elma', 'armut', 'kiraz', 'muz',
  'portakal', 'limon', 'karpuz', 'kavun', 'domates', 'biber', 'patates', 'soğan', 'havuç', 'ıspanak', 'fasulye',
  'mercimek', 'pilav', 'çorba', 'börek', 'yumurta', 'tuz', 'şeftali', 'incir', 'üzümlü', 'fıstık', 'ceviz',
  // okul ve iş
  'okul', 'sınıf', 'öğrenci', 'ders', 'sınav', 'ödev', 'silgi', 'tahta', 'harita', 'cetvel', 'boya', 'resim', 'müzik',
  'oyun', 'işçi', 'doktor', 'hemşire', 'aşçı', 'şoför', 'pilot', 'polis', 'avukat', 'mühendis', 'jandarma',
  // yol ve yer
  'araba', 'otobüs', 'tren', 'uçak', 'gemi', 'vapur', 'bisiklet', 'yol', 'köşe', 'sokak', 'cadde', 'şehir', 'köy',
  'garaj', 'plaj', 'liman', 'park', 'çarşı', 'pazar', 'market', 'hastane', 'eczane', 'müze', 'cami', 'kale',
  // zaman ve hava
  'gün', 'gece', 'sabah', 'öğle', 'akşam', 'hafta', 'ay', 'yıl', 'saat', 'dakika', 'kış', 'yaz', 'bahar',
  'sonbahar', 'yağmur', 'kar', 'rüzgar', 'fırtına', 'sis', 'dolu', 'şimşek', 'gökyüzü',
  // doğa ve hayvan
  'göl', 'nehir', 'dağ', 'tepe', 'orman', 'yaprak', 'dal', 'kök', 'toprak', 'taş', 'kum', 'gül', 'lale', 'papatya',
  'kedi', 'köpek', 'kuş', 'balık', 'at', 'inek', 'koyun', 'keçi', 'tavuk', 'horoz', 'arı', 'karınca', 'kelebek',
  'tilki', 'ayı', 'kurt', 'aslan', 'zürafa', 'böcek', 'fil', 'fare', 'tavşan', 'kaplumbağa', 'yunus',
  // renk ve sayı
  'kırmızı', 'mavi', 'yeşil', 'sarı', 'mor', 'beyaz', 'siyah', 'turuncu', 'gri', 'pembe', 'bej',
  'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz', 'on', 'yüz', 'bin',
  // sıfat
  'mutlu', 'üzgün', 'güzel', 'büyük', 'küçük', 'uzun', 'kısa', 'sıcak', 'soğuk', 'yeni', 'eski', 'hızlı', 'yavaş',
  'ılık', 'kolay', 'zor', 'doğru', 'tatlı', 'acı', 'ekşi',
  // vücut
  'el', 'ayak', 'göz', 'kulak', 'burun', 'ağız', 'diş', 'saç', 'parmak', 'kalp', 'omuz', 'diz',
  // soyut
  'dünya', 'insan', 'hayat', 'zaman', 'sevgi', 'umut', 'şiir', 'masal', 'rüya', 'söz', 'örnek', 'ödül', 'hediye',
  'müjde', 'mesaj', 'jeton', 'jilet', 'ajanda', 'vazo', 'kova', 'vagon', 'değer', 'sağlık', 'eğlence', 'öykü',
  'yoğun', 'ışıklı', 'ıhlamur', 'gözlem', 'çözüm', 'düşünce', 'güç', 'ilaç', 'süre', 'fikir', 'haber', 'jüri',
].filter((w) => !(MEASURE_WORDS as readonly string[]).includes(w));

export type CollectMode = 'letter' | 'word';

/** 0 ile 1 arası sayı üreten tohumlu üreteç (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Oturumun yazdırılacak sırası. Harf: her tur 29 harfin karışık sırası. Kelime: listenin karışık sırası. */
export function prompts(mode: CollectMode, rand: () => number): string[] {
  if (mode === 'word') return shuffled(COLLECT_WORDS, rand);
  return Array.from({ length: LETTER_ROUNDS }, () => shuffled(LETTERS, rand)).flat();
}

/** Kaydedilen örneğin dosya içeriği. ink_test.py ile aynı biçim (lang, expected, strokes) ve ek bilgi. */
export type CollectSample = {
  lang: 'tr';
  expected: string;
  strokes: Stroke[];
  mode: CollectMode;
  day: string; // YYYY-MM-DD, bölme bu alana göre yapılır
  session: string;
  index: number;
  candidates: string[]; // Windows Ink'in o anki adayları (bilgi için)
  meta: Record<string, number | string>;
};

export class Collect {
  readonly queue: string[];
  readonly samples: CollectSample[] = [];
  private pos = 0;
  private nextIndex = 1;

  constructor(
    readonly mode: CollectMode,
    readonly day: string,
    readonly session: string,
    rand: () => number,
  ) {
    this.queue = prompts(mode, rand);
  }

  /** samples/air/ altındaki klasör. */
  get dir(): string {
    return `collect/${this.day}/${this.session}-${this.mode}`;
  }

  get current(): string | null {
    return this.queue[this.pos] ?? null;
  }

  get done(): boolean {
    return this.current === null;
  }

  get progress(): string {
    return `${this.pos}/${this.queue.length}`;
  }

  /** Kesinleşen yazı şimdiki istemin örneği olur; kaydedilecek örneği döndürür. */
  commit(candidates: string[], strokes: Stroke[], meta: CollectSample['meta'] = {}): CollectSample | null {
    const expected = this.current;
    if (expected === null || strokes.length === 0) return null;
    const s: CollectSample = {
      lang: 'tr',
      expected,
      strokes: strokes.map((k) => ({ points: k.points.map((p) => ({ ...p })) })),
      mode: this.mode,
      day: this.day,
      session: this.session,
      index: this.nextIndex++,
      candidates: [...candidates],
      meta: { ...meta },
    };
    this.samples.push(s);
    this.pos++;
    return s;
  }

  skip() {
    if (!this.done) this.pos++;
  }

  /** Son örneği geri alır: istemi yeniden yazılmak üzere sıranın şimdiki yerine koyar; silinecek örneği döndürür. */
  undo(): CollectSample | null {
    const s = this.samples.pop();
    if (!s) return null;
    this.queue.splice(this.pos, 0, s.expected);
    return s;
  }
}

/** Örneğin dosya adı: sıra no, istem. Dosya sisteminde sorun çıkarmayan karakterler. */
export function sampleFile(s: Pick<CollectSample, 'index' | 'expected'>): string {
  return `${String(s.index).padStart(3, '0')}-${s.expected}.json`;
}

/** Sunucuya gelen yol parçalarının denetimi (klasör dışına yazmayı engeller). */
export const DIR_RE = /^collect\/\d{4}-\d{2}-\d{2}\/[\w-]+$/;
export const FILE_RE = /^\d{3}-[a-zçğıöşü]+\.json$/;

/** Yerel saatle gün ve oturum adı. */
export function dayAndSession(d: Date): { day: string; session: string } {
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    day: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    session: `${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`,
  };
}
