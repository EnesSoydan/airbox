# Faz 1 sonuçları

10 Aralık 2026

## Bitti koşulu

Kaynak: `samples/WIN_20261210_01_12_34_Pro.mp4`, `web/hands.html` sayfasında kare kare işlendi.
Kayıt: `web/tests/fixtures/hands-WIN_20261210_01_12_34_Pro.json` (131 kare, yaklaşık 15 FPS).
Test: `web/tests/tracking.test.ts`.

- 0,9-7,4 sn arasında 98 karenin hepsinde iki farklı el var. En düşük güven 0,92.
- "Sağ" etiketli elin bileği her karede ekranın sağında.

## Öğrenilenler

- **El etiketi:** `@mediapipe/tasks-vision` 1.3.0 sürümünde aynalanmamış görüntü verildiğinde etiket kişinin kendi elini gösteriyor. Etiket çevrilmiyor, yalnızca x aynalanıyor.
- **Video işleme:** oynatırken her karede durdurmak kare atlıyor. Seek sırasında `mediaTime` değeri güvenilir değil. Seek yapabilmek için sunucunun HTTP Range desteklemesi gerekiyor. Çözüm: 1/60 sn adımlarla seek yapıp piksel izinden yeni kareyi tanımak.
- **Gizli sekme:** tarayıcı paneli gizliyken video kareleri çözülmüyor.

## Kamera, tarayıcı karşılaştırması (1280×720, otomatik pozlama, loş oda)

| Tarayıcı | Kamera FPS | İşlenen FPS | Model ort. | Delegate |
|---|---|---|---|---|
| Brave | 5,2 | 5,2 | 189,7 ms | GPU (adı GPU, hızı CPU) |
| Chrome | 15,0 | 15,0 | 21,5 ms | GPU |

- Chrome'da darboğaz kamera (15 FPS, Faz 0'daki pozlama sorunu). Model süresi, 66 ms'lik kare aralığının çok altında.
- Brave'de model 9 kat yavaş. GPU delegate açılıyor ama muhtemelen yazılımsal WebGL ile çalışıyor (donanım hızlandırma kapalı ya da Shields kısıtlaması). Model ana thread'i 190 ms bloklayınca kamera kareleri de görünmüyor, bu yüzden kamera FPS'i de düşüyor.
- **Çözüm:** Brave'de `brave://settings/system` sayfasındaki "Kullanılabilir olduğunda grafik hızlandırmayı kullan" kapalıydı. Açılınca Brave de 15 FPS veriyor. Kamera ve model arasında kayıp yok.
- **Ders:** model süresi kare aralığına yaklaşırsa kamera FPS'i de düşer, çünkü model ana thread'i bloklar. Debug panelindeki model süresi bu yüzden her zaman görünür kalacak.
