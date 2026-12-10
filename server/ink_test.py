"""Faz 0: draw.html ile kaydedilen çizgileri Windows Ink'e tanıtır.

Çalıştır:  .venv\\Scripts\\python ink_test.py ..\\samples\\ink\\*.json
Seçenek:   --recognizer "Microsoft English (US) Handwriting Recognizer"

JSON biçimi (web/src/types.ts, InkSample):
  {"lang": "tr", "expected": "merhaba", "strokes": [{"points": [{"x":..,"y":..,"t":..}]}]}
"""

import argparse
import asyncio
import glob
import json
import sys

from winrt.windows.foundation import Point
from winrt.windows.ui.input.inking import (
    InkRecognitionTarget,
    InkRecognizerContainer,
    InkStrokeBuilder,
    InkStrokeContainer,
)

DEFAULT_MATCH = ("Türk", "Turk")


def pick_recognizer(container: InkRecognizerContainer, name: str | None):
    recognizers = list(container.get_recognizers())
    for r in recognizers:
        if name and r.name == name:
            return r
        if not name and any(m in r.name for m in DEFAULT_MATCH):
            return r
    names = "\n  ".join(r.name for r in recognizers) or "(hiç yok)"
    sys.exit(f"Tanıyıcı bulunamadı: {name or 'Türkçe'}\nKurulu olanlar:\n  {names}")


def build_strokes(sample: dict) -> InkStrokeContainer:
    builder = InkStrokeBuilder()
    container = InkStrokeContainer()
    for s in sample["strokes"]:
        pts = [Point(p["x"], p["y"]) for p in s["points"]]
        if len(pts) == 1:  # tek tıklık nokta ("i"nin noktası): çok kısa bir çizgi yap
            pts.append(Point(pts[0].x + 0.5, pts[0].y + 0.5))
        container.add_stroke(builder.create_stroke(pts))
    return container


async def recognize(recognizers: InkRecognizerContainer, strokes: InkStrokeContainer) -> list[str]:
    results = await recognizers.recognize_async(strokes, InkRecognitionTarget.ALL)
    # Her sonuç bir kelime parçasıdır; ilk adayları birleştirip ana adayı, ilk kelimenin
    # adaylarıyla da alternatifleri üretiriz (Faz 0'da tek kelime yazıyoruz).
    words = [list(r.get_text_candidates()) for r in results]
    if not words:
        return []
    if len(words) == 1:
        return words[0]
    return [" ".join(w[0] for w in words)]


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--recognizer", help="tam ad; boşsa Türkçe aranır")
    args = ap.parse_args()

    paths = [p for pattern in args.files for p in sorted(glob.glob(pattern))]
    if not paths:
        sys.exit("Dosya bulunamadı.")

    container = InkRecognizerContainer()
    rec = pick_recognizer(container, args.recognizer)
    container.set_default_recognizer(rec)
    print(f"Tanıyıcı: {rec.name}\n")

    top1 = top1_letters = 0
    for path in paths:
        with open(path, encoding="utf-8") as f:
            sample = json.load(f)
        candidates = await recognize(container, build_strokes(sample))
        expected = sample.get("expected", "?")
        hit = bool(candidates) and candidates[0] == expected
        # Harfler doğru, yalnızca büyük/küçük farkı var mı?
        letters = bool(candidates) and tr_lower(candidates[0]) == tr_lower(expected)
        top1 += hit
        top1_letters += letters
        rank = candidates.index(expected) + 1 if expected in candidates else None
        mark = "OK " if hit else ("Aa " if letters else ("~  " if rank else "X  "))
        print(f"{mark}{expected!r:12} -> {candidates[:5]}" + (f"  (sıra {rank})" if rank and not hit else ""))

    print(f"\nİlk adayda doğru:              {top1}/{len(paths)}")
    print(f"İlk adayda harfler doğru (Aa): {top1_letters}/{len(paths)}")


def tr_lower(s: str) -> str:
    """Türkçe küçük harf: Python'un lower() fonksiyonu 'I'yı 'i' yapar, doğrusu 'ı'."""
    return s.replace("I", "ı").replace("İ", "i").lower()


if __name__ == "__main__":
    asyncio.run(main())
