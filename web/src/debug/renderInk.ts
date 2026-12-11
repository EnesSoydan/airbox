// Kutulardaki mürekkebi canvas'a çizer: çizgi yeniden örneklenir, noktalar arası ikinci derece eğriyle
// (ardışık orta noktalardan geçen) yumuşak çizilir. Her kutu kendi dikdörtgenine kırpılır.

import { resample, toScreen } from '../scene/ink';
import type { Scene } from '../scene/scene';
import type { Point, Stroke } from '../types';

export function drawInk(ctx: CanvasRenderingContext2D, scene: Scene, stepPx: number, lineWidthPx: number) {
  for (const box of scene.boxes) {
    const { ink, rect } = box;
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.clip();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidthPx * ink.scale;
    const strokes: [Stroke, string][] = ink.strokes.map((s) => [s, '#ffffff']);
    if (ink.live) strokes.push([ink.live, '#b9f6ca']);
    for (const [s, color] of strokes) {
      // Örnekleme mürekkep uzayında: zoom'dan bağımsız aynı nokta sayısı.
      const pts = resample(s.points, stepPx / ink.scale).map((p) => toScreen(ink, p));
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      smoothLine(ctx, pts, ctx.lineWidth);
    }
    ctx.restore();
  }
}

function smoothLine(ctx: CanvasRenderingContext2D, p: Point[], w: number) {
  if (p.length === 0) return;
  if (p.length === 1) {
    ctx.beginPath();
    ctx.arc(p[0].x, p[0].y, w / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i].x + p[i + 1].x) / 2;
    const my = (p[i].y + p[i + 1].y) / 2;
    ctx.quadraticCurveTo(p[i].x, p[i].y, mx, my);
  }
  ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
  ctx.stroke();
}
