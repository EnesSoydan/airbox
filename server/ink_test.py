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

from engines.windows_ink import RecognizerNotFound, WindowsInk


async def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="+")
    ap.add_argument("--recognizer", help="tam ad; boşsa Türkçe aranır")
    args = ap.parse_args()

    paths = [p for pattern in args.files for p in sorted(glob.glob(pattern))]
    if not paths:
        sys.exit("Dosya bulunamadı.")

    try:
        engine = WindowsInk(args.recognizer)
    except RecognizerNotFound as e:
        sys.exit(str(e))
    print(f"Tanıyıcı: {engine.name}\n")

    top1 = top1_letters = 0
    for path in paths:
        with open(path, encoding="utf-8") as f:
            sample = json.load(f)
        candidates = await engine.recognize(sample["strokes"])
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
