"""Çizgilerden modelin okuduğu sekans.

1. normalize: sol üst köşe 0, yazı yüksekliği 1 (en-boy oranı korunur).
2. resample: her çizgi yay uzunluğuna göre eşit aralıkla örneklenir; zaman da ara değerlenir.
3. features: nokta başına [dx, dy, kalem_kalktı, hız].
   - dx, dy: önceki noktaya göre kayma. Yeni çizginin ilk noktasında önceki çizginin sonundan atlama.
   - kalem_kalktı: yeni çizginin ilk noktası (ilk çizgi hariç) 1, diğerleri 0.
   - hız: önceki noktadan bu noktaya hız, log(1 + v / speed_scale).
"""

from __future__ import annotations

import numpy as np

from .config import FEATURES, FeatureParams
from .data import Strokes

N_FEATURES = 4


def normalize(strokes: Strokes, p: FeatureParams = FEATURES) -> Strokes:
    allp = np.concatenate(strokes)
    lo = allp[:, :2].min(axis=0)
    span = allp[:, :2].max(axis=0) - lo
    h = span[1] if span[1] >= p.min_height_ratio * span[0] else span[0]
    h = h if h > 1e-9 else 1.0
    t0 = allp[:, 2].min()
    return [np.column_stack([(s[:, 0] - lo[0]) / h, (s[:, 1] - lo[1]) / h, s[:, 2] - t0]) for s in strokes]


def resample_stroke(s: np.ndarray, step: float) -> np.ndarray:
    """Yay uzunluğuna göre eşit aralık; ilk ve son nokta korunur. Tek noktalık çizgi olduğu gibi kalır."""
    if len(s) < 2:
        return s.copy()
    seg = np.linalg.norm(np.diff(s[:, :2], axis=0), axis=1)
    d = np.concatenate([[0.0], np.cumsum(seg)])
    total = d[-1]
    if total < 1e-9:
        return s[:1].copy()
    n = max(int(np.floor(total / step)), 1)
    at = np.append(np.arange(n) * step, total) if n * step < total - 1e-9 else np.linspace(0, total, n + 1)
    return np.column_stack([np.interp(at, d, s[:, k]) for k in range(3)])


def resample(strokes: Strokes, p: FeatureParams = FEATURES) -> Strokes:
    return [resample_stroke(s, p.resample_step) for s in strokes]


def features(strokes: Strokes, p: FeatureParams = FEATURES) -> np.ndarray:
    """normalize + resample + nokta başına özellik. Çıktı (T, 4), float32."""
    rs = resample(normalize(strokes, p), p)
    pts = np.concatenate(rs)
    pen = np.concatenate([np.r_[float(i > 0), np.zeros(len(s) - 1)] for i, s in enumerate(rs)])
    dxy = np.diff(pts[:, :2], axis=0, prepend=pts[:1, :2])
    dt = np.diff(pts[:, 2], prepend=pts[0, 2])
    dist = np.linalg.norm(dxy, axis=1)
    v = np.where(dt > 1e-6, dist / np.maximum(dt, 1e-6), 0.0)
    speed = np.log1p(v / p.speed_scale)
    return np.column_stack([dxy, pen, speed]).astype(np.float32)
