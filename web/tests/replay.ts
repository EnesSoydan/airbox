// Kaydı uçtan uca oynatır: el kareleri → durum makinesi → sahne.

import { config } from '../src/config';
import { HandGestures } from '../src/gestures/hands';
import type { Rect } from '../src/scene/geometry';
import { Scene } from '../src/scene/scene';
import type { GestureEvent, HandRecording } from '../src/types';

export type Snapshot = { t: number; events: GestureEvent[]; scene: Scene };

export type ReplayOptions = {
  /** Bu saniyeden önceki kareleri atla. O anda hiçbir el tutuyor olmamalı. */
  from?: number;
  /** Sahne bu kutularla başlar. Kural değiştiğinde kaydın bir bölümünü canlıdaki durumdan oynatmak için. */
  boxes?: Rect[];
};

/** Her karede onFrame çağrılır; sahne yerinde güncellenir. */
export function replay(rec: HandRecording, onFrame?: (s: Snapshot) => void, opts: ReplayOptions = {}): Scene {
  const gestures = new HandGestures({ ...config.pinch }, { ...config.oneEuro });
  const scene = new Scene({ ...config.scene });
  scene.boxes = (opts.boxes ?? []).map((rect, i) => ({ id: 1000 + i, rect: { ...rect } }));
  for (const f of rec.frames) {
    if (opts.from !== undefined && f.t < opts.from) continue;
    const events = gestures.update(f);
    scene.apply(events);
    onFrame?.({ t: f.t, events, scene });
  }
  return scene;
}
