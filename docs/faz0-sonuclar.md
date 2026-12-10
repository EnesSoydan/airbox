# Faz 0 sonuçları

10 Aralık 2026

## Windows Ink, Türkçe tanıma

Araç: `web/draw.html` ile fareyle yazıldı, `server/ink_test.py` ile tanındı.
Tanıyıcı: "Microsoft Türkiye el yazısı tanıyıcısı". Python'dan `winrt` ile çağrı çalışıyor, C# yedeğine gerek yok.

| Kelime | İlk aday | Doğru yazım kaçıncı | Not |
|---|---|---|---|
| merhaba | merhaba | 1 | tam doğru |
| ığdır | Iğdır | 2 | harfler doğru, ilk harf büyük |
| şeker | Şeker | yok (ilk 5'te hep büyük Ş) | harfler doğru, ilk harf büyük |

İlk adayda tam doğru: 1/3. Harfler doğru: 3/3.
Sonuç: tanıyıcı yeterli. Kelime başını büyük harf tahmin etme eğilimi Faz 5'te ele alınacak.

## Kamera FPS, 1280×720, 30 FPS istendi

Windows'ta pozlama süresi ikinin kuvvetleri halinde değişiyor: 7,8 / 15,6 / 31,3 / 62,5 ms.

| Koşul | Pozlama | FPS | Ort. ms | En kötü ms | Görüntü |
|---|---|---|---|---|---|
| Loş oda | otomatik | 15,1 | 66,2 | 79,9 | iyi |
| Oda ışığı | otomatik | 15,0 | 66,8 | 79,9 | iyi |
| Loş oda | manuel 31,3 ms | 29,5 | 33,9 | 79,7 | neredeyse siyah, yüz seçilmiyor |
| Loş oda | manuel 15,6 ms | 29,5 | 33,9 | 79,6 | siyah |
| Loş oda | manuel 7,8 ms | 30,0 | 33,4 | 47,9 | siyah |

Çıkarımlar:
- Kamera 30 FPS verebiliyor. Düşüşün nedeni pozlama: otomatik mod 62,5 ms seçiyor.
- Manuel modda görüntü, süre yalnızca yarıya inmesine rağmen neredeyse siyaha dönüyor. Otomatik mod pozlamayla birlikte kazancı (gain) da artırıyor olmalı. Manuel modda kazanç düşük kalıyor ve tarayıcı bu ayarı açmıyor.
- Faz 0 koşulu (≥ 25 FPS) yalnızca kullanılamaz bir görüntüyle sağlandı.
- Kamera: dizüstündeki yerleşik kamera ("Integrated Camera", USB VID 04F2).

## Karar

FPS koşulu Faz 4'ün ön koşulu olarak ertelendi. Faz 1-3 boyunca otomatik pozlama ve 15 FPS ile çalışılacak. Faz 1'den itibaren capture katmanında FPS göstergesi bulunacak.
