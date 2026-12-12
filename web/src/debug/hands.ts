// El takibi sayfası: kamera veya video, el iskeleti, FPS, kayıt (Faz 1),
// pinch sinyalleri, durum makinesi ve eşik kaydırıcıları (Faz 2), kutular (Faz 3a), L kadrajı (Faz 3b).

import { computeFpsStats } from '../capture/fpsStats';
import { runVideoFile, startCamera } from '../capture/source';
import { config, type FrameParams, type InkParams, type OneEuroParams, type PinchParams, type RecognizeParams } from '../config';
import { Collect, dayAndSession, sampleFile, type CollectMode } from '../recognize/collect';
import { Measure } from '../recognize/measure';
import { trLower } from '../recognize/metrics';
import { Recognition, type RecognizeAction } from '../recognize/session';
import { FrameMachine } from '../gestures/frameMachine';
import { HandGestures } from '../gestures/hands';
import { Scene } from '../scene/scene';
import { renderBoxes } from './renderBoxes';
import { drawInk } from './renderInk';
import { HandTracker } from '../tracking/handTracker';
import type { FrameEvent, FrameRecord, GestureEvent, HandRecording } from '../types';
import { drawFrame, drawHands, drawPinchPoint } from './drawHands';
import { SignalChart } from './signalChart';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const video = $<HTMLVideoElement>('video');
const canvas = $<HTMLCanvasElement>('overlay');
const ctx = canvas.getContext('2d')!;
const status = (s: string) => ($('status').textContent = s);

/** Kamera kaydının en uzun süresi (saniye); bellek şişmesin. Dolunca kayıt durur, baştan kırpılmaz. */
const MAX_CAMERA_SEC = 180;

let tracker: HandTracker;
let stopCamera: (() => void) | null = null;
/**
 * Kamerada kayıt yalnızca "Kaydı başlat" ile başlar ve o anda sahne sıfırlanır.
 * Böylece kayıt boş sahneden tekrar oynatıldığında canlıda görülenle aynı sonucu verir.
 */
let recording = false;
let recordStart = 0;
let frames: FrameRecord[] = [];
let source = '';
const times: number[] = [];
const modelMs: number[] = [];

// Kaydırıcılar bu kopyaları değiştirir; makineler aynı nesneleri okuduğu için anında etkiler.
// config.ts'e yazılmaz: beğendiğin değerleri "Değerleri kopyala" ile alıp config.ts'e taşı.
const pinchParams: PinchParams = { ...config.pinch };
const euroParams: OneEuroParams = { ...config.oneEuro };
const frameParams: FrameParams = { ...config.frame };
const inkParams: InkParams = { ...config.ink };
const recogParams: RecognizeParams = { ...config.recognize };
let recog = new Recognition(recogParams);
/** Uçuştaki tanıma istekleri: seq → iptal. */
const inflight = new Map<number, AbortController>();
let gestures = new HandGestures(pinchParams, euroParams);
let framer = new FrameMachine(frameParams, euroParams);
let scene = new Scene({ ...config.scene }, inkParams);
const charts = {
  left: new SignalChart($<HTMLCanvasElement>('chartLeft'), 'SOL'),
  right: new SignalChart($<HTMLCanvasElement>('chartRight'), 'SAĞ'),
};
const eventLog: string[] = [];

// Faz 5: tanıma servisine istek (Vite /recognize'ı server/app.py'ye yönlendirir).
function runRecognize(actions: RecognizeAction[]) {
  for (const a of actions) {
    if (a.type === 'cancel') {
      inflight.get(a.seq)?.abort();
      inflight.delete(a.seq);
    } else if (a.type === 'commit') {
      eventLog.unshift(`kesinleşti: "${a.text}"  (adaylar: ${a.candidates.slice(0, 3).join(', ')})`);
      if (measure && !measure.done) onMeasureCommit(a.boxId, a.candidates, a.strokes);
      else if (collect && !collect.done) void onCollectCommit(a.boxId, a.candidates, a.strokes);
    } else {
      const ctl = new AbortController();
      inflight.set(a.seq, ctl);
      const mine = recog; // sıfırlanırsa eski cevap yeni oturuma gitmesin
      fetch('/recognize', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lang: 'tr', strokes: a.strokes }),
        signal: ctl.signal,
      })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((res: { candidates: string[]; ms: number }) => {
          mine.onResult(a.boxId, a.seq, res.candidates);
          $('recog').textContent = `${res.ms.toFixed(0)} ms: ${res.candidates.slice(0, 3).join(', ') || '(aday yok)'}`;
        })
        .catch((e: Error) => {
          if (e.name !== 'AbortError') $('recog').textContent = `servis hatası: ${e.message} (server/app.py çalışıyor mu?)`;
        })
        .finally(() => inflight.delete(a.seq));
    }
  }
}

function logEvents(events: GestureEvent[], frameEvents: FrameEvent[]) {
  for (const e of frameEvents) {
    if (e.type === 'frameStart') eventLog.unshift(`${e.t.toFixed(2)} s  L kadrajı başladı`);
    if (e.type === 'frameEnd') eventLog.unshift(`${e.t.toFixed(2)} s  L kadrajı bitti`);
  }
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
  if (!stopCamera) frames.push({ t, hands }); // video: her kare
  else if (recording) {
    if (frames.length === 0) recordStart = t;
    frames.push({ t, hands });
    $('rec').textContent = `Kaydı durdur (${(t - recordStart).toFixed(0)} sn)`;
    if (t - recordStart > MAX_CAMERA_SEC) stopRecording('süre doldu');
  }

  const frameEvents = framer.update({ t, hands });
  const events = gestures.update({ t, hands });
  logEvents(events, frameEvents);
  scene.applyFrame(frameEvents);
  scene.apply(events);
  recog.commitEmpty = !!collect && !collect.done;
  runRecognize(recog.update(t, scene, { left: gestures.left.last.at, right: gestures.right.last.at }));
  $('events').textContent = eventLog.slice(0, 8).join('\n');
  drawInk(ctx, scene, inkParams.resampleStepPx, inkParams.lineWidthPx);
  drawFrame(ctx, framer, t, frameParams.stableSec);
  $('lsig').textContent = (['left', 'right'] as const)
    .map((h) => {
      const x = framer.hands[h];
      const s = x.signals;
      const name = h === 'left' ? 'sol' : 'sağ';
      if (!s) return `${name} –`;
      return `${name}${x.inL ? ' L' : ''} işaret ${s.index.toFixed(2)} öteki ${s.others.toFixed(2)} başp ${s.thumb.toFixed(2)} ${s.angle.toFixed(0)}°`;
    })
    .join('  |  ') + `  (${framer.state})`;
  const hovers = [];
  for (const m of [gestures.left, gestures.right]) {
    if (m.last.at) drawPinchPoint(ctx, m.last.at, m.state === 'pinching');
    hovers.push(m.state === 'hover' ? m.last.at : null);
    charts[m.hand].push(m.last);
    charts[m.hand].draw(pinchParams);
  }
  renderBoxes($('boxes'), scene, hovers, v.videoWidth, v.videoHeight, config.scene.moveStripPx, config.scene.edgeGrabPx, inkParams.buttonPx, config.scene.candidatePx, (id) => recog.preview(id));
  times.push(t);
  while (times.length > 120) times.shift();
  const s = computeFpsStats(times, config.fps.windowSec, config.fps.dropFactor);
  $('fps').textContent = s ? s.fps.toFixed(1) : '–';
  if (s) lastFps = s.fps;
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
  framer = new FrameMachine(frameParams, euroParams);
  recog = new Recognition(recogParams);
  for (const c of inflight.values()) c.abort();
  inflight.clear();
  scene = new Scene({ ...config.scene }, inkParams);
  $('boxes').replaceChildren();
  charts.left.clear();
  charts.right.clear();
  eventLog.length = 0;
  source = name;
  recording = false;
  $('rec').textContent = 'Kaydı başlat';
  $<HTMLButtonElement>('rec').disabled = true;
  $<HTMLButtonElement>('save').disabled = true;
}

function stopRecording(why: string) {
  recording = false;
  $('rec').textContent = 'Kaydı başlat';
  status(`kayıt durdu (${why}): ${frames.length} kare`);
}

$('cam').addEventListener('click', async () => {
  await resetFor('camera');
  status('kamera');
  stopCamera = await startCamera(video, onFrame);
  video.requestVideoFrameCallback(countCameraFrames);
  $<HTMLButtonElement>('rec').disabled = false;
});

$('rec').addEventListener('click', () => {
  if (recording) return stopRecording('elle');
  // Sahneyi ve durum makinelerini sıfırla: kayıt boş sahneden başlasın.
  gestures = new HandGestures(pinchParams, euroParams);
  framer = new FrameMachine(frameParams, euroParams);
  recog = new Recognition(recogParams);
  for (const c of inflight.values()) c.abort();
  inflight.clear();
  scene = new Scene({ ...config.scene }, inkParams);
  frames = [];
  recording = true;
  status('kaydediliyor (sahne sıfırlandı)');
  $('rec').textContent = 'Kaydı durdur (0 sn)';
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
  if (recording) stopRecording('kaydedildi');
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

// Faz 5 ölçümü: kelimeler sırayla; her kesinleştirme bir deneme. Kutu yazısı her denemeden sonra temizlenir.
let measure: Measure | null = null;
let lastFps = 0;
function showMeasure() {
  const m = measure;
  const word = m?.current ?? (m ? 'bitti' : '–');
  $('mWord').textContent = word;
  $('target').textContent = m && !m.done ? `yaz: ${word}` : '';
  $('mProg').textContent = m ? `${m.trials.length}/${m.words.length}, doğru ${m.summary().top1}` : '';
  $<HTMLButtonElement>('mSkip').disabled = !m || m.done;
  $<HTMLButtonElement>('mUndo').disabled = !m || m.trials.length === 0;
  $<HTMLButtonElement>('mSave').disabled = !m || m.trials.length === 0;
}
function onMeasureCommit(boxId: number, candidates: string[], strokes: import('../types').Stroke[]) {
  const m = measure!;
  const expected = m.current!;
  m.commit(candidates, strokes);
  const ok = trLower(candidates[0] ?? '') === trLower(expected);
  $('mLast').textContent = `${ok ? '✓' : '✗'} ${expected} → ${candidates.slice(0, 3).join(', ') || '(aday yok)'}`;
  const box = scene.box(boxId);
  if (box) Object.assign(box, { text: '', candidates: [], wordStart: 0, chosen: 0 });
  showMeasure();
}
$('mStart').addEventListener('click', () => {
  stopCollect();
  measure = new Measure();
  $('mLast').textContent = '';
  showMeasure();
});
$('mSkip').addEventListener('click', () => {
  measure?.skip();
  showMeasure();
});
$('mUndo').addEventListener('click', () => {
  measure?.undo();
  showMeasure();
});
$('mSave').addEventListener('click', async () => {
  const m = measure!;
  const date = new Date();
  const name = `faz5-${date.toISOString().slice(0, 19).replace(/:/g, '-')}`;
  const notes = [
    `- Kaynak: ${source}, işlenen FPS ≈ ${lastFps.toFixed(1)}`,
    `- Kalem: penDownBelow ${inkParams.penDownBelow}, penUpAbove ${inkParams.penUpAbove}, kazanç ${inkParams.gain}`,
    `- Pinch: startBelow ${pinchParams.startBelow}, endAbove ${pinchParams.endAbove}`,
    `- Tanıyıcı: Windows Ink (tr-TR)`,
  ].join('\n');
  const res = await fetch('/__measure', {
    method: 'POST',
    body: JSON.stringify({ name, markdown: m.report(date.toISOString(), notes), trials: m.trials }),
  });
  status(res.ok ? `ölçüm yazıldı: ${await res.text()}` : `ölçüm yazılamadı: ${res.status}`);
});

// Faz 6 veri toplama: harf ya da kelime gösterilir, her kesinleştirme hemen samples/air/collect/ altına yazılır.
let collect: Collect | null = null;
function clearBox(boxId: number) {
  const box = scene.box(boxId);
  if (box) Object.assign(box, { text: '', candidates: [], wordStart: 0, chosen: 0 });
}
function showCollect() {
  const c = collect;
  const word = c?.current ?? (c ? 'bitti' : '–');
  $('cWord').textContent = word;
  if (!measure || measure.done) $('target').textContent = c && !c.done ? `yaz: ${word}` : '';
  $('cProg').textContent = c ? `${c.progress} (${c.samples.length} örnek)` : '';
  $<HTMLButtonElement>('cSkip').disabled = !c || c.done;
  $<HTMLButtonElement>('cUndo').disabled = !c || c.samples.length === 0;
  $<HTMLButtonElement>('cStop').disabled = !c;
}
async function showCollectStats() {
  const res = await fetch('/__collect/stats').catch(() => null);
  if (!res?.ok) return;
  const days = (await res.json()) as Record<string, { letter: number; word: number }>;
  const rows = Object.entries(days).sort(([a], [b]) => a.localeCompare(b));
  $('cStats').textContent = rows.length
    ? `Toplanan (${rows.length} gün): ` + rows.map(([d, n]) => `${d}: ${n.letter} harf, ${n.word} kelime`).join(' · ')
    : 'Henüz toplanan örnek yok.';
}
async function postCollect(path: '' | '/delete', body: object) {
  const res = await fetch(`/__collect${path}`, { method: 'POST', body: JSON.stringify(body) }).catch(() => null);
  if (!res?.ok) status(`örnek ${path ? 'silinemedi' : 'yazılamadı'}: ${res?.status ?? 'bağlantı yok'}`);
  void showCollectStats();
}
async function onCollectCommit(boxId: number, candidates: string[], strokes: import('../types').Stroke[]) {
  const c = collect!;
  const meta = { fps: Math.round(lastFps * 10) / 10, source, penDownBelow: inkParams.penDownBelow, penUpAbove: inkParams.penUpAbove };
  const s = c.commit(candidates, strokes, meta);
  clearBox(boxId);
  showCollect();
  if (!s) return;
  $('cLast').textContent = `kaydedildi: ${s.expected} (${s.strokes.length} çizgi) · Windows Ink: ${candidates.slice(0, 3).join(', ') || '(aday yok)'}`;
  await postCollect('', { dir: c.dir, file: sampleFile(s), sample: s });
}
function startCollect(mode: CollectMode) {
  measure = null;
  showMeasure();
  const { day, session } = dayAndSession(new Date());
  collect = new Collect(mode, day, session, Math.random);
  $('cLast').textContent = '';
  showCollect();
}
function stopCollect() {
  collect = null;
  showCollect();
}
$('cLetters').addEventListener('click', () => startCollect('letter'));
$('cWords').addEventListener('click', () => startCollect('word'));
$('cSkip').addEventListener('click', () => {
  collect?.skip();
  showCollect();
});
$('cUndo').addEventListener('click', () => {
  const c = collect;
  const s = c?.undo();
  if (c && s) {
    $('cLast').textContent = `silindi: ${s.expected}`;
    void postCollect('/delete', { dir: c.dir, file: sampleFile(s) });
  }
  showCollect();
});
$('cStop').addEventListener('click', stopCollect);
void showCollectStats();

// Eşik kaydırıcıları. [nesne, anahtar, en az, en çok, adım]
type Knob = [PinchParams | OneEuroParams | FrameParams | InkParams, string, number, number, number];
const knobs: Knob[] = [
  [pinchParams, 'startBelow', 0.05, 0.6, 0.01],
  [pinchParams, 'endAbove', 0.1, 1.0, 0.01],
  [pinchParams, 'minOpenness', 0.8, 1.5, 0.01],
  [pinchParams, 'startFrames', 1, 5, 1],
  [pinchParams, 'lostGraceFrames', 0, 6, 1],
  [euroParams, 'minCutoff', 0.1, 5, 0.1],
  [euroParams, 'beta', 0, 0.1, 0.001],
  [frameParams, 'indexExtMin', 1, 1.6, 0.01],
  [frameParams, 'othersOpennessMax', 0.5, 1.1, 0.01],
  [frameParams, 'thumbSpreadMin', 0.3, 1.2, 0.01],
  [frameParams, 'stableSec', 0, 1.5, 0.05],
  [frameParams, 'stablePx', 10, 120, 5],
  [inkParams, 'gain', 1, 3, 0.1],
  [inkParams, 'penDownBelow', 0.1, 0.3, 0.01],
  [inkParams, 'penUpAbove', 0.15, 0.4, 0.01],
  [inkParams, 'lineWidthPx', 2, 16, 1],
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
  navigator.clipboard.writeText(JSON.stringify({ pinch: pinchParams, oneEuro: euroParams, frame: frameParams, ink: inkParams }, null, 2)),
);

fetch('/recognize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"lang":"tr","strokes":[]}' })
  .then((r) => ($('recog').textContent = r.ok ? 'servis hazır' : `servis yok (HTTP ${r.status})`))
  .catch(() => ($('recog').textContent = 'servis yok'));

HandTracker.create().then((t) => {
  tracker = t;
  status(`hazır (${t.delegate})`);
});
