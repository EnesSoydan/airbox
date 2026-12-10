# Faz 2 sonuçları

10 Aralık 2026

## Bitti koşulu

Test: `web/tests/gestures.test.ts`, kayıt: `hands-WIN_20261210_01_12_34_Pro.json`.

| El | Beklenen (±0,15 sn) | Bulunan |
|---|---|---|
| Sol | 1,12-3,66 · 6,00-6,40 | 1,13-3,67 · 6,02-6,42 |
| Sağ | 1,06-3,60 · 5,92-6,40 | 1,07-3,53 · 5,93-6,42 |

Başka tutma yok. Sağ elin ilk bitişi, `endAbove` 0,30'a indikten sonra 3,62 sn'den 3,53 sn'ye çekildi.

## Eşikler (`web/src/config.ts`)

| Ayar | Değer | Nereden |
|---|---|---|
| startBelow | 0,25 | PLAN |
| endAbove | **0,30** | PLAN'da 0,40'tı. Kamerada bırakmak için parmakları fazla ayırmak gerekiyordu. 0,30'da tutarken kopma olmadı. |
| minOpenness | 1,15 | PLAN. Gevşek eli (0-0,5 sn) ve inen eli (7,4 sn) eliyor. |
| startFrames | 2 | PLAN |
| lostGraceFrames | 2 | Yeni. Tek karelik MediaPipe kaybı tutmayı koparmasın. |
| oneEuro.minCutoff | 1 Hz | PLAN |
| oneEuro.beta | **0,01** | PLAN'da 0'dı. Hızlı harekette tutma noktası 44 px geride kalıyordu, 0,01 ile 16 px. |

## Kamera denemesi (kullanıcı)

- Tutma başlıyor. Gevşek el ve yumrukta tutma başlamıyor.
- `endAbove` 0,30 ile bırakma rahat, tutarken kopma yok.
- Sabit tutarken titreme ve hızlı harekette gecikme kabul edilebilir.
