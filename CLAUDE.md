# airbox

Webcam ile el takibi: havada kutu açma, boyutlandırma, yazma, yazıyı metne çevirme.
Plan, eşikler ve faz koşulları PLAN.md içinde. Her oturumun başında oku.

## Çalışma şekli
- Aynı anda tek faz. "Bitti" koşulu sağlanmadan sonraki faza geçme.
- Koddan önce o fazın kavramını kısaca Türkçe anlat, yaklaşımı onaylat.
- Küçük adımlarla ilerle. Her adımda ne değişti, neden böyle, nasıl denerim: üç cümle.
- Faz sonunda bana iki kontrol sorusu sor, cevabımı düzelt.

## Kurallar
- signals/, gestures/ ve scene/ saf TypeScript: DOM, kamera ve MediaPipe import edilmez.
- Bu üç klasördeki her davranışın tests/fixtures kayıtlarıyla testi olur.
- Eşikler tek bir config dosyasında durur, koda gömülmez.
- samples/ git'e eklenmez.
- Kamerayla denenmesi gereken şeyi "çalışıyor" diye raporlama, bana denet.
