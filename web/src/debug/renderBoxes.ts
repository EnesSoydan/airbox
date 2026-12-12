// Kutuları DOM'da gösterir. Koordinatlar video pikseli; yüzdeye çevrilip sahneye oturur.
// Vurgu: gezinen elin altındaki bölge parlar; tutulan bölge daha koyu parlar.

import { buttonRects, candidateRects, type Region } from '../scene/geometry';
import type { Grab, Scene } from '../scene/scene';
import type { Point } from '../types';

type Mark = { boxId: number; region: Region; active: boolean };

export function renderBoxes(
  layer: HTMLElement,
  scene: Scene,
  hovers: (Point | null)[],
  videoW: number,
  videoH: number,
  moveStripPx: number,
  edgeGrabPx: number,
  buttonPx: number,
  candidatePx: number,
  preview: (boxId: number) => string | null,
) {
  const marks: Mark[] = [];
  for (const at of hovers) {
    const hit = at && scene.hit(at);
    if (hit) marks.push({ boxId: hit.box.id, region: hit.region, active: false });
  }
  for (const g of Object.values(scene.grabs)) {
    const m = grabMark(g!);
    if (m) marks.push(m);
  }

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  layer.replaceChildren(
    ...scene.boxes.map((b) => {
      const el = document.createElement('div');
      el.className = 'box';
      Object.assign(el.style, {
        left: pct(b.rect.x, videoW),
        top: pct(b.rect.y, videoH),
        width: pct(b.rect.w, videoW),
        height: pct(b.rect.h, videoH),
      });
      const strip = document.createElement('div');
      strip.className = 'strip';
      strip.style.height = pct(Math.min(moveStripPx, b.rect.h), b.rect.h);
      el.append(strip);
      const cands = scene.shownCandidates(b);
      candidateRects(b.rect, edgeGrabPx, moveStripPx, cands.length, candidatePx).forEach((r, i) => {
        const c = document.createElement('div');
        c.className = 'cand' + (i === b.chosen ? ' chosen' : '');
        c.textContent = cands[i];
        Object.assign(c.style, {
          left: pct(r.x - b.rect.x, b.rect.w),
          top: pct(r.y - b.rect.y, b.rect.h),
          width: pct(r.w, b.rect.w),
          height: pct(r.h, b.rect.h),
        });
        if (marks.some((m) => m.boxId === b.id && m.region.kind === 'candidate' && m.region.index === i)) c.classList.add('near');
        el.append(c);
      });
      const pv = preview(b.id);
      if (b.text || pv) {
        const txt = document.createElement('div');
        txt.className = 'text';
        txt.style.top = pct(Math.min(moveStripPx, b.rect.h), b.rect.h);
        txt.append(b.text);
        if (pv) {
          const ghost = document.createElement('span');
          ghost.className = 'preview';
          ghost.textContent = (b.text ? ' ' : '') + pv;
          txt.append(ghost);
        }
        el.append(txt);
      }
      const btns = buttonRects(b.rect, edgeGrabPx, moveStripPx, buttonPx);
      for (const action of ['undo', 'clear'] as const) {
        const r = btns[action];
        if (!r) continue;
        const btn = document.createElement('div');
        btn.className = `btn ${action}`;
        btn.textContent = action === 'undo' ? '↶' : '✕';
        Object.assign(btn.style, {
          left: pct(r.x - b.rect.x, b.rect.w),
          top: pct(r.y - b.rect.y, b.rect.h),
          width: pct(r.w, b.rect.w),
          height: pct(r.h, b.rect.h),
        });
        for (const m of marks) {
          if (m.boxId === b.id && m.region.kind === 'button' && m.region.action === action) btn.classList.add('near');
        }
        el.append(btn);
      }

      for (const m of marks.filter((x) => x.boxId === b.id)) {
        const cls = m.active ? 'on' : 'near';
        if (m.region.kind === 'resize') {
          for (const side of ['left', 'right', 'top', 'bottom'] as const) {
            if (m.region.sides[side]) el.classList.add(`${cls}-${side}`);
          }
        } else if (m.region.kind === 'move') strip.classList.add(cls);
        else if (m.region.kind === 'inside') el.classList.add(`${cls}-inside`);
      }
      if (isZoom(scene, b.id)) el.classList.add('zoom');
      return el;
    }),
  );
}

function isZoom(scene: Scene, boxId: number) {
  return Object.values(scene.grabs).some((g) => g?.kind === 'zoom' && g.boxId === boxId);
}

const ALL = { left: true, right: true, top: true, bottom: true };

function grabMark(g: Grab): Mark | null {
  switch (g.kind) {
    case 'resize':
      return { boxId: g.boxId, region: { kind: 'resize', sides: g.sides }, active: true };
    case 'move':
      return { boxId: g.boxId, region: { kind: 'move' }, active: true };
    case 'write':
    case 'zoom':
      return { boxId: g.boxId, region: { kind: 'inside' }, active: true };
    case 'create':
      return { boxId: g.boxId, region: { kind: 'resize', sides: ALL }, active: true };
    default:
      return null;
  }
}
