// El iskeletini canvas'a çizer. Noktalar zaten aynalanmış piksel uzayında.

import type { FrameMachine } from '../gestures/frameMachine';
import type { HandFrame } from '../types';

/** 21 noktanın bağlantıları: avuç ve beş parmak. */
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], // başparmak
  [0, 5], [5, 6], [6, 7], [7, 8], // işaret
  [5, 9], [9, 10], [10, 11], [11, 12], // orta
  [9, 13], [13, 14], [14, 15], [15, 16], // yüzük
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20], // serçe ve avuç kenarı
];

const COLORS = { left: '#1e88e5', right: '#e53935' } as const;
const TIPS = new Set([4, 8, 12, 16, 20]);

/** Tutma noktası: tutarken dolu daire, gezinirken boş halka. */
export function drawPinchPoint(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, pinching: boolean) {
  ctx.beginPath();
  ctx.arc(at.x, at.y, pinching ? 14 : 10, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2e7d32';
  ctx.fillStyle = 'rgba(46, 125, 50, 0.6)';
  if (pinching) ctx.fill();
  ctx.stroke();
}

export function drawHands(ctx: CanvasRenderingContext2D, hands: HandFrame[], showNumbers: boolean) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const h of hands) {
    const c = COLORS[h.hand];
    ctx.strokeStyle = c;
    ctx.fillStyle = c;
    ctx.lineWidth = 3;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(h.points[a].x, h.points[a].y);
      ctx.lineTo(h.points[b].x, h.points[b].y);
      ctx.stroke();
    }
    h.points.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, TIPS.has(i) ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();
      if (showNumbers) {
        ctx.font = '14px system-ui';
        ctx.fillStyle = '#fff';
        ctx.fillText(String(i), p.x + 6, p.y - 6);
        ctx.fillStyle = c;
      }
    });
    const w = h.points[0];
    ctx.font = 'bold 20px system-ui';
    ctx.fillText(`${h.hand === 'left' ? 'SOL' : 'SAĞ'} ${h.score.toFixed(2)}`, w.x - 30, w.y + 30);
  }
}

/**
 * L kadrajı: her elin L köşesi ve dört sinyali; beklerken kesik çizgili dikdörtgen ve dolan çubuk,
 * kadraj sürerken kalın dikdörtgen.
 */
export function drawFrame(ctx: CanvasRenderingContext2D, m: FrameMachine, t: number, stableSec: number) {
  for (const h of [m.hands.left, m.hands.right]) {
    if (!h.signals || !h.corner) continue;
    const c = h.inL ? '#ff9800' : '#9e9e9e';
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(h.corner.x, h.corner.y, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (m.state === 'idle') return;
  const a = m.hands.left.corner!, b = m.hands.right.corner!;
  const r = m.state === 'framing' && m.rect ? m.rect : { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) };
  ctx.save();
  ctx.strokeStyle = '#ff9800';
  ctx.lineWidth = m.state === 'framing' ? 4 : 2;
  if (m.state === 'arming') ctx.setLineDash([10, 8]);
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.restore();
  if (m.state === 'arming') {
    const k = Math.min(1, (t - m.armSince) / stableSec);
    ctx.fillStyle = '#ff9800';
    ctx.fillRect(r.x, r.y - 10, r.w * k, 6);
  }
}
