// Katmanlar arasında dolaşan veri tipleri (PLAN.md, Mimari bölümü).

export type Point = { x: number; y: number };

export type Handedness = 'left' | 'right';

/** Ekran uzayında eksenlere paralel dikdörtgen, piksel. */
export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Bir karede bir elin 21 noktası.
 * Noktalar piksel cinsinden ve aynalanmış (ekranda görünen) uzaydadır:
 * sağ elini sağa götürünce x büyür. hand: kullanıcının gerçek eli.
 * t: saniye.
 */
export type HandFrame = { t: number; hand: Handedness; score: number; points: Point[] };

/** Bir karede görülen bütün eller. */
export type FrameRecord = { t: number; hands: HandFrame[] };

/** tests/fixtures altındaki el kaydı. */
export type HandRecording = {
  source: string;
  width: number;
  height: number;
  mirrored: true;
  frames: FrameRecord[];
};

/**
 * Durum makinesinin çıktısı. at: iki parmak ucunun ortası, 1€ ile yumuşatılmış. t: saniye.
 * ratio: o karedeki ham pinch oranı; el kaybolunca biten tutmada yok.
 */
export type GestureEvent = {
  type: 'pinchStart' | 'pinchMove' | 'pinchEnd';
  hand: Handedness;
  at: Point;
  t: number;
  ratio?: number;
};

/**
 * L kadrajı olayları. rect: iki L köşesinin gerdiği dikdörtgen, 1€ ile yumuşatılmış.
 * frameEnd'deki rect son geçerli kadrajdır. t: saniye.
 */
export type FrameEvent = {
  type: 'frameStart' | 'frameMove' | 'frameEnd';
  rect: Rect;
  t: number;
};

/** Kalemin indiği andan kalktığı ana kadarki noktalar. t: milisaniye. */
export type Stroke = { points: { x: number; y: number; t: number }[] };

/** POST /recognize gövdesi. */
export type RecognizeRequest = { lang: 'tr'; strokes: Stroke[] };

/** Faz 0'da kaydedilen örnek: istek + beklenen kelime. */
export type InkSample = RecognizeRequest & { expected: string };
