"""plumes BirdNET inference service.

Wraps birdnetlib (BirdNET-Analyzer) behind a small FastAPI app.
"""
from __future__ import annotations

import datetime as dt
import logging
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Optional

from birdnetlib import Recording
from birdnetlib.analyzer import Analyzer
from birdnetlib.species import SpeciesList
from fastapi import FastAPI, File, Form, HTTPException, Query, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("plumes.birdnet")

MAX_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_SECONDS = 30
TARGET_SR = 48_000

app = FastAPI(title="plumes-birdnet", version="0.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_analyzer: Optional[Analyzer] = None
_warmed = False


def get_analyzer() -> Analyzer:
    global _analyzer
    if _analyzer is None:
        log.info("loading BirdNET analyzer (first request)…")
        _analyzer = Analyzer()
        log.info("analyzer ready")
    return _analyzer


def _write_silent_wav(path: Path, seconds: float = 3.0) -> None:
    """Write a short silent mono 48 kHz WAV used to warm the inference path."""
    import wave

    frames = int(TARGET_SR * seconds)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)  # 16-bit PCM
        w.setframerate(TARGET_SR)
        w.writeframes(b"\x00\x00" * frames)


def _week_from_date(value: Optional[str]) -> Optional[int]:
    if not value:
        return None
    try:
        d = dt.date.fromisoformat(value[:10])
    except ValueError:
        return None
    # birdnetlib expects 1..48 (4 weeks per month, 12 months) — approximate.
    return min(48, ((d.month - 1) * 4) + min(4, ((d.day - 1) // 7) + 1))


def _transcode_to_wav(src: Path, dst: Path) -> None:
    """Use ffmpeg to convert any browser-recorded format → 48 kHz mono WAV."""
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(src),
        "-ac",
        "1",
        "-ar",
        str(TARGET_SR),
        "-t",
        str(MAX_SECONDS),
        str(dst),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        log.error("ffmpeg failed: %s", result.stderr[-2000:])
        raise HTTPException(400, "Could not decode audio file")


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True, "analyzer_loaded": _analyzer is not None}


@app.post("/identify/warm", status_code=204)
def identify_warm() -> Response:
    """Fully warm the analyzer — including the first inference.

    Loading the model object via get_analyzer() is NOT enough: BirdNET pays a
    large one-time cost (~30 s) on the first actual analyze() — TFLite
    interpreter tensor allocation — and the cost otherwise lands on the user's
    first real recording. Running one dummy inference here (pinged every 10 min
    by Cloud Scheduler) keeps the whole path hot, so /identify stays ~0.5 s.

    Returns 204 No Content; once warmed, subsequent calls are essentially free.
    """
    analyzer = get_analyzer()
    # Touch the species/meta model too so /species-list and rarity tier
    # lookups don't pay a separate cold start.
    SpeciesList()
    global _warmed
    if not _warmed:
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "warm.wav"
            _write_silent_wav(wav)
            # Same call shape as /identify (no lat/lon) so the warmed path matches.
            Recording(analyzer, str(wav), min_conf=0.5).analyze()
        _warmed = True
        log.info("inference path warmed")
    return Response(status_code=204)


@app.post("/identify")
async def identify(
    audio: UploadFile = File(...),
    lat: Optional[float] = Form(None),
    lon: Optional[float] = Form(None),
    recorded_at: Optional[str] = Form(None),
    min_confidence: float = Form(0.1),
) -> dict:
    raw = await audio.read()
    if not raw:
        raise HTTPException(400, "Empty upload")
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, f"Audio exceeds {MAX_BYTES} bytes")

    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        suffix = Path(audio.filename or "in.bin").suffix or ".bin"
        src = tmp_path / f"upload{suffix}"
        src.write_bytes(raw)

        wav = tmp_path / "decoded.wav"
        _transcode_to_wav(src, wav)

        analyzer = get_analyzer()
        # Intentionally no lat/lon here — passing them to Recording would
        # pre-filter species by region and prevent detecting zoo species.
        kwargs = {"min_conf": min_confidence}

        recording = Recording(analyzer, str(wav), **kwargs)
        recording.analyze()

        # Each detection: {'common_name', 'scientific_name', 'start_time',
        #                  'end_time', 'confidence', 'label'}
        seen: dict[str, dict] = {}
        for d in recording.detections:
            sci = d.get("scientific_name") or d.get("label", "")
            if not sci:
                continue
            existing = seen.get(sci)
            if existing is None or d["confidence"] > existing["confidence"]:
                seen[sci] = {
                    "scientificName": sci,
                    "commonName": d.get("common_name", sci),
                    "confidence": float(d["confidence"]),
                    "startSec": float(d.get("start_time", 0.0)),
                    "endSec": float(d.get("end_time", 0.0)),
                }

        matches = sorted(seen.values(), key=lambda m: -m["confidence"])
        return {"matches": matches, "durationSec": _wav_duration(wav)}


def _wav_duration(path: Path) -> float:
    try:
        import wave

        with wave.open(str(path), "rb") as w:
            return w.getnframes() / float(w.getframerate() or TARGET_SR)
    except Exception:
        return 0.0


@app.get("/species-list")
def species_list(
    lat: float = Query(...),
    lon: float = Query(...),
    week: Optional[int] = Query(None, ge=1, le=48),
    threshold: float = Query(0.03, ge=0.0, le=1.0),
) -> dict:
    """Return species + regional occurrence probability for (lat, lon, week).

    Used by the client to derive rarity tiers (lower probability = rarer).
    """
    # Touch the analyzer so its species/meta model is loaded once at startup
    get_analyzer()
    week_48 = week if week is not None else _week_from_date(
        dt.date.today().isoformat()
    ) or -1

    from birdnetlib.species import SpeciesList

    species_list = SpeciesList()
    rows = species_list.return_list(
        lat=lat, lon=lon, week_48=week_48, threshold=threshold
    )

    out = [
        {
            "scientificName": r["scientific_name"],
            "commonName": r["common_name"],
            # birdnetlib calls it "threshold" but it's the per-species
            # occurrence probability for this lat/lon/week.
            "probability": float(r["threshold"]),
        }
        for r in rows
    ]

    out.sort(key=lambda s: -s["probability"])
    return {"week": week_48, "lat": lat, "lon": lon, "species": out}


# Sanity check on import — fail fast if ffmpeg is missing
if shutil.which("ffmpeg") is None:
    raise RuntimeError("ffmpeg binary not found on PATH")
