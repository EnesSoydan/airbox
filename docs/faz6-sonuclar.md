# Faz 6: Kendi modelin

Bölünme: 6a veri toplama, 6b tek harf sınıflandırıcı, 6c kelime modeli (BiLSTM + CTC), 6d karşılaştırma (kendi model, Windows Ink, TrOCR) ve tarayıcıda ONNX.

## 6a: veri toplama

- Sayfada "Veri toplama (Faz 6)" paneli var:
  - **Harf topla:** 29 harf 3 tur yazdırılır, her tur kendi içinde karışık (87 örnek).
  - **Kelime topla:** 274 kelimelik liste karışık sırayla gelir. Her harf en az 10 kelimede geçiyor (en az geçenler: j 10, f 12). Oturum istenince "Bitir" ile kapatılır.
- Her kesinleştirme (el kutudan çıkınca) bir örnek olur ve hemen `samples/air/collect/<gün>/<saat>-<mod>/NNN-<istem>.json` dosyasına yazılır (git dışı).
  - Dosya `ink_test.py` ile aynı biçimde (`lang`, `expected`, `strokes`).
  - Ek alanlar: `mode`, `day`, `session`, Windows Ink adayları, FPS ve kalem eşikleri.
- "Son örneği sil" dosyayı da siler ve aynı istemi yeniden yazdırır. Panelin altında gün gün toplanan örnek sayısı görünür.
- Faz 5'in 20 ölçüm kelimesi toplama listesinde yok. Bu kelimeler, modelin hiç görmediği kelimelerdeki başarıyı ölçmek için ayrı tutuluyor.
- Örneğin kesinleşmesi için tanıma servisinin açık olması gerekiyor (cevap beklenir). Tek harfte Windows Ink çoğu zaman boş döndüğü için veri toplarken `Recognition.commitEmpty` açılıyor: boş cevapta da kesinleşir, kutunun yazısı değişmez, örnekte aday listesi boş kalır. Normal kullanımda kapalı; orada aday yoksa mürekkep kutuda kalır.
- Gün bilgisi her örneğin içinde. 6b'den itibaren eğitim ve test bu alana göre bölünecek: son kayıt günü yalnızca test için.
- Not: Node 24 / Windows'ta `rmSync({ force: true })` Türkçe harfli dosya adını hata vermeden silmiyor. Silme işi `unlinkSync` ile yapılıyor.
- Testler (`tests/collect.test.ts`): listeler, tohumlu karıştırma, oturum (kesinleştirme, atlama, geri alma), yol denetimi ve "merhaba" kaydıyla uçtan uca. Toplam 139 test.

## Veri planı

Günde 15–20 dakika, en az 4 farklı gün. Her gün bir harf turu (87 örnek) ve 60–100 kelime. Son gün yalnızca test seti.

## İlk gün (2026-12-12)

- Harf turu: 87 istemden 86 örnek kaydedildi ("ı" bir kez atlandı).
- Windows Ink tek harfte zayıf: doğru harf 86 örneğin 29'unda (%34) ilk üç adayda, 2 örnekte hiç aday yok. Kelimede 18/20 alması sözlük ve bağlam sayesinde; tek harfte bu bağlam yok. 6b'deki harf sınıflandırıcının ayrı bir günün verisinde geçmesi gereken taban bu.
