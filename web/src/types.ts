// Katmanlar arasında dolaşan veri tipleri (PLAN.md, Mimari bölümü).

export type Point = { x: number; y: number };

/** Kalemin indiği andan kalktığı ana kadarki noktalar. t: milisaniye. */
export type Stroke = { points: { x: number; y: number; t: number }[] };

/** POST /recognize gövdesi. */
export type RecognizeRequest = { lang: 'tr'; strokes: Stroke[] };

/** Faz 0'da kaydedilen örnek: istek + beklenen kelime. */
export type InkSample = RecognizeRequest & { expected: string };
