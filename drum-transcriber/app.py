"""FastAPI service for separating drums (Demucs) and transcribing to CFA Músicas drum charts."""

from __future__ import annotations

import hmac
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from transcriber import (
    convert_to_wav,
    download_youtube_audio,
    separate_drums_stem,
    transcribe_drum_stem,
)

MAX_UPLOAD_BYTES = 45 * 1024 * 1024
ALLOWED_AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac", ".aac", ".webm"}

DEFAULT_ORIGINS = [
    "https://cfa-musicas.pages.dev",
    "https://isaacte777.github.io",
    "http://localhost:3000",
    "http://localhost:5173",
]


def _allowed_origins() -> list[str]:
    raw = os.environ.get("ALLOWED_ORIGINS", "")
    extra = [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]
    return sorted(set(DEFAULT_ORIGINS + extra))


app = FastAPI(title="CFA Músicas · Drum Audio Transcriber", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def _check_api_key(authorization: str | None) -> None:
    expected = os.environ.get("TRANSCRIBER_API_KEY", "").strip()
    if not expected:
        return
    token = ""
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Clave de analizador inválida o faltante.")


@app.get("/health")
def health():
    return {"ok": True, "engine": "demucs+librosa"}


@app.post("/transcribe")
async def transcribe(
    youtube_url: str = Form(default=""),
    lyrics: str = Form(default=""),
    time_signature: str = Form(default=""),
    file: UploadFile | None = File(default=None),
    authorization: str | None = Header(default=None),
):
    _check_api_key(authorization)

    has_file = file is not None and bool(file.filename)
    clean_url = youtube_url.strip()
    if not has_file and not clean_url:
        raise HTTPException(status_code=400, detail="Envía un enlace de YouTube o un archivo de audio.")

    with tempfile.TemporaryDirectory(prefix="cfa-drum-") as tmp:
        work_dir = Path(tmp)
        try:
            if has_file and file is not None:
                ext = Path(file.filename or "").suffix.lower() or ".mp3"
                if ext not in ALLOWED_AUDIO_EXTENSIONS:
                    raise HTTPException(status_code=400, detail=f"Formato de audio no compatible: {ext}")
                raw_path = work_dir / f"upload{ext}"
                total = 0
                with raw_path.open("wb") as handle:
                    while chunk := await file.read(1024 * 1024):
                        total += len(chunk)
                        if total > MAX_UPLOAD_BYTES:
                            raise HTTPException(status_code=413, detail="El archivo supera el límite de 45 MB.")
                        handle.write(chunk)
                wav_path = convert_to_wav(raw_path, work_dir / "input.wav")
            else:
                wav_path = download_youtube_audio(clean_url, work_dir)

            drums_wav = separate_drums_stem(wav_path, work_dir)
            explicit_ts = time_signature.strip() if time_signature.strip() in {"4/4", "3/4", "6/8"} else None
            result = transcribe_drum_stem(
                drums_wav,
                lyrics=lyrics or None,
                explicit_time_signature=explicit_ts,
            )
            return {
                "drumTab": result.drum_tab,
                "bpm": result.bpm,
                "timeSignature": result.time_signature,
                "barsAnalyzed": result.bars_analyzed,
            }
        except HTTPException:
            raise
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err)) from err
        except Exception as err:
            raise HTTPException(status_code=500, detail=f"Error al transcribir la batería: {err}") from err
