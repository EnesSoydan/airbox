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
  /** Faz 3: kutular. Uzunluklar video pikseli (1280×720), süreler saniye. */
  scene: {
    /** Kenar ve köşenin toplam tutma kalınlığı; kenar çizgisinin iki yanına yarısı. */
    edgeGrabPx: 40,
    /** Üst kenardan itibaren bu derinliğe kadar tutmak taşıma demek. */
    moveStripPx: 60,
    /**
     * İki elin aynı işe ait sayılması için tutmalar arası en uzun süre: yeni kutu ve taşımadan zoom'a geçiş.
     * İçeriden tutan elin zoom'a dönmesinde süre sınırı yok.
     */
    twoHandWindowSec: 0.3,
    /** Yeni kutu için iki tutma noktası arasındaki en uzun mesafe. Videoda 30-75 px. */
    newBoxMaxStartPx: 120,
    /** Yeni kutu açılırken eller arası dikey fark bundan küçükse kutu tek satır olur. */
    lineSnapPx: 80,
    /** Tek satırlık kutunun yüksekliği. */
    lineHeightPx: 120,
    /** Kutunun en küçük boyutu; yeni kutu bundan küçük bırakılırsa silinir. */
    minWidthPx: 80,
    minHeightPx: 60,
    /** Faz 5b: kesinleştirmeden sonra kutunun altında gösterilen aday sayısı ve düğme yüksekliği. */
    candidateCount: 3,
    candidatePx: 40,
  },
  /**
   * Faz 3b: L kadrajı. Oranlar el boyuna göre, açılar derece.
   * Örnek videoda L pozu (3,7-5,6 sn): işaret 1,30-1,37, öteki parmaklar 0,62-0,79,
   * başparmak 0,78-1,11, açı 59-94°. Gevşek el (0,2 sn): işaret 1,15, öteki 0,94, başparmak 0,71, açı 44°.
   */
  frame: {
    /** İşaret parmağı uç-bilek / orta eklem-bilek bunun üstünde olmalı (parmak düz). */
    indexExtMin: 1.25,
    /** Orta, yüzük, serçe açıklığı bunun altında olmalı (parmaklar kıvrık). */
    othersOpennessMax: 0.85,
    /** Başparmak ucu-işaret kökü / el boyu bunun üstünde olmalı (başparmak açık). */
    thumbSpreadMin: 0.7,
    /** Başparmak (2→4) ile işaret (5→8) arasındaki açı bu aralıkta olmalı. */
    angleMinDeg: 45,
    angleMaxDeg: 120,
    /** Bir elin L sayılması için art arda kaç kare L görülmeli. */
    startFrames: 2,
    /** L sayılan el kaç kare L dışı görülünce L'den çıkar. */
    endFrames: 2,
    /** İki el bu kadar süre L'de durmalı ki kadraj başlasın (saniye). */
    stableSec: 0.5,
    /** Bu sürede her köşe ilk yerinden en fazla bu kadar oynayabilir (piksel). Videoda 24-27 px. */
    stablePx: 40,
  },
  /** Faz 4: yazma. Uzunluklar video pikseli. */
  ink: {
    /**
     * Kalem (yalnızca yazarken; kutu işlemleri pinch eşikleriyle kalır). Kamerada yarım açılan elle kalem
     * kalkmıyordu: tutma 0,30'da bittiği için harfler birbirine bağlanıyordu.
     * - Oran penUpAbove'u aşınca kalem kalkar; tutma sürse de çizilmez.
     * - Aynı tutmada kalem, oran penDownBelow'un altına inince yeniden iner.
     * - Kuyruk kırpma: oran penDownBelow'un üstündeki noktalar bekletilir. Oran geri inerse çizgiye eklenir,
     *   kalem kalkarsa atılır. Böylece tutmanın başındaki kapanma kareleri de çizginin başı olur.
     */
    penDownBelow: 0.18,
    penUpAbove: 0.25,
    /** Çizgi bu aralıkla eşit noktalara bölünür (çizim ve tanıyıcı için). */
    resampleStepPx: 4,
    /** Kazanç: mürekkep = çapa + (el − çapa) × kazanç. 1: el nereye, mürekkep oraya. */
    gain: 1,
    /** Kalem bundan uzun süre kalkık kalırsa yeni çizginin başı yeni çapa olur (saniye). */
    gainResetSec: 1.5,
    /** Çizgi kalınlığı (ekranda, zoom 1'de). */
    lineWidthPx: 6,
    /** Üst şeritteki geri al / sil düğmelerinin kenar uzunluğu. Şeridin kenar bandından aşağı kalan 40 px'e sığar. */
    buttonPx: 36,
  },
  /** Faz 5: metne çevirme. Süreler saniye. */
  recognize: {
    /** Kalem kalktıktan bu kadar sonra önizleme isteği gider (yeni çizgi başlamazsa). */
    previewDelaySec: 0.4,
    /** Yazan el kutunun dışında ya da görünmez bu kadar kalırsa yazı kesinleşir. */
    commitAwaySec: 0.6,
    /** "Kutunun dışında": kutu kenarından bu kadar uzakta (kenar bandı içi sayılmaz). */
    commitMarginPx: 20,
  },
} as const;

export type RecognizeParams = { -readonly [K in keyof typeof config.recognize]: number };
export type InkParams = { -readonly [K in keyof typeof config.ink]: number };
export type FrameParams = { -readonly [K in keyof typeof config.frame]: number };
export type SceneParams = { -readonly [K in keyof typeof config.scene]: number };
export type PinchParams = { -readonly [K in keyof typeof config.pinch]: number };
export type OneEuroParams = { -readonly [K in keyof typeof config.oneEuro]: number };
