"""Az veriyle eğitim için bozma: her örnekten rastgele ama okunur kopyalar.

Normalize edilmiş çizgilere uygulanır (yükseklik 1): ölçek (x, y ayrı), eğim, döndürme, titreme, yazma hızı.
"""

from __future__ import annotations

import numpy as np

from .config import AUGMENT, AugmentParams
from .data import Strokes


def augment(strokes: Strokes, rng: np.random.Generator, p: AugmentParams = AUGMENT) -> Strokes:
    sx, sy = rng.uniform(*p.scale, size=2)
    shear = rng.uniform(-p.shear, p.shear)
    a = np.deg2rad(rng.uniform(-p.rotate_deg, p.rotate_deg))
    rot = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    m = rot @ np.array([[1.0, shear], [0.0, 1.0]]) @ np.diag([sx, sy])
    warp = rng.uniform(*p.time_warp)
    out = []
    for s in strokes:
        xy = s[:, :2] @ m.T + rng.normal(0.0, p.jitter, size=(len(s), 2))
        out.append(np.column_stack([xy, s[:, 2] / warp]))
    return out
