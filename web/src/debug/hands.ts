// Faz 1 sayfası: kamera veya video, el iskeleti, FPS, kayıt.

import { computeFpsStats } from '../capture/fpsStats';
import { runVideoFile, startCamera } from '../capture/source';
import { config } from '../config';
import { HandTracker } from '../tracking/handTracker';
import type { FrameRecord, HandRecording } from '../types';
import { drawHands } from './drawHands';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const canvas = $<HTMLCanvasElement>('overlay');
const ctx = canvas.getContext('2d')!;
const status = (s: string) => ($('status').textContent = s);

/** Canlı kamera kaydında tutulan en uzun süre (saniye); bellek şişmesin. */
const MAX_CAMERA_SEC = 60;

let tracker: HandTracker;
let stopCamera: (() => void) | null = null;
let frames: FrameRecord[] = [];
let source = '';
const times: number[] = [];
const modelMs: number[] = [];

// Kameranın kendisi kaç kare veriyor? İşlenen FPS'ten ayrı ölçülür;
// ikisi farklıysa darboğaz model, aynıysa kamera.
const camTimes: number[] = [];
function countCameraFrames(_now: number, meta: VideoFrameCallbackMetadata) {
  if (!stopCamera) return;
  camTimes.push(meta.mediaTime);
  while (camTimes.length > 120) camTimes.shift();
  const s = computeFpsStats(camTimes, config.fps.windowSec, config.fps.dropFactor);
  $('camFps').textContent = s ? s.fps.toFixed(1) : '–';
  video.requestVideoFrameCallback(countCameraFrames);
}

function onFrame(v: HTMLVideoElement, t: number) {
  const hands = tracker.detect(v, t);
  if (!hands) return;
  if (canvas.width !== v.videoWidth) {
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
  }
  drawHands(ctx, hands, $<HTMLInputElement>('nums').checked);
  frames.push({ t, hands });
  if (stopCamera) while (frames.length && frames[0].t < t - MAX_CAMERA_SEC) frames.shift();

  times.push(t);
  while (times.length > 120) times.shift();
  const s = computeFpsStats(times, config.fps.windowSec, config.fps.dropFactor);
  $('fps').textContent = s ? s.fps.toFixed(1) : '–';
  modelMs.push(tracker.lastMs);
  while (modelMs.length > 30) modelMs.shift();
  const avg = modelMs.reduce((a, b) => a + b, 0) / modelMs.length;
  $('ms').textContent = `${avg.toFixed(1)} ms ort., son ${tracker.lastMs.toFixed(1)} ms (${tracker.delegate})`;
  $('count').textContent = String(hands.length);
  $('time').textContent = `${t.toFixed(2)} s`;
}

async function resetFor(name: string) {
  stopCamera?.();
  stopCamera = null;
  await tracker.reset();
  frames = [];
  times.length = 0;
  camTimes.length = 0;
  modelMs.length = 0;
  source = name;
  $<HTMLButtonElement>('save').disabled = true;
}

$('cam').addEventListener('click', async () => {
  await resetFor('camera');
  status('kamera');
  stopCamera = await startCamera(video, onFrame);
  video.requestVideoFrameCallback(countCameraFrames);
  $<HTMLButtonElement>('save').disabled = false;
});

$('file').addEventListener('click', async () => {
  const url = $<HTMLInputElement>('videoUrl').value.trim();
  await resetFor(url.split('/').pop() ?? url);
  status('video işleniyor…');
  const stats = await runVideoFile(video, url, onFrame, config.video.seekStepSec);
  status(`video bitti: ${stats.frames} kare`);
  $<HTMLButtonElement>('save').disabled = false;
});

$('save').addEventListener('click', async () => {
  const rec: HandRecording = {
    source,
    width: video.videoWidth,
    height: video.videoHeight,
    mirrored: true,
    frames,
  };
  const base = source === 'camera' ? `camera-${new Date().toISOString().replace(/[:.]/g, '-')}` : source.replace(/\.\w+$/, '');
  const res = await fetch(`/__fixture?name=hands-${base}.json`, { method: 'POST', body: JSON.stringify(rec) });
  status(res.ok ? `yazıldı: ${await res.text()} (${frames.length} kare)` : `yazılamadı: ${res.status}`);
});

HandTracker.create().then((t) => {
  tracker = t;
  status(`hazır (${t.delegate})`);
});
