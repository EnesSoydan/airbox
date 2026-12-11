// L pozu sinyalleri. Saf TypeScript.
// Nokta numaraları: 0 bilek, 2 başparmak kökü (MCP), 4 başparmak ucu, 5 işaret kökü,
// 6 işaret orta eklem (PIP), 8 işaret ucu, 9 orta parmak kökü.

import type { FrameParams } from '../config';
import type { Point } from '../types';
import { dist, fingerOpenness, mid } from './pinch';

/** İşaret parmağının açıklığı: uç-bilek / orta eklem-bilek. Düzken ~1,3, kıvrıkken <1. */
export const indexExtension = (p: Point[]): number => dist(p[8], p[0]) / dist(p[6], p[0]);

/** Başparmağın açıklığı: başparmak ucu-işaret kökü / el boyu. Başparmak avuca yapışıkken küçük. */
export const thumbSpread = (p: Point[]): number => dist(p[4], p[5]) / dist(p[0], p[9]);

/** Başparmak (2→4) ile işaret parmağı (5→8) yönleri arasındaki açı, derece. */
export function thumbIndexAngle(p: Point[]): number {
  const ax = p[4].x - p[2].x, ay = p[4].y - p[2].y;
  const bx = p[8].x - p[5].x, by = p[8].y - p[5].y;
  const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/** L'nin köşesi: başparmak kökü ile işaret kökünün ortası. */
export const lCorner = (p: Point[]): Point => mid(p[2], p[5]);

export type PoseSignals = { index: number; others: number; thumb: number; angle: number };

export function poseSignals(p: Point[]): PoseSignals {
  return { index: indexExtension(p), others: fingerOpenness(p), thumb: thumbSpread(p), angle: thumbIndexAngle(p) };
}

/** Bu karede el L pozunda mı (dört şart birlikte). */
export function isLPose(s: PoseSignals, f: FrameParams): boolean {
  return (
    s.index > f.indexExtMin &&
    s.others < f.othersOpennessMax &&
    s.thumb > f.thumbSpreadMin &&
    s.angle >= f.angleMinDeg &&
    s.angle <= f.angleMaxDeg
  );
}
