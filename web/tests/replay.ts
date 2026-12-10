// Kaydı uçtan uca oynatır: el kareleri → durum makinesi → sahne.

import { config } from '../src/config';
import { HandGestures } from '../src/gestures/hands';
import { Scene } from '../src/scene/scene';
import type { GestureEvent, HandRecording } from '../src/types';

export type Snapshot = { t: number; events: GestureEvent[]; scene: Scene };

/** Her karede onFrame çağrılır; sahne yerinde güncellenir. */
export function replay(rec: HandRecording, onFrame?: (s: Snapshot) => void): Scene {
  const gestures = new HandGestures({ ...config.pinch }, { ...config.oneEuro });
  const scene = new Scene({ ...config.scene });
  for (const f of rec.frames) {
    const events = gestures.update(f);
    scene.apply(events);
    onFrame?.({ t: f.t, events, scene });
  }
  return scene;
}
