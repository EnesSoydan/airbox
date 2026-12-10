// Kameranın gerçek FPS'ini ölçen sayfa.
// İstenen değere değil, kare zaman damgalarına bakar.

import { config } from '../config';
import { computeFpsStats } from './fpsStats';

// lib.dom bu alanları henüz tanımıyor (Image Capture spesifikasyonu).
type Range = { min: number; max: number; step?: number };
type ExtCaps = MediaTrackCapabilities & {
  exposureMode?: string[];
  exposureTime?: Range; // 100 mikrosaniye birimi
  exposureCompensation?: Range;
  brightness?: Range;
};
type ExtSettings = MediaTrackSettings & {
  exposureMode?: string;
  exposureTime?: number;
  exposureCompensation?: number;
  brightness?: number;
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');

let stream: MediaStream | null = null;
let track: MediaStreamTrack | null = null;
let times: number[] = [];
let lastMediaTime = -1;
let lastStats: ReturnType<typeof computeFpsStats> = null;

$('start').addEventListener('click', start);
$('save').addEventListener('click', saveRow);
$('copy').addEventListener('click', copyMarkdown);

async function start() {
  stream?.getTracks().forEach((t) => t.stop());
  const [w, h] = $<HTMLSelectElement>('res').value.split('x').map(Number);
  const fps = Number($<HTMLSelectElement>('fpsReq').value);

  stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: fps } },
    audio: false,
  });
  track = stream.getVideoTracks()[0];
  video.srcObject = stream;
  times = [];
  lastMediaTime = -1;
  showSettings();
  buildExposureControls();
  video.requestVideoFrameCallback(onFrame);
}

function onFrame(_now: number, meta: VideoFrameCallbackMetadata) {
  // Aynı kare iki kez gelirse sayma.
  if (meta.mediaTime !== lastMediaTime) {
    lastMediaTime = meta.mediaTime;
    times.push(meta.mediaTime);
    const cutoff = meta.mediaTime - config.fps.windowSec * 2;
    while (times.length && times[0] < cutoff) times.shift();
  }
  video.requestVideoFrameCallback(onFrame);
}

// Ekranı saniyede 4 kez güncelle; her karede DOM'a yazmak ölçümü bozmasın.
setInterval(() => {
  lastStats = computeFpsStats(times, config.fps.windowSec, config.fps.dropFactor);
  if (!lastStats) return;
  const fpsEl = $('fps');
  fpsEl.textContent = lastStats.fps.toFixed(1);
  fpsEl.className = lastStats.fps >= config.fps.target ? 'ok' : 'bad';
  $('mean').textContent = `${lastStats.meanMs.toFixed(1)} ms`;
  $('p95').textContent = `${lastStats.p95Ms.toFixed(1)} ms`;
  $('max').textContent = `${lastStats.maxMs.toFixed(1)} ms`;
  $('drops').textContent = String(lastStats.drops);
  $('realRes').textContent = `${video.videoWidth}×${video.videoHeight}`;
}, 250);

function showSettings() {
  if (!track) return;
  $('settings').textContent = 'getSettings()\n' + JSON.stringify(track.getSettings(), null, 2);
  $('caps').textContent = 'getCapabilities()\n' + JSON.stringify(track.getCapabilities?.() ?? {}, null, 2);
}

function exposureSummary(): string {
  const s = (track?.getSettings() ?? {}) as ExtSettings;
  const parts = [s.exposureMode ?? '?'];
  // Otomatik modda kamera güncel süreyi bildirmiyor; bayat değeri yazma.
  if (s.exposureMode === 'manual' && s.exposureTime !== undefined) parts.push(`${(s.exposureTime / 10).toFixed(1)} ms`);
  return parts.join(' ');
}

async function apply(c: Record<string, unknown>) {
  if (!track) return;
  try {
    await track.applyConstraints({ advanced: [c as MediaTrackConstraintSet] });
  } catch (e) {
    console.warn('applyConstraints reddedildi', c, e);
  }
  times = []; // yeni ayarla ölçüm sıfırdan başlasın
  showSettings();
  // Kaydırıcı modu "manual" yapmış olabilir; kontrolleri kameranın gerçek durumuyla yenile.
  buildExposureControls();
}

function buildExposureControls() {
  const box = $('exposure');
  box.innerHTML = '';
  if (!track) return;
  const caps = (track.getCapabilities?.() ?? {}) as ExtCaps;
  const cur = track.getSettings() as ExtSettings;

  if (caps.exposureMode?.length) {
    const sel = document.createElement('select');
    for (const m of caps.exposureMode) sel.add(new Option(m, m, false, m === cur.exposureMode));
    sel.onchange = () => apply({ exposureMode: sel.value });
    box.append(row('Pozlama modu', sel));
  }
  if (caps.exposureTime) {
    box.append(slider('Pozlama süresi', caps.exposureTime, cur.exposureTime, (v) => `${(v / 10).toFixed(1)} ms`,
      (v) => apply({ exposureMode: 'manual', exposureTime: v })));
  }
  if (caps.exposureCompensation) {
    box.append(slider('Pozlama telafisi', caps.exposureCompensation, cur.exposureCompensation, (v) => v.toFixed(2),
      (v) => apply({ exposureCompensation: v })));
  }
  if (caps.brightness) {
    box.append(slider('Parlaklık', caps.brightness, cur.brightness, (v) => v.toFixed(0),
      (v) => apply({ brightness: v })));
  }
  if (!box.childElementCount) {
    box.textContent = 'Bu kamera tarayıcıya pozlama ayarı açmıyor. Kameranın kendi uygulamasından dene.';
  }
}

function row(label: string, ...els: HTMLElement[]) {
  const d = document.createElement('div');
  d.className = 'row';
  d.append(label, ...els);
  return d;
}

function slider(label: string, r: Range, value: number | undefined, fmt: (v: number) => string, onSet: (v: number) => void) {
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(r.min);
  input.max = String(r.max);
  input.step = String(r.step ?? 1);
  input.value = String(value ?? r.min);
  const out = document.createElement('span');
  out.textContent = fmt(Number(input.value));
  input.oninput = () => (out.textContent = fmt(Number(input.value)));
  input.onchange = () => onSet(Number(input.value));
  return row(label, input, out);
}

type LogRow = { label: string; res: string; fps: string; mean: string; max: string; exposure: string };
const log: LogRow[] = [];

function saveRow() {
  if (!lastStats) return;
  const r: LogRow = {
    label: $<HTMLInputElement>('label').value || '(adsız)',
    res: `${video.videoWidth}×${video.videoHeight}`,
    fps: lastStats.fps.toFixed(1),
    mean: lastStats.meanMs.toFixed(1),
    max: lastStats.maxMs.toFixed(1),
    exposure: exposureSummary(),
  };
  log.push(r);
  const tr = document.createElement('tr');
  for (const v of Object.values(r)) {
    const td = document.createElement('td');
    td.textContent = v;
    tr.append(td);
  }
  $('log').append(tr);
}

async function copyMarkdown() {
  if (!log.length) {
    alert('Tablo boş. Her ışık koşulunda önce koşulu yazıp "Kaydet"e bas, sonra kopyala.');
    return;
  }
  const lines = [
    '| Koşul | Çözünürlük | FPS | Ort. ms | En kötü ms | Pozlama |',
    '|---|---|---|---|---|---|',
    ...log.map((r) => `| ${r.label} | ${r.res} | ${r.fps} | ${r.mean} | ${r.max} | ${r.exposure} |`),
  ];
  await navigator.clipboard.writeText(lines.join('\n'));
}
