# Faz 5: Metne çevirme, sonuçlar

Faz 3'teki gibi iki parçaya bölündü: 5a servis, önizleme ve kesinleştirme; 5b aday seçme ve 20 kelimelik ölçüm.

## 5a: servis

- `server/app.py`: FastAPI, `POST /recognize` → `{candidates, ms}`. Çalıştırmak için `server/` içinde:
  `.venv\Scripts\python -m uvicorn app:app --port 8000`
- `server/engines/windows_ink.py`: Faz 0'daki tanıma kodu buraya taşındı, `ink_test.py` de bunu kullanıyor. Faz 0 sonucu aynı: 1/3 tam, 3/3 harf.
- Birden çok kelime yazılırsa satır adayları kelime kelime birleştirilir: i. aday, her kelimenin i. adayından oluşur.
- Vite `/recognize` isteklerini `127.0.0.1:8000`'e yönlendirir. Aynı kökten gittiği için CORS gerekmez.
- İstek süresi 5-17 ms.

## 5a: kararlar (`web/src/recognize/session.ts`, eşikler `config.recognize`)

- Önizleme: kalem kalktıktan 0,4 sn sonra kutudaki bütün çizgiler gider. Sonuç kutuda soluk yazıyla görünür.
- İptal: kalem inince ya da çizgiler değişince (geri al, sil) uçuştaki istek iptal edilir. Her isteğin bir sıra numarası (seq) var; geç gelen eski cevap yok sayılır.
- Kesinleştirme: yazan el kutunun 20 px dışına çıkıp 0,6 sn orada kalırsa ya da 0,6 sn görünmezse yazı kesinleşir.
  - Önizleme güncel değilse istek beklemeden gider, cevap gelince kesinleşir.
  - İlk aday kutunun yazısına boşlukla eklenir, mürekkep silinir.
  - Aday gelmezse mürekkep kalır.
- "Avucu açma" ile kesinleştirme yapılmadı. Pinch için orta, yüzük ve serçe parmakların açık olması gerekiyor, yani yazan el zaten avuç açığa yakın. İki durumu yalnızca başparmak-işaret mesafesi ayırıyor.
- Ölçü (kullanıcı kararı): büyük/küçük harf farkı hata sayılmaz.

## Gerçek servisle "merhaba" kaydı

`hands-camera-2026-12-11T21-32-44-853Z.json` kaydındaki çizgiler servise gönderildi:

| An | Çizgi | İlk adaylar |
|---|---|---|
| 13,0 sn | 4 (m, e, r) | mer, Mer, mor |
| 19,3 sn | 8 | merhaba, Merhaba, merhaba, |
| 21,9 sn | 7 (son "a" geri alındı) | Merhab, merhab |
| 24,8 sn | 8 | merhaba, Merhaba |

Havada yazılan "merhaba" ilk adayda tam doğru. Baştaki kazara nokta sonucu bozmuyor.

## Kalem eşiği (kamera denemesinden sonra)

Kullanıcı kalemi kaldırmak isteyip kaldıramadığını, yazının bu yüzden el yazısı gibi bitişik çıktığını söyledi. Neden:
- Tutma ancak oran 0,30'u aşınca bitiyordu.
- Kuyruk kırpma 0,25-0,30 arasındaki noktaları bekletiyordu.
- Yarım açık elle sonraki harfe geçip yeniden sıkınca bekleyen noktalar çizgiye ekleniyor ve harfleri bağlıyordu.

Kullanıcı önce pinch eşiklerini 0,18 / 0,25 yaptı. Kayıtlarda bunun bedeli görüldü:
- 33 tutmanın 3'ü hiç başlamadı, 2'si koptu, 9'u geç başladı.
- "merhaba"da ikinci "a"nın ilk 5 karesi çizilmedi.
- Kutu açma ve zoom tutmaları ortadan koptu.

Çözüm: kalem eşiği yalnızca yazarken geçerli (`config.ink`). Pinch eşikleri 0,25 / 0,30'da kaldı.
- Oran `penUpAbove` (0,25) değerini aşınca kalem kalkar; tutma sürse de çizilmez.
- Aynı tutmada kalem, oran `penDownBelow` (0,18) altına inince yeniden iner.
- Kuyruk kırpma eşiği artık `penDownBelow`. Tutmanın başındaki kapanma kareleri (0,18-0,25), oran inince çizginin başı olur; harf başı kesilmez.
- Hiç kesin sıkılmayan dokunuş çizgi bırakmaz. "merhaba" kaydındaki 6,96 sn'deki kazara dokunuş artık yok.
- Bedeli: çok hafif sıkılan tek tıklık nokta (i'nin noktası) da çizgi bırakmaz.
- Kayıttaki 7 harf bölünmeden kalıyor. Gerçek serviste yine ilk aday "merhaba".

## Testler

- `tests/recognize.test.ts`. Kayıt sahte servisle oynatılıyor; cevap 0,05 ya da 0,5 sn gecikmeyle geliyor:
  - Kalem basılıyken istek gitmiyor. Kısa harf aralarında da gitmiyor; istek yalnızca duraklamalarda gidiyor.
  - El 27,8 sn'de kaybolunca yazı 28,3-28,6 sn arasında tek kez kesinleşiyor. ↶'e basarken el kutunun içinde olduğu için erken kesinleşme olmuyor.
  - Servis yavaşken iptaller oluyor ve iptal edilen isteklerin cevabı yok sayılıyor.
- Elle kurulmuş durumlar: el erken geri gelirse kesinleşmiyor, önizleme yoksa istek hemen gidiyor, el görünmezse kesinleşiyor, ikinci yazı boşlukla ekleniyor, aday yoksa mürekkep kalıyor, geri alma isteği iptal edip yenisini gönderiyor.
- Kalem: yarım açık elle sonraki harfe geçmek iki ayrı çizgi yapıyor; kesin sıkılmayan dokunuş çizgi bırakmıyor.
- Toplam 111 test.

## 5b: aday seçme ve ölçüm

- Aday düğmeleri: kesinleştirmeden sonra kutunun altında ilk üç aday görünür. Düğmeler alt kenar bandının üstünde, eşit genişlikte ve 40 px yüksekliğinde (`config.scene.candidateCount`, `candidatePx`).
  - Birine pinch yapılınca yalnızca son kesinleşen kelime o adayla değişir (`wordStart`).
  - Kutuya yeniden yazmaya başlayınca düğmeler kaybolur.
  - Alçak kutuda düğme yok.
- Ölçü (`recognize/metrics.ts`):
  - Türkçe küçük harf (I → ı, İ → i).
  - Düzeltme sayısı (Levenshtein).
  - CER (büyük/küçük harf hariç).
  - Özette ilk aday, harfi harfine, ilk üç ve atlanan sayıları.
- Ölçüm modu (`recognize/measure.ts`, sayfada "Ölçüm" paneli):
  - 20 kelime sırayla yazılır; Türkçe harflerin her biri en az iki kelimede geçer.
  - Her kesinleştirme bir denemedir. Panelde "Atla" ve "Son denemeyi sil" var.
  - "Kaydet" ile özet `docs/olcumler/faz5-<zaman>.md` ve `.json` olarak yazılır.
  - Çizgiler `samples/air/faz5-<zaman>/` altına yazılır (git'e girmez, Faz 6 verisi). Bu dosyalar `ink_test.py` ile yeniden tanıtılabilir.
- Testler (`tests/measure.test.ts`): ölçüler, oturum sırası, rapor, aday düğmelerinin yeri ve seçimi, "merhaba" kaydının uçtan uca ölçüme girmesi. Toplam 127 test.

## İlk ölçüm (2026-12-12, kamera, ≈28 FPS)

Ayrıntı: [olcumler/faz5-2026-12-12T01-21-11.md](olcumler/faz5-2026-12-12T01-21-11.md)

- İlk aday doğru (büyük/küçük harf hariç): **18/20**. Bitti koşulu (en az 15/20) sağlandı.
- Harfi harfine aynı: 12/20. Farkların hepsi baş harfin büyük yazılması (Merhaba, Çiçek, Iğdır…).
- İlk üç adayda: 18/20. Ortalama CER: %2.
- Yanlışlar:
  - şeker → "Teker": ş'nin kancası T'nin çizgisine benzemiş.
  - kitap → "hitap": k ile h karışmış.
  
  İkisinde de doğru kelime ilk üç adayda yok.
- Gözlem: adayların bir kısmı aynı kelimenin noktalamalı tekrarı ("defter.", "•defter"). Bu yüzden ilk üç aday gerçekte daha az seçenek sunuyor.
- Çizgiler `samples/air/faz5-2026-12-12T01-21-11/` altında (20 dosya, git dışı), Faz 6'da kullanılacak.

## Aday temizliği (ölçümden sonra)

- `recognize/candidates.ts`: adayların başındaki ve sonundaki harf/rakam olmayan karakterler atılır, sıra korunarak tekrarlar çıkarılır. Büyük/küçük harf farkı ayrı aday sayılır. Temizlik her şeyi silerse ham adaylar döner.
- Tanıma oturumu cevabı önizlemeye almadan önce temizler. Kutunun yazısına, aday düğmelerine ve ölçüme temiz liste gider.
- Windows Ink en fazla 5 aday veriyor. İlk ölçümün listelerinde temizlikten sonra ilk üç doğruluğu yine 18/20; düğmelerde artık aynı kelimenin noktalı tekrarı görünmüyor (bazı kelimelerde 2 düğme kalıyor).
