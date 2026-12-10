# Havada El Hareketleriyle Yazı ve Kutu Kontrolü: Proje Planı

10 Aralık 2026

## Özet

Webcam'den elini takip eden, havada kutu açıp büyütebildiğin ve içine parmağınla yazdığın yazıyı gerçek metne çeviren bir tarayıcı uygulaması yapıyoruz. Elin noktalarını hazır bir model buluyor. Asıl iş, bu noktalardan "tuttu", "çekti", "kalemi kaldırdı" kararlarını çıkarmak.

- **El takibi ve arayüz:** TypeScript, Vite, MediaPipe Hand Landmarker ve Canvas. Hepsi tarayıcıda çalışır.
- **Yazıyı metne çevirme:** bilgisayarında çalışan küçük bir Python servisi (FastAPI). İlk motor Windows'un Türkçe el yazısı tanıyıcısı, sonraki motor senin eğittiğin model.
- **"Kalem bastı" sinyali:** başparmakla işaret parmağını birleştirmek (pinch). Tek kamera, parmağın ekrana doğru ne kadar ilerlediğini güvenilir ölçemiyor. Pinch ise videonda çok net ayrışıyor.
- **İlk kullanılabilir sürüm:** Faz 0-5. Faz 6 kendi tanıma modelin, Faz 7 ek özellikler.

## Videondaki hareketler

Videoda üç hareket var ve üçü de bu yöntemle ayırt edilebiliyor. 8,6 saniyelik kaydı MediaPipe'ın el modelinden geçirdim. İki elin de havada olduğu 0,9-7,4 saniye arasında model iki eli de her karede buldu.

| Süre (sn) | Hareket | Eller arası mesafe (piksel) | Uygulamadaki karşılığı |
|---|---|---|---|
| 1,0-3,5 | İki elde pinch, uçlar birleşik başlayıp yana açılıyor | 30 → 363 | Yeni kutu açma |
| 3,7-5,6 | İki elle "L" yapıp kadraj kurma, sonra daraltma | 294 → 51 | Kutuyu kadraja oturtma, daraltınca küçültme |
| 5,9-7,2 | Ortada pinch, sonra elleri açarak ayırma | 29 → 388 | Büyütme ve bırakma (bu benim yorumum, farklı düşündüysen değiştir) |

![Sol elin pinch oranı](docs/pinch-orani.png)

Kaynak: WIN_20261210_01_12_34_Pro.mp4, MediaPipe el modeli, 15 FPS. Mavi: gerçek tutma, kırmızı: yanlış tutma.

Ölçümden çıkan ve planı etkileyen üç sonuç:

1.  **Kamera saniyede 15 kare vermiş.** Bir harfi 0,4 saniyede yazarsan elinde yalnızca 6 nokta olur, 30 FPS'te 12. Kutu hareketleri için 15 yeter, yazı için yetmez. Muhtemel neden loş ışık: kamera pozlamayı uzatınca FPS düşer. Faz 0'ın ilk işi bunu çözmek.
2.  **Pinch net ayrışıyor.** Tutarken oran 0,07-0,23 arasında, el açıkken 0,90'ın üstünde.
3.  **Gevşek el de pinch gibi görünüyor.** Videonun ilk yarım saniyesinde elin göğsünün önünde boş dururken oran 0,14-0,25. Elini indirirken 7,4. saniyede bir karelik yanlış pinch daha var. Sadece mesafeye bakan kod burada kendi kendine kutu tutar.

Üçüncü sorunu çözen kural: pinch'in başlaması için orta, yüzük ve serçe parmağın açık olması ve durumun art arda iki kare sürmesi. Bu kuralla videoda her elde tam iki pinch kalıyor, yanlış pinch kalmıyor. Eşikler tek videodan çıktığı için başlangıç değeridir.

## Sistem nasıl çalışıyor

Zincirin her halkası öncekinin çıktısını biraz daha anlamlı hale getirir: piksel, nokta, sinyal, karar, eylem, metin. Yapay zeka yalnızca iki halkada var: el noktalarını bulmak ve yazıyı tanımak. Aradaki her şey geometri ve mantık.

![Kameradan metne işlem zinciri](docs/zincir.png)

[MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) hakkında bilmen gerekenler:

- İçinde iki model var. Biri görüntüde avucu bulur, diğeri kırpılmış el üzerinde 21 nokta çıkarır.
- Videoda her karede avuç aramaz. Önceki karedeki konumdan devam eder, eli kaybedince yeniden arar. Detection + tracking ayrımının aynısı.
- x ve y, görüntüye göre 0-1 arasındadır. z ise bileğe göre derinliktir, yani elin kameraya uzaklığını söylemez.
- Google'ın Pixel 6 ölçümünde bir kare GPU'da yaklaşık 12 ms sürüyor. 30 FPS için kare başına 33 ms'n var.

## Teknoloji seçimleri

Etkileşim tarayıcıda, ML Python'da. Bu ayrım hem arayüzü kolaylaştırıyor hem de yazı tanıma motorunu sonradan değiştirmeni sağlıyor.

| İş | Seçim | Neden | Elenen seçenek |
|---|---|---|---|
| Arayüz | TypeScript + Vite | Metin, imleç, kopyalama tarayıcıda hazır. Demo GitHub Pages'te portfolyona konabilir. | Python + OpenCV: takip aynı kolaylıkta, ama bütün arayüzü elle çizersin. |
| El takibi | `@mediapipe/tasks-vision` | Eğitim gerektirmez, iki eli gerçek zamanlı izler. | Kendi YOLO-pose modelin: büyük etiketleme işi, bu projeye katkısı az. |
| Çizim | Canvas 2D (mürekkep, iskelet) + DOM (kutu, metin) | Saniyede 60 kez çizilen şeyle düzenlenebilir metni ayırır. | React, Three.js: ilk sürümde gerekmiyor. |
| Titreme giderme | 1€ filter | İki parametreli, elle yazılacak kadar kısa. | Hareketli ortalama: titremeyi azaltırken yazıyı geciktirir. |
| Yazı tanıma | Python + FastAPI, değiştirilebilir motor | ML tarafı bildiğin dilde kalır. | Chrome'un [Handwriting Recognition API](https://developer.chrome.com/docs/web-platform/handwriting-recognition)'si: ChromeOS'ta metin için yalnızca İngilizce. Windows desteği belgede geçmiyor. |
| Test | Vitest + kayıtlı videolar | Kamera karşısına geçmeden aynı hareketi tekrar tekrar denersin. | Sadece elle deneme: bir eşiği düzeltirken diğerini bozduğunu fark etmezsin. |

## Temel kavramlar

Projenin zor kısmı model değil, gürültülü noktalardan kararlı kararlar çıkarmak. Aşağıdaki kavramlar bunun için yeterli.

### Pinch oranı

Başparmak ucu (4) ile işaret parmağı ucu (8) arasındaki mesafeyi, bilek (0) ile orta parmak kökü (9) arasındaki mesafeye böleriz. Bölmezsek kameraya yaklaştığında aynı hareket farklı sayı verir.

```text
pinch = |p4 - p8| / |p0 - p9|
```

### Hysteresis

Tek eşik kullanırsan oran eşiğin etrafında titrerken sistem art arda tutup bırakır. Çözüm iki eşik: 0,25'in altında tutma başlar, 0,40'ın üstünde biter. Arada kalınca önceki durum korunur.

### Parmak açıklığı koşulu

Orta, yüzük ve serçe parmağın her biri için uç-bilek mesafesini orta eklem-bilek mesafesine böler, üçünün ortalamasını alırız. Videonda gerçek pinch'lerde bu değer 1,3 civarında, gevşek elde 0,92-1,11. Tutmanın başlaması için 1,15 üstünü şart koşuyoruz. Tutma başladıktan sonra bu koşula bakmıyoruz.

### 1€ filter

El yavaşken çok, hızlıyken az yumuşatan bir low-pass filter. Böylece dururken titreme, yazarken gecikme azalır. [Yazarının önerdiği ayar sırası](https://gery.casiez.net/1euro/): önce beta = 0 ve mincutoff = 1 Hz ile eli sabit tutup titremeyi gider, sonra hızlı hareket ederken beta'yı artırıp gecikmeyi düşür.

### State machine ve yakalama

Her elin bir durumu vardır: yok, geziniyor, tutuyor. Tutma nerede başladıysa ne yapılacağı o anda belirlenir ve bırakana kadar değişmez. Kenarı çekerken elin kutunun içine girse bile yazmaya başlamaz.

| Tutma nerede başladı | El | Eylem |
|---|---|---|
| Boşlukta, iki el birbirine yakın | İki | Yeni kutu. Yatay çekersen tek satırlık kutu, çapraz çekersen eller iki köşe olur. |
| Kenar veya köşe | Tek | O tarafı çekerek büyütme, küçültme |
| Üst şerit | Tek | Taşıma |
| Kutunun içi | Tek | Yazma |
| Aynı kutu, iki el 300 ms içinde | İki | Zoom. Ölçek = şimdiki mesafe / başlangıçtaki mesafe |
| "L" kadrajı, yarım saniye sabit | İki | Kutuyu kadrajın içine oturtma |

Telefondaki gibi tek elle zoom'u bilerek koymadım. Parmakları açmak aynı zamanda "bırak" demek olduğu için ikisi çakışıyor. İki elle zoom, videonda zaten yaptığın hareket.

### Kalem indi, kalem kalktı

Havada yazmanın en zor problemi bu, çünkü dokunulan bir yüzey yok.

| Yöntem | Artısı | Eksisi | Plandaki yeri |
|---|---|---|---|
| Pinch = kalem basılı | Videonda net ayrışıyor | Kalem tutar gibi yazarsın, tek parmakla değil | Faz 4, varsayılan |
| İşaret parmağı açık = yaz, avuç açık = kaldır | Tek parmakla yazma hissi | Her harf arasında el pozu değiştirmek yavaş | Faz 7 |
| Parmağı ileri itme | Hayal ettiğine en yakın | Derinlik ancak elin piksel boyutundan tahmin edilir. Videonda iki eli yana çekerken sol elin boyutu 132'den 148 piksele çıktı. Bunun ne kadarı mesafe, ne kadarı açı, tek kameradan ayrılmıyor. | Faz 7, deney |
| Hızdan öğrenen model | En doğal yazma | [air-drawing](https://github.com/Haixing-Hu/air-drawing) projesinin yazarı gerçek zamanlı tahminde kötü sonuç alıp çift yönlü LSTM'e geçmiş | Faz 7, ML deneyi |

Pinch'i bırakırken parmaklar açıldığı için çizginin sonunda küçük bir kuyruk oluşur. Çözüm: oran 0,25 ile 0,40 arasındayken gelen noktalar geçici tutulur. Kalem kalkarsa silinir, oran geri düşerse çizgiye eklenir.

## El yazısını metne çevirme

İlk motor Windows'un kendi tanıyıcısı, çünkü Türkçe biliyor, internetsiz çalışıyor ve çizgiyi sırasıyla okuyor. Yazı tanımanın iki türü var. Offline tanıma bitmiş bir resme bakar (OCR). Online tanıma ise kalemin izlediği yolu, yani noktaları zaman sırasıyla kullanır. Sende bu yol zaten olduğu için online tanıma daha uygun.

| Motor | Girdi | Türkçe | Nerede çalışır | Plandaki yeri |
|---|---|---|---|---|
| Windows Ink (`InkRecognizerContainer`) | Çizgi | Var, [tr-TR tanıyıcısı listede](https://learn.microsoft.com/en-us/uwp/api/windows.ui.input.inking.inkrecognizer.name) | Bilgisayarında | Faz 5, ilk motor |
| Kendi modelin (BiLSTM + CTC) | Çizgi | Kendi verinle | Bilgisayarında, sonra tarayıcıda ONNX ile | Faz 6 |
| [TrOCR](https://huggingface.co/microsoft/trocr-base-handwritten) | Resim | Hazır ağırlıklar IAM (İngilizce) ile eğitilmiş | Bilgisayarında, GPU ile | Faz 6, karşılaştırma |
| Görüntü okuyan bir LLM API'si | Resim | Denemek gerekir | İnternet, ücretli | Yedek |
| [ML Kit Digital Ink](https://developers.google.com/ml-kit/vision/digital-ink-recognition) | Çizgi | 300'den fazla dil | Yalnızca Android ve iOS | Telefon sürümü yaparsan |

**Henüz doğrulanmayan nokta:** Microsoft'un [örnekleri](https://learn.microsoft.com/en-us/windows/uwp/ui-input/convert-ink-to-text) UWP uygulamaları için yazılmış. Python'dan `winrt-Windows.UI.Input.Inking` paketiyle çağırmayı denemedik. Bu yüzden Faz 0'da test ediliyor. Çalışmazsa aynı işi küçük bir C# uygulaması yapar, projenin geri kalanı değişmez.

### Ne zaman metne dönüşecek

Kalemin her kalkışında hemen çevirmek işe yaramaz. "i"nin noktası, "ş"nin kuyruğu ve "t"nin çizgisi için de kalem kalkar. Bu yüzden iki aşama var:

1.  **Önizleme:** kalem kalktıktan 400 ms sonra satırdaki bütün çizgiler servise gider, sonuç soluk yazıyla görünür. Yeni çizgi başlarsa bekleyen istek iptal edilir.
2.  **Kesinleştirme:** elini kutudan çektiğinde ya da avucunu açtığında mürekkep silinir, metin kutuya yerleşir.
3.  **Düzeltme:** Windows tanıyıcısı adayları güven sırasıyla döndürüyor. İlk üçü kelimenin altında çıkar, pinch ile seçersin.

## Mimari

Tek önemli kural: signals, gestures ve scene klasörleri kamera, DOM veya MediaPipe bilmez. Sayı alır, sayı veya olay döndürür. Bu sayede kaydedilmiş el noktalarıyla otomatik test edilirler. Claude Code senin yerine el sallayamayacağı için bu testler şart.

```text
airbox/
  CLAUDE.md
  PLAN.md
  docs/            plandaki görseller
  web/
    src/
      capture/     kamera veya video dosyası, FPS ölçümü
      tracking/    MediaPipe sarmalayıcısı, çıktısı HandFrame
      signals/     1€ filter, pinch oranı, parmak açıklığı
      gestures/    el başına state machine, çıktısı olaylar
      scene/       kutular, hit test, boyutlandırma, zoom
      ink/         çizgi toplama, kuyruk kırpma, çizim
      recognize/   servise istek, önizleme ve kesinleştirme
      debug/       canlı grafik, eşik ayarları, kayıt
    tests/
      fixtures/    kaydedilmiş el noktaları (JSON)
  server/
    app.py         FastAPI, POST /recognize
    engines/       windows_ink.py, trocr.py, own_model.py
  ml/              Faz 6: veri, eğitim, değerlendirme
  samples/         test videoları, git'e girmez
```

Katmanlar arasında dolaşan veri:

```typescript
type Point = { x: number; y: number };
type HandFrame = { t: number; hand: 'left' | 'right'; points: Point[] }; // 21 nokta
type GestureEvent = {
  type: 'pinchStart' | 'pinchMove' | 'pinchEnd';
  hand: 'left' | 'right';
  at: Point; // iki parmak ucunun ortası
  t: number;
};
type Stroke = { points: { x: number; y: number; t: number }[] };

// POST /recognize
type RecognizeRequest = { lang: 'tr'; strokes: Stroke[] };
type RecognizeResponse = { candidates: string[] };
```

## Fazlar

Her faz tek başına çalışan bir şey bırakır ve "bitti" koşulu sağlanmadan sonrakine geçilmez. Süreler 2-3 saatlik oturum cinsinden kaba tahmin. Faz 0-5 toplamı yaklaşık 10 oturum.

### Faz 0: Risk testleri (1 oturum)

- **Yapılacak:** kameranın gerçek FPS'ini ölçen tek sayfa. Işığı artırıp 1280×720'de 30 FPS iste. Windows'ta Türkçe dil seçeneklerinden el yazısı tanımayı indir, fareyle çizilen kelimeyi metne çeviren küçük bir script yaz.
- **Öğreneceğin:** pozlama ile FPS ilişkisi, çizgi verisinin yapısı.
- **Bitti:** kamera en az 25 FPS veriyor. Fareyle yazılan "merhaba", "şeker" ve "ığdır" tanınıyor, ya da yedek motora karar verildi.
- **Durum (10 Aralık 2026):** Windows Ink koşulu sağlandı. FPS koşulu **Faz 4'ün başına ertelendi**: kamera otomatik pozlamada 15 FPS veriyor, manuel 31 ms'de 30 FPS veriyor ama görüntü kararıyor. Kutu hareketleri için 15 FPS yeterli. Ayrıntılar `docs/faz0-sonuclar.md` içinde.

### Faz 1: Eli görmek (1 oturum)

- **Yapılacak:** kamera veya video dosyasından okuma, el iskeletini çizme, ayna görüntüsü, FPS göstergesi, noktaları JSON'a kaydetme.
- **Öğreneceğin:** 21 noktanın numaraları, normalize koordinat, görüntü aynalanınca sağ ve sol etiketinin neden ters döndüğü.
- **Bitti:** kendi videon açıldığında iki el 0,9-7,4 saniye arasında kesintisiz izleniyor ve kaydı fixtures/ altında.

### Faz 2: Sinyalden karara (2 oturum)

- **Yapılacak:** pinch oranı, parmak açıklığı, iki eşik, iki kare kuralı, 1€ filter. Oranı canlı çizen ve eşikleri kaydırıcıyla değiştiren debug paneli.
- **Öğreneceğin:** normalizasyon, hysteresis, titreme ile gecikme arasındaki denge.
- **Bitti:** videonun kaydıyla çalışan otomatik test geçiyor. Beklenen tutmalar (±0,15 sn): sol el 1,12-3,66 ve 6,00-6,40, sağ el 1,06-3,60 ve 5,92-6,40. Başka tutma yok.

### Faz 3: Kutu (2 oturum)

- **Yapılacak:** iki elle kutu açma, kenardan çekme, taşıma, iki elle zoom, "L" kadrajı. Tutulabilecek kenar yaklaşınca parlasın. Kenarların tutma alanı en az 40 piksel olsun.
- **Öğreneceğin:** hit test, yakalama, ölçeği sabit bir merkeze göre uygulama.
- **Bitti:** klavye ve fareye dokunmadan kutu açıp sağ kenarından büyütüyor, taşıyor ve zoom yapabiliyorsun. El kaybolursa kutu son yerinde kalıyor.

### Faz 4: Yazma (2 oturum)

- **Ön koşul (Faz 0'dan ertelendi):** yazma ortamında kamera en az 25 FPS veriyor ve el seçiliyor. Önden ışık, gün ışığı ya da harici webcam ile `web/fps.html` sayfasında ölçülür.
- **Yapılacak:** kutu içinde pinch ile çizgi, kuyruk kırpma, yumuşak çizgi görünümü, geri alma, silme. Küçük el hareketini ekranda büyüten bir kazanç ayarı.
- **Öğreneceğin:** kalem indi/kalktı problemi, çizginin eşit aralıklı yeniden örneklenmesi (resampling).
- **Bitti:** havada yazdığın "merhaba"yı başka biri ekrandan okuyabiliyor, harfler arasında istenmeyen bağlantı yok.

### Faz 5: Metne çevirme (2 oturum)

- **Yapılacak:** FastAPI servisi, Windows Ink motoru, önizleme, kesinleştirme, aday seçme.
- **Öğreneceğin:** online ve offline tanıma farkı, istek iptali, CER (karakter hata oranı).
- **Bitti:** 20 kelimelik sabit Türkçe listede en az 15 kelime ilk adayda doğru. Sonuç her ölçümde dosyaya yazılıyor. Hedef sayı ilk ölçümden sonra güncellenir.

### Faz 6: Kendi modelin (4+ oturum)

- **Yapılacak:** uygulama bir kelime gösterir, sen havada yazarsın, çizgi ve etiket kaydolur. Önce tek harf sınıflandırıcı, sonra kelime için BiLSTM + CTC. Girdi özellikleri: dx, dy, hız, kalem durumu. Augmentation: ölçek, eğim, titreme, hız. Model ONNX'e çevrilip tarayıcıda çalışır.
- **Öğreneceğin:** sekans modelleme, CTC, az veriyle eğitim, adil karşılaştırma.
- **Bitti:** kendi modelin, Windows Ink ve TrOCR aynı test setinde CER ile karşılaştırıldı. Test seti ayrı günlerde kaydedildi. Aynı oturumun kayıtları eğitim ve teste bölünürse sonuç olduğundan iyi çıkar.

### Faz 7: Ek özellikler

Birbirinden bağımsız, istediğini seç:

- Pinch'siz yazma: parmağı ileri itme veya hızdan öğrenen model
- Çizilen daire, ok ve dikdörtgeni düzgün şekle çevirme
- Üstünü karalayınca kelimeyi silme
- Birden çok kutu, kutuları okla bağlama, küçük bir beyaz tahta
- Kutudaki metni bir LLM'e gönderip cevabı yeni kutuda gösterme
- Three.js ile kutuyu derinlikte döndürme
- GitHub Pages demosu (Faz 6'daki tarayıcı modeli gerekir, Windows Ink orada çalışmaz)

## Riskler

En büyük iki risk düşük FPS ve Windows Ink'in Python'dan çağrılması. İkisi de bu yüzden Faz 0'da.

| Risk | Nasıl fark edersin | Önlem |
|---|---|---|
| Kamera 15 FPS'te kalır | Yazı köşeli çıkar | Daha çok ışık, kamera ayarında pozlamayı kısaltma, gerekirse harici webcam |
| Windows Ink Python'dan çalışmaz | Faz 0 testi hata verir | C# servisi, olmazsa LLM API'si |
| Havada yazı tanıyıcıyı zorlar | Fareyle yazılan tanınır, havada yazılan tanınmaz | Ayrık ve büyük yazma, filtre ayarı, Faz 6'da kendi verin |
| Eller yaklaşınca sağ ve sol karışır | Kutu bir elden diğerine atlar | Eli etiketle değil, önceki konuma en yakın olmasıyla eşleştirme |
| Tarayıcı takılır | Mürekkep elin gerisinde kalır | MediaPipe çağrısı [ana thread'i bloklar](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker/web_js). Önce ölç, gerekirse Web Worker'a taşı. |
| Kol yorulur | Birkaç dakikada bırakırsın | Dirsek masada yazma, kazanç ayarıyla küçük hareketi büyütme |

## Çalışma düzeni

Test videosu: `samples/WIN_20261210_01_12_34_Pro.mp4`. Çalışma kuralları `CLAUDE.md` içinde.

Her fazı ayrı bir oturumda ve ayrı bir git branch'inde yap. Bir şey bozulursa önce o anı videoya al. Aynı kaydı tekrar oynatmak, hatayı tarif etmekten çok daha hızlı çözdürür.

## Kaynaklar

- [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker): model yapısı, koordinatlar, süreler
- [1€ filter](https://gery.casiez.net/1euro/): algoritma ve ayar yöntemi
- [Windows Ink ile yazı tanıma](https://learn.microsoft.com/en-us/windows/uwp/ui-input/convert-ink-to-text): dil paketi kurulumu, örnek kod
- [Windows tanıyıcı dilleri](https://learn.microsoft.com/en-us/uwp/api/windows.ui.input.inking.inkrecognizer.name): tr-TR dahil liste
- [Chrome Handwriting Recognition API](https://developer.chrome.com/docs/web-platform/handwriting-recognition): dil sınırları
- [air-drawing](https://github.com/Haixing-Hu/air-drawing): kalem indi/kalktı tahmini yapan benzer proje
