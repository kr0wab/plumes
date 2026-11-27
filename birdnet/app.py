"""plumes BirdNET inference service.

Wraps birdnetlib (BirdNET-Analyzer) behind a small FastAPI app.
"""
from __future__ import annotations

import datetime as dt
import hmac
import logging
import os
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path
from typing import Optional

from birdnetlib import Recording
from birdnetlib.analyzer import Analyzer
from birdnetlib.species import SpeciesList
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import JSONResponse

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("plumes.birdnet")

MAX_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_SECONDS = 30
TARGET_SR = 48_000
FFMPEG_TIMEOUT_S = 20

# When set, every endpoint except /healthz requires this value in the
# x-plumes-key header, so only the plumes web app (which holds the same
# secret) can spend inference time. Unset: open, as for local development.
SHARED_SECRET = os.environ.get("BIRDNET_SHARED_SECRET", "")

# No CORS middleware: browsers never call this service directly, only the
# web app's server-side proxy does.
app = FastAPI(title="plumes-birdnet", version="0.4.0")


@app.middleware("http")
async def require_shared_secret(request: Request, call_next):
    if SHARED_SECRET and request.url.path != "/healthz":
        given = request.headers.get("x-plumes-key", "")
        if not hmac.compare_digest(given.encode(), SHARED_SECRET.encode()):
            return JSONResponse({"detail": "Forbidden"}, status_code=403)
    return await call_next(request)


_analyzer: Optional[Analyzer] = None
_species_list: Optional[SpeciesList] = None
_warmed = False
# Handlers are plain `def`, so FastAPI runs them in a thread pool and the event
# loop stays free (health checks answer during inference). The TFLite
# interpreters are not thread-safe, so model calls are serialized; decoding
# with ffmpeg still runs in parallel.
_analyzer_lock = threading.Lock()
_species_lock = threading.Lock()


def get_analyzer() -> Analyzer:
    global _analyzer
    if _analyzer is None:
        log.info("loading BirdNET analyzer (first request)…")
        _analyzer = Analyzer()
        log.info("analyzer ready")
    return _analyzer


def get_species_list() -> SpeciesList:
    global _species_list
    if _species_list is None:
        _species_list = SpeciesList()
    return _species_list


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
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=FFMPEG_TIMEOUT_S)
    except subprocess.TimeoutExpired:
        log.error("ffmpeg timed out after %ss", FFMPEG_TIMEOUT_S)
        raise HTTPException(400, "Could not decode audio file")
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
    global _warmed
    # Touch the species/meta model too so /species-list and rarity tier
    # lookups don't pay a separate cold start.
    with _species_lock:
        get_species_list()
    with _analyzer_lock:
        analyzer = get_analyzer()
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
def identify(
    audio: UploadFile = File(...),
    lat: Optional[float] = Form(None, ge=-90, le=90),
    lon: Optional[float] = Form(None, ge=-180, le=180),
    recorded_at: Optional[str] = Form(None, max_length=40),
    min_confidence: float = Form(0.1, ge=0.01, le=1.0),
) -> dict:
    raw = audio.file.read(MAX_BYTES + 1)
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

        # Intentionally no lat/lon here — passing them to Recording would
        # pre-filter species by region and prevent detecting zoo species.
        with _analyzer_lock:
            recording = Recording(get_analyzer(), str(wav), min_conf=min_confidence)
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
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    week: Optional[int] = Query(None, ge=1, le=48),
    threshold: float = Query(0.03, ge=0.0, le=1.0),
) -> dict:
    """Return species + regional occurrence probability for (lat, lon, week).

    Used by the client to derive rarity tiers (lower probability = rarer).
    """
    week_48 = week if week is not None else _week_from_date(
        dt.date.today().isoformat()
    ) or -1

    with _species_lock:
        rows = get_species_list().return_list(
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
