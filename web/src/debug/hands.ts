// El takibi sayfası: kamera veya video, el iskeleti, FPS, kayıt (Faz 1),
// pinch sinyalleri, durum makinesi ve eşik kaydırıcıları (Faz 2).

import { computeFpsStats } from '../capture/fpsStats';
import { runVideoFile, startCamera } from '../capture/source';
import { config, type OneEuroParams, type PinchParams } from '../config';
import { HandGestures } from '../gestures/hands';
import { HandTracker } from '../tracking/handTracker';
import type { FrameRecord, GestureEvent, HandRecording } from '../types';
import { drawHands, drawPinchPoint } from './drawHands';
import { SignalChart } from './signalChart';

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

// Kaydırıcılar bu kopyaları değiştirir; makineler aynı nesneleri okuduğu için anında etkiler.
// config.ts'e yazılmaz: beğendiğin değerleri "Değerleri kopyala" ile alıp config.ts'e taşı.
const pinchParams: PinchParams = { ...config.pinch };
const euroParams: OneEuroParams = { ...config.oneEuro };
let gestures = new HandGestures(pinchParams, euroParams);
const charts = {
  left: new SignalChart($<HTMLCanvasElement>('chartLeft'), 'SOL'),
  right: new SignalChart($<HTMLCanvasElement>('chartRight'), 'SAĞ'),
};
const eventLog: string[] = [];

function logEvents(events: GestureEvent[]) {
  for (const e of events) {
    if (e.type === 'pinchMove') continue;
    const word = e.type === 'pinchStart' ? 'başladı' : 'bitti';
    eventLog.unshift(`${e.t.toFixed(2)} s  ${e.hand === 'left' ? 'sol' : 'sağ'} tutma ${word}`);
  }
  eventLog.length = Math.min(eventLog.length, 8);
  $('events').textContent = eventLog.join('\n');
}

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

  logEvents(gestures.update({ t, hands }));
  for (const m of [gestures.left, gestures.right]) {
    if (m.last.at) drawPinchPoint(ctx, m.last.at, m.state === 'pinching');
    charts[m.hand].push(m.last);
    charts[m.hand].draw(pinchParams);
  }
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
  gestures = new HandGestures(pinchParams, euroParams);
  charts.left.clear();
  charts.right.clear();
  eventLog.length = 0;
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

// Eşik kaydırıcıları. [nesne, anahtar, en az, en çok, adım]
type Knob = [PinchParams | OneEuroParams, string, number, number, number];
const knobs: Knob[] = [
  [pinchParams, 'startBelow', 0.05, 0.6, 0.01],
  [pinchParams, 'endAbove', 0.1, 1.0, 0.01],
  [pinchParams, 'minOpenness', 0.8, 1.5, 0.01],
  [pinchParams, 'startFrames', 1, 5, 1],
  [pinchParams, 'lostGraceFrames', 0, 6, 1],
  [euroParams, 'minCutoff', 0.1, 5, 0.1],
  [euroParams, 'beta', 0, 0.1, 0.001],
];
const panel = $('knobs');
for (const [obj, key, min, max, step] of knobs) {
  const rec = obj as Record<string, number>;
  const row = document.createElement('label');
  row.className = 'row';
  const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value: rec[key] });
  const out = document.createElement('b');
  out.textContent = String(rec[key]);
  input.oninput = () => {
    rec[key] = Number(input.value);
    out.textContent = input.value;
  };
  row.append(`${key} `, input, out);
  panel.append(row);
}
$('copyParams').addEventListener('click', () =>
  navigator.clipboard.writeText(JSON.stringify({ pinch: pinchParams, oneEuro: euroParams }, null, 2)),
);

HandTracker.create().then((t) => {
  tracker = t;
  status(`hazır (${t.delegate})`);
});
