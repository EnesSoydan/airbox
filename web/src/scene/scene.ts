// Kutular ve tutma eylemleri. Saf TypeScript: GestureEvent alır, kutuları günceller.
//
// Tutma başladığı an hit test bir kez yapılır ve eylem bırakana kadar kilitlenir (yakalama).
//
// | Tutma nerede başladı              | El  | Eylem    |
// |-----------------------------------|-----|----------|
// | Boşlukta, iki el yakın, 300 ms    | iki | create   |
// | Kenar / köşe                      | tek | resize   |
// | Üst şerit                         | tek | move     |
// | İç                                | tek | write    | (Faz 4)
// | Aynı kutu: ilk el içte (süresiz) ya da şeritte/kenarda (300 ms), ikinci el içte/şeritte | iki | zoom |
// | Aynı kutunun iki kenarı           | iki | iki ayrı resize, birbirini ezmez |
//
// L kadrajı (applyFrame): kadraj başlayınca kadrajla en çok örtüşen kutu seçilir; hiçbir kutuyla
// örtüşmüyorsa yeni kutu açılır. Kadraj sürdükçe kutu kadrajı izler, bitince son halinde kalır.

import type { SceneParams } from '../config';
import type { FrameEvent, GestureEvent, Handedness, Point } from '../types';
import { center, hitTest, rectFromPoints, resizeRect, scaleRect, type Rect, type Region, type Sides } from './geometry';

export type Box = { id: number; rect: Rect };

export type Grab =
  | { kind: 'empty'; t: number; at: Point } // boşlukta tek el; ikinci eli bekliyor
  | { kind: 'create'; boxId: number }
  | { kind: 'resize'; boxId: number; t: number; startAt: Point; startRect: Rect; sides: Sides }
  | { kind: 'move'; boxId: number; t: number; lastAt: Point; startRect: Rect }
  | { kind: 'write'; boxId: number; t: number; startRect: Rect }
  | { kind: 'zoom'; boxId: number; startRect: Rect; about: Point; startDist: number }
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

  constructor(private p: SceneParams) {}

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
          best = { id: this.nextId++, rect: this.fitMin(e.rect) };
          this.boxes.push(best);
        }
        this.framedBoxId = best.id;
      }
      const box = this.framedBoxId === null ? undefined : this.box(this.framedBoxId);
      if (box) box.rect = this.fitMin(e.rect);
      if (e.type === 'frameEnd') this.framedBoxId = null;
    }
  }

  box(id: number): Box | undefined {
    return this.boxes.find((b) => b.id === id);
  }

  /** En üstteki (en son eklenen) kutudan başlayarak p'ye denk gelen kutu ve bölge. */
  hit(p: Point): { box: Box; region: Region } | null {
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      const region = hitTest(this.boxes[i].rect, p, this.p.edgeGrabPx, this.p.moveStripPx);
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
        const box: Box = { id: this.nextId++, rect: this.createRect(mate.at, e.at) };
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
      if (mate.kind === 'move' || mate.kind === 'resize') box.rect = { ...mate.startRect }; // ilk elin işini geri al
      const mateAt = this.at[other(e.hand)]!;
      const zoom: Grab = {
        kind: 'zoom',
        boxId: box.id,
        startRect: { ...box.rect },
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
    else this.grabs[e.hand] = { kind: 'write', ...base };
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
      box.rect = { ...box.rect, x: box.rect.x + e.at.x - g.lastAt.x, y: box.rect.y + e.at.y - g.lastAt.y };
      g.lastAt = e.at;
    } else if (g.kind === 'zoom') {
      const mateAt = this.at[other(e.hand)];
      if (mateAt) box.rect = scaleRect(g.startRect, g.about, dist(mateAt, e.at) / g.startDist, minW, minH);
    }
  }

  private onEnd(e: GestureEvent) {
    const g = this.grabs[e.hand];
    delete this.grabs[e.hand];
    if (!g) return;
    const mate = this.grabs[other(e.hand)];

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
