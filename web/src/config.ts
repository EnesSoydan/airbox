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
} as const;
