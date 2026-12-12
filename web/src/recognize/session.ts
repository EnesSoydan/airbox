// Önizleme, istek iptali ve kesinleştirme kararları. Saf TypeScript: ağ isteği yapmaz, eylem döndürür.
// Sayfa 'request' eyleminde fetch başlatır, 'cancel'da iptal eder, cevabı onResult ile geri verir.
//
// Kutu başına:
// - Çizgiler değişince (yeni çizgi, geri al, sil) sürüm artar.
// - Yazılmıyorken previewDelaySec geçince o sürüm için istek gider. Cevap gelince önizleme o sürümün olur.
// - Kalem inerse ya da sürüm değişirse uçuştaki istek iptal edilir; geç gelen cevap seq tutmadığı için yok sayılır.
// - Yazan el kutudan (commitMarginPx dışına) çıkıp commitAwaySec kalırsa ya da o kadar görünmezse kesinleşir:
//   önizleme güncelse hemen, değilse istek beklemeden gider ve cevap gelince kesinleşir.
//   Kesinleşince ilk aday kutunun yazısına eklenir, mürekkep silinir.

import type { RecognizeParams } from '../config';
import { cleanCandidates } from './candidates';
import type { Box, Scene } from '../scene/scene';
import type { Handedness, Point, Stroke } from '../types';

export type RecognizeAction =
  | { type: 'request'; boxId: number; seq: number; strokes: Stroke[] }
  | { type: 'cancel'; boxId: number; seq: number }
  | { type: 'commit'; boxId: number; text: string; candidates: string[]; strokes: Stroke[] };

type BoxState = {
  count: number;
  last: Stroke | undefined;
  version: number;
  changedAt: number;
  inflight: { seq: number; version: number } | null;
  preview: { version: number; candidates: string[] } | null;
  writer: Handedness | null;
  awaySince: number | null;
};

export class Recognition {
  private boxes = new Map<number, BoxState>();
  private seq = 0;
  /**
   * Aday gelmese de kesinleştir (Faz 6 veri toplama): tek harfte Windows Ink çoğu zaman boş döner.
   * Açıkken boş cevapta yazı değişmez, mürekkep silinir ve boş adaylı 'commit' çıkar. Eşik değil, kip.
   */
  commitEmpty = false;

  constructor(private p: RecognizeParams) {}

  /** Kutunun güncel önizlemesi (ilk aday); çizgiler değiştiyse ve yeni cevap yoksa null. */
  preview(boxId: number): string | null {
    const s = this.boxes.get(boxId);
    return s?.preview && s.preview.version === s.version ? (s.preview.candidates[0] ?? null) : null;
  }

  /** Önizleme isteği uçuşta mı. */
  pending(boxId: number): boolean {
    return !!this.boxes.get(boxId)?.inflight;
  }

  onResult(boxId: number, seq: number, candidates: string[]) {
    const s = this.boxes.get(boxId);
    if (!s?.inflight || s.inflight.seq !== seq) return; // iptal edilmiş ya da eski istek
    s.preview = { version: s.inflight.version, candidates: cleanCandidates(candidates) };
    s.inflight = null;
  }

  /** hands: her elin şu anki tutma noktası (pinch yapmasa da), görünmüyorsa null. t: saniye. */
  update(t: number, scene: Scene, hands: Record<Handedness, Point | null>): RecognizeAction[] {
    const out: RecognizeAction[] = [];
    for (const box of scene.boxes) this.updateBox(t, scene, box, hands, out);
    for (const id of this.boxes.keys()) if (!scene.box(id)) this.boxes.delete(id);
    return out;
  }

  private updateBox(t: number, scene: Scene, box: Box, hands: Record<Handedness, Point | null>, out: RecognizeAction[]) {
    let s = this.boxes.get(box.id);
    if (!s) {
      s = { count: 0, last: undefined, version: 0, changedAt: t, inflight: null, preview: null, writer: null, awaySince: null };
      this.boxes.set(box.id, s);
    }
    const strokes = box.ink.strokes;
    if (strokes.length !== s.count || strokes.at(-1) !== s.last) {
      s.count = strokes.length;
      s.last = strokes.at(-1);
      s.version++;
      s.changedAt = t;
    }
    const cancel = () => {
      if (!s.inflight) return;
      out.push({ type: 'cancel', boxId: box.id, seq: s.inflight.seq });
      s.inflight = null;
    };

    // Kalem basılı: bekleyen istek boşa gider.
    if (box.ink.live) {
      for (const [h, g] of Object.entries(scene.grabs)) {
        if (g?.kind === 'write' && g.boxId === box.id) s.writer = h as Handedness;
      }
      s.awaySince = null;
      cancel();
      return;
    }
    if (s.inflight && s.inflight.version !== s.version) cancel();
    if (strokes.length === 0) {
      s.preview = null;
      s.awaySince = null;
      return;
    }

    // Yazan el kutudan uzakta mı?
    const at = s.writer ? hands[s.writer] : undefined;
    const m = this.p.commitMarginPx;
    const r = box.rect;
    const away =
      at === null ||
      (at !== undefined && (at.x < r.x - m || at.x > r.x + r.w + m || at.y < r.y - m || at.y > r.y + r.h + m));
    s.awaySince = away ? (s.awaySince ?? t) : null;
    const committing = s.awaySince !== null && t - s.awaySince >= this.p.commitAwaySec;

    const fresh = s.preview?.version === s.version;
    if (committing && fresh) {
      const candidates = s.preview!.candidates;
      if (candidates.length > 0) {
        box.wordStart = box.text ? box.text.length + 1 : 0;
        box.text = box.text ? `${box.text} ${candidates[0]}` : candidates[0];
        box.candidates = candidates;
        box.chosen = 0;
        out.push({ type: 'commit', boxId: box.id, text: candidates[0], candidates, strokes });
        box.ink.strokes = [];
      }
      else if (this.commitEmpty) {
        out.push({ type: 'commit', boxId: box.id, text: '', candidates: [], strokes });
        box.ink.strokes = [];
      }
      // Aday yoksa (ve commitEmpty kapalıysa) mürekkep kalır; el geri gelip düzeltebilir.
      s.writer = null;
      s.awaySince = null;
      return;
    }
    if (!fresh && !s.inflight && (committing || t - s.changedAt >= this.p.previewDelaySec)) {
      s.inflight = { seq: ++this.seq, version: s.version };
      out.push({ type: 'request', boxId: box.id, seq: s.inflight.seq, strokes: strokes.map((x) => ({ points: x.points.map((p) => ({ ...p })) })) });
    }
  }
}
