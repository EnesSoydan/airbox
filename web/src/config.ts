// Projedeki bütün eşikler burada durur. Koda sayı gömme, buraya ekle.

export const config = {
  fps: {
    /** Faz 0 "bitti" koşulu: kamera en az bu kadar FPS vermeli. */
    target: 25,
    /** Gerçek FPS'i hesaplarken bakılan son süre (saniye). */
    windowSec: 2,
    /** Bir kare aralığı ortanca aralığın bu katını aşarsa "düşen kare" sayılır. */
    dropFactor: 1.5,
  },
  tracking: {
    numHands: 2,
    /** Avuç bulma (detection) için en düşük güven. */
    minHandDetectionConfidence: 0.5,
    /** Bulunan elin gerçekten el olduğuna dair en düşük güven. */
    minHandPresenceConfidence: 0.5,
    /** Önceki kareden takibe devam etmek için en düşük güven; altındaysa yeniden arar. */
    minTrackingConfidence: 0.5,
  },
  video: {
    /** Video dosyası işlenirken ileri atlama adımı (saniye). Kare aralığından küçük olmalı. */
    seekStepSec: 1 / 60,
  },
  /** Faz 2: pinch kararı. Değerler tek videodan çıktı, başlangıç değeridir. */
  pinch: {
    /** Oran bunun altına inince tutma başlayabilir. Oran = |p4-p8| / |p0-p9|. */
    startBelow: 0.25,
    /**
     * Tutarken oran bunun üstüne çıkınca tutma biter (hysteresis).
     * 0,40'ta bırakmak için parmakları fazla açmak gerekiyordu; kamerada 0,30 tutarken kopmadı.
     * Örnek videoda tutma sırasındaki en yüksek oran 0,26.
     */
    endAbove: 0.3,
    /** Başlamak için orta, yüzük, serçe parmağın ortalama açıklığı bunun üstünde olmalı. */
    minOpenness: 1.15,
    /** Başlama koşulu art arda kaç kare sürmeli. */
    startFrames: 2,
    /** Tutarken el en fazla kaç kare görünmeyebilir; fazlasında tutma biter. */
    lostGraceFrames: 2,
  },
  /** 1€ filter: tutma noktasının (at) konumunu yumuşatır. Ayar: önce beta=0 ile titremeyi, sonra beta ile gecikmeyi. */
  oneEuro: {
    /** Yavaş hareketteki kesim frekansı (Hz). Küçüldükçe daha çok yumuşatır, daha çok gecikir. */
    minCutoff: 1,
    /**
     * Hız arttıkça kesim frekansını ne kadar artıracağı (px/s başına Hz). Büyüdükçe hızlı harekette gecikme azalır.
     * Faz 2 ölçümü (minCutoff 1, örnek video): beta 0 → en büyük gecikme 44 px, 0,01 → 16 px, 0,05 → 7 px.
     */
    beta: 0.01,
    /** Hız tahmini için kesim frekansı (Hz). */
    dCutoff: 1,
  },
} as const;

export type PinchParams = { -readonly [K in keyof typeof config.pinch]: number };
export type OneEuroParams = { -readonly [K in keyof typeof config.oneEuro]: number };
