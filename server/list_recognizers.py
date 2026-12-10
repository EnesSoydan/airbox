"""Faz 0: Windows'ta kurulu el yazısı tanıyıcılarını listeler.

Çalıştır:  .venv\\Scripts\\python list_recognizers.py
Türkçe yoksa: Ayarlar > Saat ve dil > Dil > Türkçe > Dil seçenekleri > El yazısı.
"""

from winrt.windows.ui.input.inking import InkRecognizerContainer


def main() -> None:
    recognizers = list(InkRecognizerContainer().get_recognizers())
    if not recognizers:
        print("Hiç tanıyıcı bulunamadı.")
        return
    for r in recognizers:
        print(r.name)
    turkish = [r.name for r in recognizers if "Türk" in r.name or "Turk" in r.name]
    print()
    print("Türkçe tanıyıcı:", turkish[0] if turkish else "YOK")


if __name__ == "__main__":
    main()
