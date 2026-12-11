# Faz 3a sonuçları

10 Aralık 2026. L kadrajı (3b) ayrı yapılacak.

## Yapılanlar

- `scene/geometry.ts`: hit test (köşe/kenar > üst şerit > iç), kenar çekme, merkeze göre ölçekleme.
- `scene/scene.ts`: tutma anında eylem kilitlenir: `create`, `resize`, `move`, `write`, `zoom`.
- `debug/renderBoxes.ts`: DOM kutu. Yaklaşan kenar sarı, tutulan kenar turuncu, zoom sırasında mavi.
- Kayıt: "Kaydı başlat" sahneyi sıfırlar, kayıt boş sahneden tekrar oynatılabilir.

## Kurallar

| Tutma nerede başladı | El | Eylem |
|---|---|---|
| Boşlukta, iki el < 120 px, 300 ms içinde | iki | yeni kutu (dikey fark < 80 px ise tek satır) |
| Kenar / köşe | tek | o kenar(lar) parmağı izler |
| Üst şerit (60 px) | tek | taşıma |
| İç | tek | write (Faz 4) |
| Aynı kutu: ilk el içte (süresiz) ya da üst şeritte (300 ms), ikinci el içte veya şeritte | iki | zoom, sabit merkez |
| Aynı kutunun iki kenarı | iki | iki bağımsız kenar çekme |

## Kamera denemesinde bulunan hata

İki kenarı iki elle çekince yalnızca bir taraf uzuyordu, öbür el bırakınca öbür kenar zıplıyordu.
Neden: her el kutunun tamamını kendi tutma anındaki halinden yeniden hesaplayıp üstüne yazıyordu.
Düzeltme: her el yalnızca kendi kenarını değiştiriyor, taşıma artımlı. Kenar tutmaları zoom'a dönmüyor.

## Testler

- Örnek video: kutu 1,13 sn'de açılıyor (320×120), 6,02-6,42 sn zoom ile 565×212'ye büyüyor, merkezi sabit.
- Kamera kaydı `hands-camera-2026-12-10T19-03-52-583Z.json`: açma, köşe, iki kenar birlikte, zoom, taşıma.
- Toplam 51 test.

## Zoom kuralı değişikliği

Kamera kaydında 19,3 ve 20,9 sn'de iki el, kutuyu içeriden 1,6 sn arayla tuttu. Kullanıcı zoom denemişti ama 300 ms penceresi yüzünden zoom olmadı.
Yeni kural: bir el içeriden tutuyorsa (write), ikinci el ne zaman gelirse gelsin zoom başlar. İki elle yazmak beklenen bir kullanım değil. Faz 4'te ilk elin yarım çizgisi silinecek.
Taşıma için 300 ms penceresi kaldı, yoksa uzun taşımadan sonra kutu eski yerine zıplardı.

Kayıt eski kuralla alındığı için 23 sn'den sonrası canlıda görülenden farklı oynuyor. Taşıma testi kaydı 27,8 sn'den, canlıdaki kutu durumuyla başlatıyor (`replay` içindeki `from` ve `boxes` seçenekleri).

Ders: bir kural değişince eski kayıtların o kurala bağlı bölümleri bozulabilir. Kayıt testleri uzun zincirler yerine kısa bölümler halinde yazılmalı.

## Faz 3b: L kadrajı

Bir el L pozunda sayılması için dört şartın hepsi sağlanmalı. Eşikler `config.frame` içinde:

| Sinyal | Şart | Videoda L | Gevşek el |
|---|---|---|---|
| İşaret açıklığı d(8,0)/d(6,0) | > 1,25 | 1,30-1,37 | 1,15 |
| Öteki üç parmağın açıklığı | < 0,85 | 0,62-0,79 | 0,94 |
| Başparmak d(4,5)/el boyu | > 0,7 | 0,78-1,11 | 0,71 |
| Başparmak-işaret açısı | 45-120° | 59-94° | 44° |

- Başlama ve bitiş iki kare onayıyla olur.
- L'nin köşesi, başparmak kökü ile işaret kökünün ortasıdır.
- İki el 0,5 sn L pozunda durmalı ve köşeler bu sürede 40 px'ten az oynamalı. Kadraj ancak o zaman başlar.
- Köşeler 1€ ile yumuşatılır.
- Kadraj kutu seçimi:
  - Kadrajla en çok örtüşen kutu seçilir.
  - Hiçbir kutuyla örtüşmüyorsa yeni kutu açılır.
  - Kutu, kadraj sürdükçe onu izler ve en küçük boyutun altına inmez.
  - Kadraj bitince kutu son halinde kalır.
- Ayrım temiz:
  - Videoda iki el 3,73/3,80-5,62 sn arasında kesintisiz L.
  - 36 sn'lik kamera kaydında hiçbir karede L yok.

Videoda kadraj 4,42 sn'de başlıyor ve kutu 320×120'den 423×144'e oturuyor. Eller yaklaşınca kutu 208×72'ye küçülüyor. Kadraj 5,73 sn'de bitiyor.

Kural eki: bir el bir kenarı tutarken ikinci el 300 ms içinde aynı kutunun içini ya da üst şeridini tutarsa zoom başlar ve kenar çekmesi geri alınır. Neden: kutu küçülünce üst şerit daralıyor. Videoda 5,93 sn'de sağ el şeridi hedefledi ama üst kenar bandına düştü.

Kamera kaydı `hands-camera-2026-12-11T21-18-49-776Z.json`: boş sahnede L 2,87 sn'de kutu açıyor (176×122), eller açıldıkça 737×309'a büyüyor, 7,99'da bitiyor. Sonraki zoom ve taşımada L hiç başlamıyor.

Toplam 72 test.
