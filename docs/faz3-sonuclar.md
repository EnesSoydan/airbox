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
| Aynı kutunun içi veya üst şeridi, iki el 300 ms içinde | iki | zoom, sabit merkez |
| Aynı kutunun iki kenarı | iki | iki bağımsız kenar çekme |

## Kamera denemesinde bulunan hata

İki kenarı iki elle çekince yalnızca bir taraf uzuyordu, öbür el bırakınca öbür kenar zıplıyordu.
Neden: her el kutunun tamamını kendi tutma anındaki halinden yeniden hesaplayıp üstüne yazıyordu.
Düzeltme: her el yalnızca kendi kenarını değiştiriyor, taşıma artımlı. Kenar tutmaları zoom'a dönmüyor.

## Testler

- Örnek video: kutu 1,13 sn'de açılıyor (320×120), 6,02-6,42 sn zoom ile 565×212'ye büyüyor, merkezi sabit.
- Kamera kaydı `hands-camera-2026-12-10T19-03-52-583Z.json`: açma, köşe, iki kenar birlikte, zoom, taşıma.
- Toplam 51 test.

## Açık nokta

Kamera kaydında 19,3 ve 20,9 sn'de iki el kutuyu içeriden 1,6 sn arayla tuttu. 300 ms penceresinin dışında kaldığı için zoom olmadı, iki el de `write` oldu.
