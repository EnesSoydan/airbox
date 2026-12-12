"""Faz 6 eğitim ayarları. Bütün eşik ve hiperparametreler burada durur, koda gömülmez."""

from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SAMPLES = ROOT / "samples" / "air"  # git dışı: kendi havada yazı örneklerin
RUNS = ROOT / "ml" / "runs"  # git dışı: eğitilmiş modeller ve önizleme resimleri
REPORTS = ROOT / "docs" / "olcumler"  # git'e girer: ölçüm özetleri

LETTERS = list("abcçdefgğhıijklmnoöprsştuüvyz")


@dataclass
class FeatureParams:
    # Her çizgi yay uzunluğuna göre bu aralıkla yeniden örneklenir (yazı yüksekliği = 1).
    resample_step: float = 0.04
    # Yazı yüksekliği bundan küçükse genişlik kullanılır (yatay bir çizgi, "-" gibi).
    min_height_ratio: float = 0.25
    # Hız özelliği log(1 + v / speed_scale) olarak verilir; v: yükseklik/saniye.
    speed_scale: float = 1.0


@dataclass
class AugmentParams:
    scale: tuple[float, float] = (0.85, 1.15)  # x ve y ayrı ayrı
    shear: float = 0.25  # eğim: x += shear * y
    rotate_deg: float = 8.0
    jitter: float = 0.008  # nokta başına gürültü (yükseklik oranı)
    time_warp: tuple[float, float] = (0.7, 1.4)  # yazma hızı çarpanı


@dataclass
class SynthParams:
    # Harfin dikey yeri: (üst, alt). Taban çizgisi 0, küçük harf üstü -0.5, y aşağı doğru artar.
    boxes: dict[str, tuple[float, float]] = field(
        default_factory=lambda: {
            **{c: (-0.5, 0.0) for c in "acemnorsuvzı"},
            **{c: (-1.0, 0.0) for c in "bdfhklt"},
            **{c: (-0.5, 0.5) for c in "gpy"},
            **{c: (-0.8, 0.0) for c in "iöü"},
            **{c: (-0.5, 0.25) for c in "çş"},
            "ğ": (-0.8, 0.5),
            "j": (-0.8, 0.5),
        }
    )
    gap: tuple[float, float] = (0.06, 0.22)  # harfler arası boşluk (yükseklik oranı)
    pause_sec: tuple[float, float] = (0.15, 0.45)  # harfler arası kalem havada süre
    size_jitter: float = 0.12  # harf başına boy oynaması
    baseline_jitter: float = 0.04


@dataclass
class LetterTrainParams:
    hidden: int = 64
    layers: int = 2
    dropout: float = 0.2
    epochs: int = 150
    batch: int = 64
    lr: float = 3e-3
    weight_decay: float = 1e-4
    augment_copies: int = 8  # her örnekten her turda kaç bozulmuş kopya
    seed: int = 0


FEATURES = FeatureParams()
AUGMENT = AugmentParams()
SYNTH = SynthParams()
LETTER_TRAIN = LetterTrainParams()
