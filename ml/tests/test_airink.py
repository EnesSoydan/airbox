"""ml/airink testleri. Çalıştır: ml\\.venv\\Scripts\\python -m pytest ml/tests -q
Gerçek örneklere (samples/, git dışı) bağlı değil; küçük elle yazılmış çizgilerle çalışır.
"""

import json
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from airink.augment import augment  # noqa: E402
from airink.config import LETTERS, SYNTH  # noqa: E402
from airink.data import load_file, load_samples, to_strokes  # noqa: E402
from airink.features import N_FEATURES, features, normalize, resample_stroke  # noqa: E402
from airink.synth import make_word  # noqa: E402


def line(x0, y0, x1, y1, n=11, t0=0.0, dt=0.033):
    return np.column_stack([np.linspace(x0, x1, n), np.linspace(y0, y1, n), t0 + np.arange(n) * dt])


# "t" harfi: dikey çizgi, sonra yatay çizgi (piksel, y aşağı)
T_LETTER = [line(100, 100, 100, 300), line(60, 160, 140, 160, t0=1.0)]


def test_json_cizgileri_saniyeye_cevrilir_bos_cizgi_atilir():
    s = to_strokes([{"points": [{"x": 1, "y": 2, "t": 1500}]}, {"points": []}])
    assert len(s) == 1 and s[0].tolist() == [[1, 2, 1.5]]


def test_normalize_yukseklik_1_sol_ust_0_oran_korunur():
    n = normalize(T_LETTER)
    allp = np.concatenate(n)
    assert allp[:, 0].min() == pytest.approx(0) and allp[:, 1].min() == pytest.approx(0)
    assert allp[:, 1].max() == pytest.approx(1)
    assert allp[:, 0].max() == pytest.approx(80 / 200)
    assert allp[:, 2].min() == pytest.approx(0)


def test_yatay_cizgide_genislik_kullanilir():
    n = normalize([line(0, 0, 100, 5)])
    assert np.concatenate(n)[:, 0].max() == pytest.approx(1)


def test_resample_esit_aralik_uclar_korunur_zaman_ara_degerlenir():
    s = np.array([[0, 0, 0.0], [1, 0, 1.0], [1, 1, 2.0]])
    r = resample_stroke(s, 0.25)
    assert len(r) == 9
    assert r[0].tolist() == [0, 0, 0] and r[-1].tolist() == [1, 1, 2]
    assert np.allclose(np.linalg.norm(np.diff(r[:, :2], axis=0), axis=1), 0.25)
    assert r[4].tolist() == pytest.approx([1, 0, 1])


def test_tek_nokta_ve_sifir_uzunluk():
    assert resample_stroke(np.array([[3, 4, 0.0]]), 0.1).shape == (1, 3)
    assert resample_stroke(np.array([[3, 4, 0.0], [3, 4, 0.1]]), 0.1).shape == (1, 3)


def test_ozellikler_kalem_kalkti_ve_atlama():
    f = features(T_LETTER)
    assert f.shape[1] == N_FEATURES and f.dtype == np.float32
    pen = f[:, 2]
    assert pen.sum() == 1 and pen[0] == 0
    j = int(np.argmax(pen))
    # İkinci çizginin ilk noktası: dikey çizginin altından (0.2, 1) yatayın soluna (0, 0.3) atlama
    assert f[j, 0] == pytest.approx(-0.2, abs=1e-5) and f[j, 1] == pytest.approx(-0.7, abs=1e-5)
    # Dikey çizgide kayma sabit adım, aşağı doğru
    assert np.allclose(f[1:j, 1], 0.04, atol=1e-5) and np.allclose(f[1:j, 0], 0, atol=1e-6)
    assert (f[:, 3] >= 0).all()


def test_augment_bicim_korunur_ve_tohumla_tekrarlanir():
    n = normalize(T_LETTER)
    a = augment(n, np.random.default_rng(3))
    b = augment(n, np.random.default_rng(3))
    assert [x.shape for x in a] == [x.shape for x in n]
    assert all(np.array_equal(x, y) for x, y in zip(a, b))
    assert not np.allclose(a[0][:, :2], n[0][:, :2])
    span = np.ptp(np.concatenate(a)[:, 1])
    assert 0.6 < span < 1.4  # okunur kalır


def test_sentetik_kelime_harfleri_soldan_saga_ve_zamanda_sirali():
    bank = {c: [T_LETTER] for c in LETTERS}
    w = make_word("kalem", bank, np.random.default_rng(0))
    assert len(w) == 2 * 5
    starts = [w[i][:, 0].min() for i in range(0, 10, 2)]
    assert starts == sorted(starts)
    t = np.concatenate(w)[:, 2]
    assert (np.diff([s[0, 2] for s in w]) > 0).all() and t.min() >= 0


def test_sentetik_kelime_harf_kutulari():
    bank = {c: [T_LETTER] for c in LETTERS}
    rng = np.random.default_rng(0)
    for ch, (top, bottom) in SYNTH.boxes.items():
        y = np.concatenate(make_word(ch, bank, rng))[:, 1]
        k = 1 + SYNTH.size_jitter
        assert top * k - SYNTH.baseline_jitter - 1e-9 <= y.min() and y.max() <= bottom * k + SYNTH.baseline_jitter + 1e-9
    assert set(SYNTH.boxes) == set(LETTERS)


def test_ornek_dosyalari_ve_faz5_gunu(tmp_path):
    d = tmp_path / "collect" / "2026-12-13" / "10-00-00-letter"
    d.mkdir(parents=True)
    pts = [{"x": 0, "y": 0, "t": 0}, {"x": 1, "y": 1, "t": 33}]
    (d / "001-ş.json").write_text(
        json.dumps({"lang": "tr", "expected": "ş", "strokes": [{"points": pts}], "mode": "letter", "day": "2026-12-13", "session": "10-00-00", "index": 1, "candidates": ["Ş"]}),
        encoding="utf-8",
    )
    f5 = tmp_path / "faz5-2026-12-12T01-21-11"
    f5.mkdir()
    (f5 / "02-şeker.json").write_text(json.dumps({"lang": "tr", "expected": "şeker", "strokes": [{"points": pts}]}), encoding="utf-8")
    (f5 / "03-boş.json").write_text(json.dumps({"lang": "tr", "expected": "boş", "strokes": []}), encoding="utf-8")
    all_ = load_samples(tmp_path)
    assert [(s.expected, s.mode, s.day, s.index) for s in all_] == [("ş", "letter", "2026-12-13", 1), ("şeker", "word", "2026-12-12", 2)]
    assert [s.expected for s in load_samples(tmp_path, mode="letter")] == ["ş"]
    assert load_file(f5 / "03-boş.json") is None


def test_ters_cevirme_dolguya_dokunmaz():
    import torch

    from airink.model import reverse_padded

    x = torch.arange(10.0).reshape(2, 5, 1)
    r = reverse_padded(x, torch.tensor([3, 5]))
    assert r[:, :, 0].tolist() == [[2, 1, 0, 3, 4], [9, 8, 7, 6, 5]]
    assert torch.equal(reverse_padded(r, torch.tensor([3, 5])), x)


def test_dolgu_sonucu_degistirmez():
    import torch

    from airink.model import LetterNet, pad

    torch.manual_seed(0)
    m = LetterNet(29, 16, 2, 0.0).eval()
    short = features(T_LETTER)
    long_ = features([line(0, 0, 50, 300, n=40)])
    x1, l1 = pad([short])
    x2, l2 = pad([short, long_])
    with torch.no_grad():
        assert torch.allclose(m(x1, l1)[0], m(x2, l2)[0], atol=1e-5)
