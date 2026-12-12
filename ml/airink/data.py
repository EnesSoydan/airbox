"""Havada yazı örneklerini okur.

Kaynaklar (hepsi samples/air/ altında, git dışı):
- collect/<gün>/<saat>-<mod>/NNN-<istem>.json: Faz 6 veri toplama, içinde day/mode alanları var.
- faz5-<UTC zaman>/NN-<kelime>.json: Faz 5 ölçümü; gün klasör adından, mod 'word'.

Çizgi: (N, 3) dizisi; sütunlar x, y (piksel, ekran yönü: y aşağı), t (saniye).
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .config import SAMPLES

Strokes = list[np.ndarray]


@dataclass
class Sample:
    expected: str
    strokes: Strokes
    mode: str  # 'letter' | 'word'
    day: str  # YYYY-MM-DD: eğitim/test bölmesi bu alana göre
    session: str
    index: int
    candidates: list[str]  # Windows Ink'in o anki adayları (karşılaştırma için)
    path: Path


def to_strokes(raw: list[dict]) -> Strokes:
    """JSON çizgileri -> (N, 3) diziler; t milisaniyeden saniyeye. Boş çizgiler atılır."""
    out = []
    for s in raw:
        pts = s.get("points", [])
        if not pts:
            continue
        out.append(np.array([[p["x"], p["y"], p["t"] / 1000.0] for p in pts], dtype=np.float64))
    return out


_FAZ5 = re.compile(r"^faz5-(\d{4}-\d{2}-\d{2})T")


def load_file(path: Path) -> Sample | None:
    j = json.loads(path.read_text(encoding="utf-8"))
    strokes = to_strokes(j.get("strokes", []))
    if not strokes:
        return None
    if "day" in j:
        day, mode, session, index = j["day"], j["mode"], j["session"], int(j["index"])
    else:
        m = _FAZ5.match(path.parent.name)
        if not m:
            return None
        day, mode, session = m.group(1), "word", path.parent.name
        index = int(path.name.split("-")[0])
    return Sample(
        expected=j["expected"],
        strokes=strokes,
        mode=mode,
        day=day,
        session=session,
        index=index,
        candidates=list(j.get("candidates", [])),
        path=path,
    )


def load_samples(root: Path = SAMPLES, mode: str | None = None) -> list[Sample]:
    files = sorted(root.glob("collect/*/*/*.json")) + sorted(root.glob("faz5-*/*.json"))
    out = [s for f in files if (s := load_file(f)) is not None]
    return [s for s in out if mode is None or s.mode == mode]


def days(samples: list[Sample]) -> list[str]:
    return sorted({s.day for s in samples})
