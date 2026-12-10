// MediaPipe çıktısını HandFrame'e çevirir. MediaPipe import etmez; yalnızca şekline bakar.

import type { HandFrame, Handedness } from '../types';

type RawLandmark = { x: number; y: number };
type RawCategory = { categoryName: string; score: number };
export type RawHandResult = { landmarks: RawLandmark[][]; handedness: RawCategory[][] };

/**
 * - Normalize (0-1) koordinatı piksele çevirir; mesafeler en-boy oranından bağımsız olur.
 * - x'i aynalar: ekranda ayna görüntüsü gösteriyoruz, noktalar da ekrandaki yerinde olmalı.
 * - Etiket: modele aynalanmamış görüntü veriyoruz; bu durumda MediaPipe'ın "Left"/"Right"
 *   etiketi kişinin kendi elini gösterir, çevirmeye gerek yok.
 */
export function toHandFrames(raw: RawHandResult, width: number, height: number, t: number): HandFrame[] {
  return raw.landmarks.map((lms, i) => {
    const cat = raw.handedness[i]?.[0];
    const hand: Handedness = cat?.categoryName === 'Left' ? 'left' : 'right';
    return {
      t,
      hand,
      score: round(cat?.score ?? 0, 3),
      points: lms.map((p) => ({ x: round((1 - p.x) * width, 1), y: round(p.y * height, 1) })),
    };
  });
}

function round(v: number, digits: number) {
  const k = 10 ** digits;
  return Math.round(v * k) / k;
}
