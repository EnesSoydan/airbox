// Bir elin pinch oranı ve parmak açıklığını son birkaç saniye için çizer.

import type { PinchParams } from '../config';
import type { PinchSignals } from '../gestures/pinchMachine';

const WINDOW_SEC = 5;
const Y_MAX = 2;
const RATIO = '#1e88e5';
const OPEN = '#f57c00';

export class SignalChart {
  private history: PinchSignals[] = [];
  private ctx: CanvasRenderingContext2D;

  constructor(
    canvas: HTMLCanvasElement,
    private title: string,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  push(s: PinchSignals) {
    this.history.push({ ...s });
    const cutoff = s.t - WINDOW_SEC;
    while (this.history.length && this.history[0].t < cutoff) this.history.shift();
  }

  clear() {
    this.history = [];
    this.draw(null);
  }

  draw(p: PinchParams | null) {
    const { ctx } = this;
    const { width: w, height: h } = ctx.canvas;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    if (!this.history.length || !p) return;

    const tEnd = this.history[this.history.length - 1].t;
    const X = (t: number) => w - ((tEnd - t) / WINDOW_SEC) * w;
    const Y = (v: number) => h - (Math.min(v, Y_MAX) / Y_MAX) * h;

    // Tutma süren aralıklar: yeşil zemin.
    ctx.fillStyle = 'rgba(46, 125, 50, 0.15)';
    for (let i = 0; i < this.history.length - 1; i++) {
      if (this.history[i].state === 'pinching') {
        ctx.fillRect(X(this.history[i].t), 0, X(this.history[i + 1].t) - X(this.history[i].t) + 1, h);
      }
    }

    const hline = (v: number, color: string, label: string) => {
      ctx.strokeStyle = color;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, Y(v));
      ctx.lineTo(w, Y(v));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '11px system-ui';
      ctx.fillText(label, 4, Y(v) - 3);
    };
    hline(p.startBelow, RATIO, `başla ${p.startBelow}`);
    hline(p.endAbove, RATIO, `bitir ${p.endAbove}`);
    hline(p.minOpenness, OPEN, `açıklık ${p.minOpenness}`);

    const series = (key: 'ratio' | 'openness', color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      let pen = false;
      for (const s of this.history) {
        const v = s[key];
        if (v === null) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(X(s.t), Y(v));
        else ctx.moveTo(X(s.t), Y(v));
        pen = true;
      }
      ctx.stroke();
      ctx.lineWidth = 1;
    };
    series('ratio', RATIO);
    series('openness', OPEN);

    const last = this.history[this.history.length - 1];
    ctx.fillStyle = '#222';
    ctx.font = 'bold 13px system-ui';
    const fmt = (v: number | null) => (v === null ? '–' : v.toFixed(2));
    ctx.fillText(`${this.title}  ${last.state}  oran ${fmt(last.ratio)}  açıklık ${fmt(last.openness)}`, 4, 14);
  }
}
