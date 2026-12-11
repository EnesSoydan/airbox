"""Windows Ink ile online el yazısı tanıma (Windows.UI.Input.Inking).

Çizgiler noktaların sırasıyla verilir; koordinat birimi önemsiz (tanıyıcı ölçeğe bakmaz).
"""

from winrt.windows.foundation import Point
from winrt.windows.ui.input.inking import (
    InkRecognitionTarget,
    InkRecognizerContainer,
    InkStrokeBuilder,
    InkStrokeContainer,
)

TURKISH = ("Türk", "Turk")


class RecognizerNotFound(Exception):
    pass


def pick_recognizer(container: InkRecognizerContainer, name: str | None):
    recognizers = list(container.get_recognizers())
    for r in recognizers:
        if name and r.name == name:
            return r
        if not name and any(m in r.name for m in TURKISH):
            return r
    names = ", ".join(r.name for r in recognizers) or "(hiç yok)"
    raise RecognizerNotFound(f"Tanıyıcı bulunamadı: {name or 'Türkçe'}. Kurulu olanlar: {names}")


def build_strokes(strokes: list[dict]) -> InkStrokeContainer:
    builder = InkStrokeBuilder()
    container = InkStrokeContainer()
    for s in strokes:
        pts = [Point(p["x"], p["y"]) for p in s["points"]]
        if not pts:
            continue
        if len(pts) == 1:  # tek noktalı çizgi ("i"nin noktası): çok kısa bir çizgi yap
            pts.append(Point(pts[0].x + 0.5, pts[0].y + 0.5))
        container.add_stroke(builder.create_stroke(pts))
    return container


def combine(words: list[list[str]], n: int) -> list[str]:
    """Kelime kelime gelen adaylardan satır adayları: i. aday, her kelimenin i. adayı (yoksa ilki)."""
    words = [w for w in words if w]
    if not words:
        return []
    if len(words) == 1:
        return words[0][:n]
    longest = max(len(w) for w in words)
    out: list[str] = []
    for i in range(min(n, longest)):
        line = " ".join(w[i] if i < len(w) else w[0] for w in words)
        if line not in out:
            out.append(line)
    return out


class WindowsInk:
    def __init__(self, recognizer_name: str | None = None, max_candidates: int = 5):
        self.container = InkRecognizerContainer()
        self.recognizer = pick_recognizer(self.container, recognizer_name)
        self.container.set_default_recognizer(self.recognizer)
        self.max_candidates = max_candidates

    @property
    def name(self) -> str:
        return self.recognizer.name

    async def recognize(self, strokes: list[dict]) -> list[str]:
        ink = build_strokes(strokes)
        if ink.get_strokes().size == 0:
            return []
        results = await self.container.recognize_async(ink, InkRecognitionTarget.ALL)
        return combine([list(r.get_text_candidates()) for r in results], self.max_candidates)
