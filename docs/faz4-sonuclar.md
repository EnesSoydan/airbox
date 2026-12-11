# Faz 4: Yazma, sonuçlar

## Ön koşul

PLAN'daki 25 FPS ön koşulu sağlanmadı: kamera 15 FPS veriyor, ışık yok. Kullanıcı onayıyla 15 FPS ile başlandı.
"Bitti" koşulu ("merhaba" okunabiliyor) yazının bu hızda yeterli olup olmadığını zaten ölçüyor.

## Kurallar

- Kalem: kutunun içinde pinch = kalem basılı (`write` tutması). Bırakınca çizgi kutuya eklenir. Kısa tutma tek noktalı çizgi olur, örneğin i'nin noktası.
- Kuyruk kırpma: yazarken oran `ink.tailAbove` (0,25) değerini aşınca gelen noktalar bekletilir. Kalem kalkarsa atılır, oran geri inerse çizgiye eklenir. Bırakma karesinin noktası hiç eklenmez.
- Yeniden örnekleme: çizim, çizgiyi 4 px aralıklı noktalara böler ve ardışık orta noktalardan geçen eğriyle çizer. Saklanan ham noktalar Faz 5'te tanıyıcıya gidecek.
- Mürekkep uzayı: çizgiler kutuya göre saklanır, ekrandaki yeri `origin + yerel × scale`.
  - Taşıma: yazı kutuyla gider.
  - Zoom: yazı aynı merkezden ölçeklenir.
  - Kenar çekme ve L kadrajı: yazı ekranda yerinde kalır.
- Zoom'a dönüş: yazan elin yanına ikinci el gelirse yarım çizgi silinir.
- Kazanç: `mürekkep = çapa + (el − çapa) × gain`. Çapa kelimenin ilk çizgisinin başıdır. Kalem 1,5 sn'den uzun kalkık kalınca ya da başka bir kutuda yeni çapa alınır. Varsayılan 1, kaydırıcıyla 3'e kadar çıkar.
- Geri al (↶) ve sil (✕): üst şeridin sağında, 36 px'lik iki düğme. Pinch ile basılır. Dar kutuda (128 px altı) düğme yok.

## Testler

- `tests/ink.test.ts`: örnekleme, kuyruk, taşıma, zoom, kenar çekmede yazının davranışı, yarım çizgi, kazanç, düğmeler.
- Örnek videoda ve L kaydında hiç çizgi kalmıyor, içten tutmalar zoom'a dönüyor.
- `2026-12-10T19-03-52` kaydı boş sahneden oynatılınca 9,4 ve 28,5 sn'de tek el kutunun içini tuttuğu için orada iki çizgi oluşuyor. Bu doğru davranış.
- Toplam 91 test.
