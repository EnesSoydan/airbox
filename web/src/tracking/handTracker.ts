// MediaPipe Hand Landmarker sarmalayıcısı. Dışarıya yalnızca HandFrame verir.

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { config } from '../config';
import type { HandFrame } from '../types';
import { toHandFrames } from './convert';

export class HandTracker {
  private lastTs = -1;
  /** Son karede modelin harcadığı süre (ms). */
  lastMs = 0;

  private constructor(private landmarker: HandLandmarker, readonly delegate: 'GPU' | 'CPU') {}

  static async create(): Promise<HandTracker> {
    const files = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    const opts = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: '/models/hand_landmarker.task', delegate },
      runningMode: 'VIDEO' as const,
      ...config.tracking,
    });
    try {
      return new HandTracker(await HandLandmarker.createFromOptions(files, opts('GPU')), 'GPU');
    } catch (e) {
      console.warn('GPU açılamadı, CPU kullanılıyor', e);
      return new HandTracker(await HandLandmarker.createFromOptions(files, opts('CPU')), 'CPU');
    }
  }

  /** t: saniye. MediaPipe zaman damgasının kesin artmasını ister; aynı kare iki kez gelirse null döner. */
  detect(video: HTMLVideoElement, t: number): HandFrame[] | null {
    const ts = Math.round(t * 1000);
    if (ts <= this.lastTs) return null;
    this.lastTs = ts;
    const t0 = performance.now();
    const result = this.landmarker.detectForVideo(video, ts);
    this.lastMs = performance.now() - t0;
    return toHandFrames(result, video.videoWidth, video.videoHeight, t);
  }

  /** Yeni bir kaynağa geçerken: takip durumu ve zaman sıfırlansın. */
  async reset() {
    this.lastTs = -1;
    await this.landmarker.setOptions({ runningMode: 'IMAGE' });
    await this.landmarker.setOptions({ runningMode: 'VIDEO' });
  }

  close() {
    this.landmarker.close();
  }
}
