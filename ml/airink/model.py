"""Sekans kodlayıcı: iki yönlü GRU. Harf sınıflandırıcı bunun üstüne havuzlama + sınıf katmanı koyar.
6c'deki kelime modeli (CTC) aynı kodlayıcıyı kullanacak; harfte öğrenilen ağırlıklar oraya taşınabilir.
"""

from __future__ import annotations

import numpy as np
import torch
from torch import nn

from .features import N_FEATURES


def reverse_padded(x: torch.Tensor, lengths: torch.Tensor) -> torch.Tensor:
    """Her sekansı kendi uzunluğu içinde ters çevirir; dolgu yerinde kalır. (B, T, C)"""
    t = torch.arange(x.shape[1], device=x.device)[None, :]
    idx = lengths[:, None] - 1 - t
    idx = torch.where(idx >= 0, idx, t)
    return x.gather(1, idx.unsqueeze(-1).expand(-1, -1, x.shape[2]))


class Encoder(nn.Module):
    """İki yönlü GRU, katman katman. Ters yön sekans kendi içinde çevrilerek çalışır; dolgu geçerli çıktıları etkilemez.
    pack_padded_sequence kullanılmıyor: bu boyutta adım başına ~10 kat yavaş (Windows, RTX 4060) ve ONNX'e zor çıkıyor."""

    def __init__(self, hidden: int, layers: int, dropout: float):
        super().__init__()
        dims = [N_FEATURES] + [2 * hidden] * (layers - 1)
        self.fwd = nn.ModuleList(nn.GRU(d, hidden, batch_first=True) for d in dims)
        self.bwd = nn.ModuleList(nn.GRU(d, hidden, batch_first=True) for d in dims)
        self.drop = nn.Dropout(dropout)
        self.out_dim = 2 * hidden

    def forward(self, x: torch.Tensor, lengths: torch.Tensor) -> torch.Tensor:
        h = x
        for i, (f, b) in enumerate(zip(self.fwd, self.bwd)):
            if i > 0:
                h = self.drop(h)
            yf, _ = f(h)
            yb, _ = b(reverse_padded(h, lengths))
            h = torch.cat([yf, reverse_padded(yb, lengths)], dim=-1)
        return h  # (B, T, 2H); dolgu konumlarındaki değerler anlamsız, maskelenmeli


class LetterNet(nn.Module):
    def __init__(self, classes: int, hidden: int, layers: int, dropout: float):
        super().__init__()
        self.enc = Encoder(hidden, layers, dropout)
        self.drop = nn.Dropout(dropout)
        self.head = nn.Linear(self.enc.out_dim, classes)

    def forward(self, x: torch.Tensor, lengths: torch.Tensor) -> torch.Tensor:
        y = self.enc(x, lengths)
        mask = (torch.arange(x.shape[1], device=x.device)[None, :] < lengths[:, None]).unsqueeze(-1)
        pooled = (y * mask).sum(1) / lengths[:, None].clamp(min=1)  # maskeli ortalama
        return self.head(self.drop(pooled))


def pad(seqs: list[np.ndarray]) -> tuple[torch.Tensor, torch.Tensor]:
    lengths = torch.tensor([len(s) for s in seqs])
    x = torch.zeros(len(seqs), int(lengths.max()), seqs[0].shape[1])
    for i, s in enumerate(seqs):
        x[i, : len(s)] = torch.from_numpy(s)
    return x, lengths
