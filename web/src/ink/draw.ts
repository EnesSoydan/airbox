// Fareyle çizilen kelimeyi Stroke[] olarak kaydeder.
// Faz 0'da Windows Ink testinin girdisi; aynı format Faz 5'te servise gidecek.

import type { InkSample, Stroke } from '../types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('pad');
const ctx = canvas.getContext('2d')!;

const strokes: Stroke[] = [];
let current: Stroke | null = null;

canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  current = { points: [] };
  strokes.push(current);
  addPoint(e);
});

canvas.addEventListener('pointermove', (e) => {
  if (!current) return;
  // Tarayıcı birden çok hareketi tek olayda birleştirebilir; hepsini al.
  const events = e.getCoalescedEvents?.() ?? [e];
  for (const ev of events) addPoint(ev);
});

const end = () => {
  current = null;
  info();
};
canvas.addEventListener('pointerup', end);
canvas.addEventListener('pointercancel', end);

function addPoint(e: PointerEvent) {
  const r = canvas.getBoundingClientRect();
  const p = {
    x: ((e.clientX - r.left) * canvas.width) / r.width,
    y: ((e.clientY - r.top) * canvas.height) / r.height,
    t: Math.round(e.timeStamp),
  };
  current!.points.push(p);
  redraw();
}

function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#1a1a1a';
  for (const s of strokes) {
    ctx.beginPath();
    s.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    if (s.points.length === 1) ctx.lineTo(s.points[0].x + 0.1, s.points[0].y);
    ctx.stroke();
  }
}

function info() {
  const n = strokes.reduce((a, s) => a + s.points.length, 0);
  $('info').textContent = `${strokes.length} çizgi, ${n} nokta`;
}

$('undo').addEventListener('click', () => {
  strokes.pop();
  redraw();
  info();
});

$('clear').addEventListener('click', () => {
  strokes.length = 0;
  redraw();
  info();
});

$('save').addEventListener('click', () => {
  const expected = $<HTMLInputElement>('word').value.trim();
  if (!expected || !strokes.length) return;
  const sample: InkSample = { lang: 'tr', expected, strokes };
  const blob = new Blob([JSON.stringify(sample)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${expected}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});
