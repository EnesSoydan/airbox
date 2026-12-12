"""Sentetik kelimeleri resme çizer (göz kontrolü). Çalıştır: ml\\.venv\\Scripts\\python ml\\preview_synth.py [kelime ...]
Çıktı: ml/runs/synth.png (git dışı). Üst satırlar sentetik, en alt satır aynı kelimelerin gerçek örnekleri (varsa).
"""

from __future__ import annotations

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from airink.config import RUNS  # noqa: E402
from airink.data import load_samples  # noqa: E402
from airink.features import normalize  # noqa: E402
from airink.synth import letter_bank, make_word  # noqa: E402


def draw(ax, strokes, title):
    for s in strokes:
        ax.plot(s[:, 0], s[:, 1], "-", lw=2, color="#1e3a5f")
    ax.set_title(title, fontsize=11)
    ax.set_aspect("equal")
    ax.invert_yaxis()
    ax.axis("off")


def main():
    words = sys.argv[1:] or ["şeker", "ığdır", "güneş", "kitap", "öğretmen", "çiçek"]
    samples = load_samples()
    bank = letter_bank([s for s in samples if s.mode == "letter"])
    real = {s.expected: s for s in samples if s.mode == "word"}
    rng = np.random.default_rng(1)
    rows = 3
    fig, axes = plt.subplots(rows + 1, len(words), figsize=(3.2 * len(words), 1.6 * (rows + 1)))
    for j, w in enumerate(words):
        for i in range(rows):
            draw(axes[i, j], make_word(w, bank, rng), f"sentetik: {w}" if i == 0 else "")
        if w in real:
            draw(axes[rows, j], normalize(real[w].strokes), f"gerçek: {w}")
        else:
            axes[rows, j].axis("off")
    RUNS.mkdir(parents=True, exist_ok=True)
    out = RUNS / "synth.png"
    fig.tight_layout()
    fig.savefig(out, dpi=90)
    print(out)


if __name__ == "__main__":
    main()
