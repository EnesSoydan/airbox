// Kutular ve tutma eylemleri. Saf TypeScript: GestureEvent alır, kutuları günceller.
//
// Tutma başladığı an hit test bir kez yapılır ve eylem bırakana kadar kilitlenir (yakalama).
//
// | Tutma nerede başladı              | El  | Eylem    |
// |-----------------------------------|-----|----------|
// | Boşlukta, iki el yakın, 300 ms    | iki | create   |
// | Kenar / köşe                      | tek | resize   |
// | Üst şerit                         | tek | move     |
// | Üst şeritte geri al / sil düğmesi | tek | undo / clear, sonra idle |
// | Alttaki aday düğmesi (kesinleştirmeden sonra) | tek | son kelimeyi o adayla değiştir, sonra idle |
// | İç                                | tek | write: kalem basılı, çizgi |
// | Aynı kutu: ilk el içte (süresiz) ya da şeritte/kenarda (300 ms), ikinci el içte/şeritte | iki | zoom |
// | Aynı kutunun iki kenarı           | iki | iki ayrı resize, birbirini ezmez |
//
// L kadrajı (applyFrame): kadraj başlayınca kadrajla en çok örtüşen kutu seçilir; hiçbir kutuyla
// örtüşmüyorsa yeni kutu açılır. Kadraj sürdükçe kutu kadrajı izler, bitince son halinde kalır.
//
// Yazma (Faz 4): çizgiler kutunun mürekkep uzayında (ink.ts). Kazanç: mürekkep = çapa + (el − çapa) × gain.
// Çapa kelimenin ilk çizgisinin başı; kalem gainResetSec'ten uzun kalkık kalınca ya da başka kutuda yenilenir.

import type { InkParams, SceneParams } from '../config';
import type { FrameEvent, GestureEvent, Handedness, Point, Stroke } from '../types';
import { center, hitTest, rectFromPoints, resizeRect, scaleRect, type Rect, type Region, type Sides } from './geometry';
import { newInk, Pen, scaleInk, toLocal, type Ink } from './ink';

/**
 * text: kesinleşmiş yazı (Faz 5). candidates: son kesinleştirmenin adayları. wordStart: son kesinleşen
 * kelimenin text içindeki başı; aday seçilince text'in bu noktadan sonrası seçilen adayla değişir.
 * chosen: seçili adayın sırası.
 */
export type Box = {
  id: number;
  rect: Rect;
  ink: Ink;
  text: string;
  candidates: string[];
  wordStart: number;
  chosen: number;
};

export const newBox = (id: number, rect: Rect): Box => ({
  id,
  rect: { ...rect },
  ink: newInk({ x: rect.x, y: rect.y }),
  text: '',
  candidates: [],
  wordStart: 0,
  chosen: 0,
});

export type Grab =
  | { kind: 'empty'; t: number; at: Point } // boşlukta tek el; ikinci eli bekliyor
  | { kind: 'create'; boxId: number }
  | { kind: 'resize'; boxId: number; t: number; startAt: Point; startRect: Rect; sides: Sides }
  | { kind: 'move'; boxId: number; t: number; lastAt: Point; startRect: Rect }
  | { kind: 'write'; boxId: number; t: number; startRect: Rect; pen: Pen }
  | {
      kind: 'zoom';
      boxId: number;
      startRect: Rect;
      startInk: { origin: Point; scale: number };
      about: Point;
      startDist: number;
    }
  | { kind: 'idle' }; // eylemi bitmiş el; bırakana kadar bir şey yapmaz

const other = (h: Handedness): Handedness => (h === 'left' ? 'right' : 'left');
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export class Scene {
  boxes: Box[] = [];
  grabs: Partial<Record<Handedness, Grab>> = {};
  /** L kadrajının yönettiği kutu. */
  framedBoxId: number | null = null;
  private at: Partial<Record<Handedness, Point>> = {};
  private nextId = 1;
  /** Kazanç çapası: ekran uzayında; lastUp: kalemin son kalktığı an. */
  private anchor: { boxId: number; at: Point; lastUp: number } | null = null;

  constructor(
    private p: SceneParams,
    private ink: InkParams,
  ) {}

  apply(events: GestureEvent[]) {
    for (const e of events) {
      this.at[e.hand] = e.at;
      if (e.type === 'pinchStart') this.onStart(e);
      else if (e.type === 'pinchMove') this.onMove(e);
      else this.onEnd(e);
    }
  }

  applyFrame(events: FrameEvent[]) {
    for (const e of events) {
      if (e.type === 'frameStart') {
        let best: Box | null = null;
        let bestArea = 0;
        for (const b of this.boxes) {
          const a = overlap(b.rect, e.rect);
          if (a > bestArea) [best, bestArea] = [b, a];
        }
        if (!best) {
          best = newBox(this.nextId++, this.fitMin(e.rect));
          this.boxes.push(best);
        }
        this.framedBoxId = best.id;
      }
      const box = this.framedBoxId === null ? undefined : this.box(this.framedBoxId);
      if (box) box.rect = this.fitMin(e.rect);
      if (e.type === 'frameEnd') this.framedBoxId = null;
    }
  }

  /** Kutunun altında gösterilen adaylar: kesinleştirmeden sonra, yeniden yazılana kadar. */
  shownCandidates(b: Box): string[] {
    if (b.candidates.length < 2 || b.ink.strokes.length > 0 || b.ink.live) return [];
    return b.candidates.slice(0, this.p.candidateCount);
  }

  /** Son kesinleşen kelimeyi i. adayla değiştirir. */
  choose(b: Box, i: number) {
    const c = b.candidates[i];
    if (c === undefined) return;
    b.text = b.text.slice(0, b.wordStart) + c;
    b.chosen = i;
  }

  box(id: number): Box | undefined {
    return this.boxes.find((b) => b.id === id);
  }

  /** En üstteki (en son eklenen) kutudan başlayarak p'ye denk gelen kutu ve bölge. */
  hit(p: Point): { box: Box; region: Region } | null {
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const b = this.boxes[i];
      const region = hitTest(b.rect, p, this.p.edgeGrabPx, this.p.moveStripPx, this.ink.buttonPx, this.shownCandidates(b).length, this.p.candidatePx);
      if (region) return { box: this.boxes[i], region };
    }
    return null;
  }

  private onStart(e: GestureEvent) {
    const mate = this.grabs[other(e.hand)];
    const hit = this.hit(e.at);

    // İkinci el: yeni kutu mu?
    if (!hit && mate?.kind === 'empty' && e.t - mate.t <= this.p.twoHandWindowSec) {
      if (dist(mate.at, e.at) <= this.p.newBoxMaxStartPx) {
        const box = newBox(this.nextId++, this.createRect(mate.at, e.at));
        this.boxes.push(box);
        this.grabs[e.hand] = { kind: 'create', boxId: box.id };
        this.grabs[other(e.hand)] = { kind: 'create', boxId: box.id };
        return;
      }
    }

    // İkinci el: aynı kutunun içini/üst şeridini tutan ilk elin eylemini zoom'a çevir.
    // - İlk el içeriden tutuyorsa (write) süre sınırı yok: iki elle yazmak beklenen bir kullanım değil,
    //   iki el kutunun içindeyse niyet zoom. Faz 4: write'ın yarım çizgisi silinir.
    // - İlk el taşıyor ya da kenar çekiyorsa 300 ms: daha geç dönüşüm, kutuyu eski haline zıplatırdı.
    //   Kenar + iç (Faz 3b): kutu küçükken üst şerit dar, şeridi hedefleyen el kenar bandına düşebiliyor.
    // - İkinci el kenardan tutarsa zoom olmaz: iki el iki kenarı bağımsız çekebilsin.
    const bodyGrab = (k: string) => k === 'move' || k === 'inside';
    const quick = (k: string) => k === 'move' || k === 'resize';
    if (
      hit &&
      bodyGrab(hit.region.kind) &&
      mate &&
      (mate.kind === 'write' || (quick(mate.kind) && 't' in mate && e.t - mate.t <= this.p.twoHandWindowSec)) &&
      'boxId' in mate &&
      mate.boxId === hit.box.id
    ) {
      const box = hit.box;
      // İlk elin işini geri al: taşımada yazı da geri gider; yazmada yarım çizgi silinir.
      if (mate.kind === 'move') {
        box.ink.origin.x += mate.startRect.x - box.rect.x;
        box.ink.origin.y += mate.startRect.y - box.rect.y;
      }
      if (mate.kind === 'move' || mate.kind === 'resize') box.rect = { ...mate.startRect };
      if (mate.kind === 'write') box.ink.live = null;
      const mateAt = this.at[other(e.hand)]!;
      const zoom: Grab = {
        kind: 'zoom',
        boxId: box.id,
        startRect: { ...box.rect },
        startInk: { origin: { ...box.ink.origin }, scale: box.ink.scale },
        about: center(box.rect),
        startDist: Math.max(1, dist(mateAt, e.at)),
      };
      this.grabs[e.hand] = zoom;
      this.grabs[other(e.hand)] = zoom;
      return;
    }

    if (!hit) {
      this.grabs[e.hand] = { kind: 'empty', t: e.t, at: e.at };
      return;
    }
    const base = { boxId: hit.box.id, t: e.t, startRect: { ...hit.box.rect } };
    if (hit.region.kind === 'resize') this.grabs[e.hand] = { kind: 'resize', ...base, startAt: e.at, sides: hit.region.sides };
    else if (hit.region.kind === 'move') this.grabs[e.hand] = { kind: 'move', ...base, lastAt: e.at };
    else if (hit.region.kind === 'candidate') {
      this.choose(hit.box, hit.region.index);
      this.grabs[e.hand] = { kind: 'idle' };
    } else if (hit.region.kind === 'button') {
      const ink = hit.box.ink;
      if (hit.region.action === 'undo') ink.strokes.pop();
      else ink.strokes = [];
      this.grabs[e.hand] = { kind: 'idle' };
    } else {
      const a = this.anchor;
      if (!a || a.boxId !== hit.box.id || e.t - a.lastUp > this.ink.gainResetSec) {
        this.anchor = { boxId: hit.box.id, at: e.at, lastUp: e.t };
      }
      const pen = new Pen(this.ink.penDownBelow, this.ink.penUpAbove);
      this.grabs[e.hand] = { kind: 'write', ...base, pen };
      this.penAdd(hit.box, pen, e);
    }
  }

  /** Kalem kalkınca biten çizgi kutuya eklenir; live her zaman kalemin şu anki çizgisi. */
  private penAdd(box: Box, pen: Pen, e: GestureEvent) {
    const a = this.anchor!.at;
    const g = this.ink.gain;
    const p = { x: a.x + (e.at.x - a.x) * g, y: a.y + (e.at.y - a.y) * g };
    this.penDone(box, pen.add(toLocal(box.ink, p), e.t * 1000, e.ratio), e.t);
    box.ink.live = pen.current;
  }

  private penDone(box: Box, stroke: Stroke | null, t: number) {
    if (!stroke) return;
    box.ink.strokes.push(stroke);
    if (this.anchor) this.anchor.lastUp = t;
  }

  private onMove(e: GestureEvent) {
    const g = this.grabs[e.hand];
    if (!g || !('boxId' in g)) return;
    const box = this.box(g.boxId);
    if (!box) return;
    const { minWidthPx: minW, minHeightPx: minH } = this.p;

    if (g.kind === 'create') {
      const mateAt = this.at[other(e.hand)];
      if (mateAt) box.rect = this.createRect(mateAt, e.at);
    } else if (g.kind === 'resize') {
      box.rect = resizeRect(box.rect, g.startRect, g.sides, e.at.x - g.startAt.x, e.at.y - g.startAt.y, minW, minH);
    } else if (g.kind === 'move') {
      // Artımlı: bir önceki kareden bu yana kayma. Başka bir el aynı anda kenar çekiyorsa onu ezmez.
      const dx = e.at.x - g.lastAt.x, dy = e.at.y - g.lastAt.y;
      box.rect = { ...box.rect, x: box.rect.x + dx, y: box.rect.y + dy };
      box.ink.origin = { x: box.ink.origin.x + dx, y: box.ink.origin.y + dy };
      g.lastAt = e.at;
    } else if (g.kind === 'zoom') {
      const mateAt = this.at[other(e.hand)];
      if (mateAt) {
        box.rect = scaleRect(g.startRect, g.about, dist(mateAt, e.at) / g.startDist, minW, minH);
        // Yazı kutunun genişliğiyle aynı oranda ölçeklenir (en küçük boyut sınırı dahil).
        const ink = scaleInk(g.startInk, g.about, box.rect.w / g.startRect.w);
        box.ink.origin = ink.origin;
        box.ink.scale = ink.scale;
      }
    } else if (g.kind === 'write') {
      this.penAdd(box, g.pen, e);
    }
  }

  private onEnd(e: GestureEvent) {
    const g = this.grabs[e.hand];
    delete this.grabs[e.hand];
    if (!g) return;
    const mate = this.grabs[other(e.hand)];

    if (g.kind === 'write') {
      const box = this.box(g.boxId);
      if (box) {
        this.penDone(box, g.pen.finish(), e.t);
        box.ink.live = null;
      }
      if (this.anchor) this.anchor.lastUp = e.t;
    }
    if (g.kind === 'create') {
      const box = this.box(g.boxId);
      if (box && (box.rect.w < this.p.minWidthPx || box.rect.h < this.p.minHeightPx)) {
        this.boxes = this.boxes.filter((b) => b !== box);
      }
    }
    // İki elli eylem tek elle bitmez ama devam da etmez: öbür el bırakana kadar boşta kalır.
    if ((g.kind === 'create' || g.kind === 'zoom') && mate && 'boxId' in mate && mate.boxId === g.boxId) {
      this.grabs[other(e.hand)] = { kind: 'idle' };
    }
  }

  /** En küçük boyuttan küçükse merkezi sabit büyüt. */
  private fitMin(r: Rect): Rect {
    const w = Math.max(r.w, this.p.minWidthPx);
    const h = Math.max(r.h, this.p.minHeightPx);
    return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
  }

  /** Eller dikeyde yakınsa tek satırlık kutu, değilse eller iki köşe. */
  private createRect(a: Point, b: Point): Rect {
    const r = rectFromPoints(a, b);
    if (r.h >= this.p.lineSnapPx) return r;
    const cy = (a.y + b.y) / 2;
    return { x: r.x, y: cy - this.p.lineHeightPx / 2, w: r.w, h: this.p.lineHeightPx };
  }
}
