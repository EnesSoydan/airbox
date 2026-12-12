"""Faz 6b: tek harf sınıflandırıcı. Çalıştır: ml\\.venv\\Scripts\\python ml\\train_letters.py

Bölme:
- En az iki gün varsa: son gün test, diğerleri eğitim (adil ölçüm).
- Tek gün varsa: her harfin o gündeki 1., 2., 3. yazılışı bir "tur" sayılır; bir tur test, diğerleri eğitim (3 kat).
  Aynı günün verisi olduğu için sonuç olduğundan iyi çıkar; rapor bunu yazar.
Windows Ink aynı test örneklerinde karşılaştırılır (kayıt anındaki adayları).
Rapor docs/olcumler/faz6b-harf-<zaman>.md, model ml/runs/ altına (git dışı) yazılır.
"""

from __future__ import annotations

import re
import sys
import time
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

import numpy as np
import torch
from torch import nn

sys.path.insert(0, str(Path(__file__).resolve().parent))

from airink.augment import augment  # noqa: E402
from airink.config import LETTER_TRAIN, LETTERS, REPORTS, RUNS, LetterTrainParams  # noqa: E402
from airink.data import Sample, days, load_samples  # noqa: E402
from airink.features import features, normalize  # noqa: E402
from airink.model import LetterNet, pad  # noqa: E402

IDX = {c: i for i, c in enumerate(LETTERS)}
_EDGE = re.compile(r"^[\W_]+|[\W_]+$")


def ink_top(s: Sample, k: int) -> bool:
    """Windows Ink'in kayıttaki ilk k adayında doğru harf var mı (işaretler atılır, Türkçe küçük harf)."""
    seen: list[str] = []
    for c in s.candidates:
        c = _EDGE.sub("", c.strip())
        c = c.replace("I", "ı").replace("İ", "i").lower()
        if c and c not in seen:
            seen.append(c)
    return s.expected in seen[:k]


def folds(samples: list[Sample]) -> tuple[str, list[tuple[list[Sample], list[Sample]]]]:
    ds = days(samples)
    if len(ds) >= 2:
        test = [s for s in samples if s.day == ds[-1]]
        return f"gün: eğitim {', '.join(ds[:-1])}, test {ds[-1]}", [([s for s in samples if s.day != ds[-1]], test)]
    order: dict[tuple[str, str], list[Sample]] = defaultdict(list)
    for s in sorted(samples, key=lambda s: (s.session, s.index)):
        order[(s.day, s.expected)].append(s)
    rnd = {id(s): i for group in order.values() for i, s in enumerate(group)}
    n = max(rnd.values()) + 1
    out = [([s for s in samples if rnd[id(s)] != r], [s for s in samples if rnd[id(s)] == r]) for r in range(n)]
    return f"tek gün ({ds[0]}): tur dışarıda bırakma, {n} kat; aynı gün olduğu için iyimser", out


def batches(items: list[tuple[np.ndarray, int]], size: int, rng: np.random.Generator):
    order = rng.permutation(len(items))
    for i in range(0, len(order), size):
        chunk = [items[j] for j in order[i : i + size]]
        x, lengths = pad([c[0] for c in chunk])
        yield x, lengths, torch.tensor([c[1] for c in chunk])


def train(train_s: list[Sample], p: LetterTrainParams, device: str, log=None) -> LetterNet:
    torch.manual_seed(p.seed)
    rng = np.random.default_rng(p.seed)
    model = LetterNet(len(LETTERS), p.hidden, p.layers, p.dropout).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=p.lr, weight_decay=p.weight_decay)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=p.lr, total_steps=p.epochs)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.1)
    base = [(normalize(s.strokes), IDX[s.expected]) for s in train_s]
    for ep in range(p.epochs):
        items = [(features(st), y) for st, y in base]
        items += [(features(augment(st, rng)), y) for _ in range(p.augment_copies) for st, y in base]
        model.train()
        total = 0.0
        for x, lengths, y in batches(items, p.batch, rng):
            opt.zero_grad()
            loss = loss_fn(model(x.to(device), lengths.to(device)), y.to(device))
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            total += loss.item() * len(y)
        sched.step()
        if log and (ep + 1) % 25 == 0:
            log(f"  tur {ep + 1}/{p.epochs}, kayıp {total / len(items):.3f}")
    return model


@torch.no_grad()
def predict(model: LetterNet, test_s: list[Sample], device: str) -> np.ndarray:
    model.eval()
    x, lengths = pad([features(s.strokes) for s in test_s])
    return model(x.to(device), lengths.to(device)).softmax(-1).cpu().numpy()


def main():
    device = "cuda" if torch.cuda.is_available() else "cpu"
    samples = [s for s in load_samples(mode="letter") if s.expected in IDX]
    print(f"{len(samples)} harf örneği, günler: {days(samples)}, cihaz: {device}")
    how, fs = folds(samples)
    print("bölme:", how)
    p = LETTER_TRAIN
    rows, conf = [], Counter()
    t0 = time.time()
    for k, (tr, te) in enumerate(fs):
        print(f"kat {k + 1}/{len(fs)}: eğitim {len(tr)}, test {len(te)}")
        model = train(tr, p, device, log=print)
        probs = predict(model, te, device)
        for s, pr in zip(te, probs):
            top = [LETTERS[i] for i in np.argsort(-pr)[:3]]
            rows.append((s, top))
            if top[0] != s.expected:
                conf[(s.expected, top[0])] += 1
    n = len(rows)
    m1 = sum(t[0] == s.expected for s, t in rows)
    m3 = sum(s.expected in t for s, t in rows)
    w1 = sum(ink_top(s, 1) for s, _ in rows)
    w3 = sum(ink_top(s, 3) for s, _ in rows)
    secs = time.time() - t0
    print(f"model: ilk {m1}/{n}, ilk üç {m3}/{n} | Windows Ink: ilk {w1}/{n}, ilk üç {w3}/{n} | {secs:.0f} sn")

    # Bütün veriyle son model (6c ve tarayıcı için)
    RUNS.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%dT%H-%M-%S")
    final = train(samples, p, device)
    torch.save({"state": final.state_dict(), "letters": LETTERS, "params": vars(p)}, RUNS / f"letters-{stamp}.pt")

    pct = lambda a: f"{a}/{n} (%{100 * a / n:.0f})"  # noqa: E731
    worst = ", ".join(f"{a}→{b} ×{c}" for (a, b), c in conf.most_common(12)) or "yok"
    REPORTS.mkdir(parents=True, exist_ok=True)
    report = f"""# Faz 6b harf sınıflandırıcı, {stamp}

- Veri: {len(samples)} harf örneği, günler: {", ".join(days(samples))}
- Bölme: {how}
- Model: iki yönlü GRU ({p.layers} katman, {p.hidden} gizli), {p.epochs} tur, örnek başına {p.augment_copies} bozulmuş kopya; cihaz {device}, {secs:.0f} sn

| | İlk tahmin | İlk üç |
|---|---|---|
| Kendi model | {pct(m1)} | {pct(m3)} |
| Windows Ink (kayıttaki adaylar) | {pct(w1)} | {pct(w3)} |

- En sık karışanlar (beklenen→tahmin): {worst}
"""
    out = REPORTS / f"faz6b-harf-{stamp}.md"
    out.write_text(report, encoding="utf-8")
    print("rapor:", out.relative_to(REPORTS.parents[1]))


if __name__ == "__main__":
    main()
