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

## 6b: harf sınıflandırıcı ve sentetik kelime

- Ortam: `ml/.venv` (Python 3.12, PyTorch 2.11 + CUDA 12.8, RTX 4060). Kurulum adımları `ml/requirements.txt` içinde.
- Bütün ayarlar `ml/airink/config.py` dosyasında.
- `ml/airink/` modülleri:
  - `data`: örnekleri okur. Faz 5 klasörlerinde gün, klasör adından alınır.
  - `features`: yükseklik 1'e ölçekler, yay uzunluğuna göre 0,04 aralıkla yeniden örnekler. Nokta başına dx, dy, kalem kalktı ve log hız.
  - `augment`: ölçek (x ve y ayrı), eğim, döndürme, titreme, yazma hızı.
  - `synth`: harf örneklerinden sentetik kelime. Her harf, türüne göre bir kutuya oturur: küçük, uzun, alta sarkan, noktalı.
  - `model`: iki yönlü GRU kodlayıcı ve harf başlığı.
- **Sentetik kelime önizlemesi** (`ml/preview_synth.py` → `ml/runs/synth.png`): harf boyları, taban çizgisi ve ğ, ş, ü işaretleri gerçek yazıya benziyor. Toplanan veride iki kusurlu örnek göze çarptı: bir "p"de fazladan çizgi, gerçek "elma"da kaçak çizgi. İleride örnek ayıklama gerekebilir.
- **Hız:** `pack_padded_sequence` bu boyutta adım başına yaklaşık 10 kat yavaştı (ilk eğitim 587 sn). Ters yön artık sekans kendi uzunluğu içinde çevrilerek hesaplanıyor; dolgunun sonucu değiştirmediği testle doğrulandı. Eğitim 189 sn'ye indi.
- **İlk sonuç** ([olcumler/faz6b-harf-2026-12-12T22-02-04.md](olcumler/faz6b-harf-2026-12-12T22-02-04.md)): tek günün verisi, tur dışarıda bırakma ile (her harfin bir yazılışı test, ikisi eğitim).

  | | İlk tahmin | İlk üç |
  |---|---|---|
  | Kendi model | 61/86 (%71) | 77/86 (%90) |
  | Windows Ink | 22/86 (%26) | 29/86 (%34) |

  Aynı günün verisi olduğu için bu sonuç iyimser. Gerçek ölçüm ikinci günün harfleriyle yapılacak; betik iki gün görünce kendiliğinden "son gün test" bölmesine geçiyor.
  En çok karışanlar: d→k (3), ş→s (2).
- **Testler:** `ml/tests/test_airink.py`, 12 test: okuma, normalize, yeniden örnekleme, özellikler, bozma, sentetik kelime, dolgu.
