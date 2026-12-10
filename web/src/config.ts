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
} as const;
