// Kaydı uçtan uca oynatır: el kareleri → durum makineleri (pinch, L kadrajı) → sahne.

import { config } from '../src/config';
import { FrameMachine } from '../src/gestures/frameMachine';
import { HandGestures } from '../src/gestures/hands';
import type { Rect } from '../src/scene/geometry';
import { newBox, Scene } from '../src/scene/scene';
import type { FrameEvent, GestureEvent, Handedness, HandRecording, Point } from '../src/types';

export type Snapshot = {
  t: number;
  events: GestureEvent[];
  frameEvents: FrameEvent[];
  scene: Scene;
  /** Her elin tutma noktası (pinch yapmasa da); el görünmüyorsa null. */
  hands: Record<Handedness, Point | null>;
};

export type ReplayOptions = {
  /** Bu saniyeden önceki kareleri atla. O anda hiçbir el tutuyor olmamalı. */
  from?: number;
  /** Sahne bu kutularla başlar. Kural değiştiğinde kaydın bir bölümünü canlıdaki durumdan oynatmak için. */
  boxes?: Rect[];
};

/** Her karede onFrame çağrılır; sahne yerinde güncellenir. */
export function replay(rec: HandRecording, onFrame?: (s: Snapshot) => void, opts: ReplayOptions = {}): Scene {
  const gestures = new HandGestures({ ...config.pinch }, { ...config.oneEuro });
  const framer = new FrameMachine({ ...config.frame }, { ...config.oneEuro });
  const scene = new Scene({ ...config.scene }, { ...config.ink });
  scene.boxes = (opts.boxes ?? []).map((rect, i) => newBox(1000 + i, rect));
  for (const f of rec.frames) {
    if (opts.from !== undefined && f.t < opts.from) continue;
    const frameEvents = framer.update(f);
    const events = gestures.update(f);
    scene.applyFrame(frameEvents);
    scene.apply(events);
    onFrame?.({ t: f.t, events, frameEvents, scene, hands: { left: gestures.left.last.at, right: gestures.right.last.at } });
  }
  return scene;
}
