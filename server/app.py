"""Faz 5: el yazısı tanıma servisi.

Çalıştır (server/ içinde):  .venv\\Scripts\\python -m uvicorn app:app --port 8000
Tarayıcı istekleri Vite üzerinden gelir (/recognize -> localhost:8000).
"""

import time

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from engines.windows_ink import WindowsInk


class InkPoint(BaseModel):
    x: float
    y: float
    t: float = 0


class Stroke(BaseModel):
    points: list[InkPoint]


class RecognizeRequest(BaseModel):
    lang: str = "tr"
    strokes: list[Stroke]


class RecognizeResponse(BaseModel):
    candidates: list[str]
    ms: float


app = FastAPI(title="airbox")
engine = WindowsInk()


@app.get("/health")
def health() -> dict:
    return {"ok": True, "engine": "windows_ink", "recognizer": engine.name}


@app.post("/recognize")
async def recognize(req: RecognizeRequest) -> RecognizeResponse:
    if req.lang != "tr":
        raise HTTPException(400, "Şimdilik yalnızca tr")
    start = time.perf_counter()
    candidates = await engine.recognize([s.model_dump() for s in req.strokes])
    return RecognizeResponse(candidates=candidates, ms=(time.perf_counter() - start) * 1000)
