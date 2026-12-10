// Testler için kayıt yükleme yardımcıları.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { HandFrame, Handedness, HandRecording } from '../src/types';

export function loadRecording(name = 'hands-WIN_20261210_01_12_34_Pro.json'): HandRecording {
  return JSON.parse(readFileSync(resolve(__dirname, 'fixtures', name), 'utf-8'));
}

/** t'ye en yakın karedeki el. */
export function handAt(rec: HandRecording, hand: Handedness, t: number): HandFrame {
  const f = rec.frames.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const h = f.hands.find((x) => x.hand === hand);
  if (!h) throw new Error(`${hand} el t=${f.t} karesinde yok`);
  return h;
}
