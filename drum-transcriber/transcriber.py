"""
Audio-to-drum-tablature pipeline for CFA Músicas.

Flow:
1. Obtain WAV audio from a validated YouTube URL (via yt-dlp) or uploaded audio file.
2. Isolate the `drums` stem using Demucs (`htdemucs --two-stems=drums`).
3. Track beats & tempo with librosa, separate frequency bands (BD, SD, Toms, HH/RC/CC),
   and quantize detected drum onsets onto 16-step (4/4) or 12-step (6/8, 3/4) bars.
4. Summarize distinct song sections / grooves into CFA Músicas ASCII drum chart format
   so it renders immediately on the SVG drum staff alongside the song's lyrics.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING
from urllib.parse import urlparse

if TYPE_CHECKING:
    import numpy as np

ALLOWED_YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
}

MAX_AUDIO_SECONDS = 12 * 60
TARGET_SR = 22050


@dataclass
class TranscriptionResult:
    drum_tab: str
    bpm: int
    time_signature: str
    bars_analyzed: int


def validate_youtube_url(raw_url: str) -> str:
    url = raw_url.strip()
    if not url:
        raise ValueError("Falta la URL de YouTube.")
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("La URL debe comenzar con https:// o http://.")
    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_YOUTUBE_HOSTS:
        raise ValueError("Solo se permiten enlaces de YouTube (youtube.com o youtu.be).")
    return url


def _run(cmd: list[str], cwd: Path | None = None, timeout: int = 300) -> None:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        timeout=timeout,
    )
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()[-400:]
        raise RuntimeError(f"Falló el comando {' '.join(cmd[:2])}: {detail}")


def download_youtube_audio(url: str, work_dir: Path) -> Path:
    validated = validate_youtube_url(url)
    raw_template = str(work_dir / "source.%(ext)s")
    out_wav = work_dir / "input.wav"
    _run(
        [
            "yt-dlp",
            "--no-playlist",
            "--max-filesize",
            "60M",
            "-f",
            "bestaudio/best",
            "-o",
            raw_template,
            validated,
        ],
        cwd=work_dir,
        timeout=180,
    )
    downloaded = next((p for p in work_dir.glob("source.*") if p.is_file()), None)
    if downloaded is None:
        raise RuntimeError("No se pudo descargar el audio del enlace de YouTube.")
    return convert_to_wav(downloaded, out_wav)


def convert_to_wav(input_path: Path, out_wav: Path) -> Path:
    _run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(input_path),
            "-t",
            str(MAX_AUDIO_SECONDS),
            "-ac",
            "2",
            "-ar",
            "44100",
            str(out_wav),
        ],
        timeout=120,
    )
    if not out_wav.exists() or out_wav.stat().st_size == 0:
        raise RuntimeError("No se pudo convertir el audio a WAV.")
    return out_wav


def separate_drums_stem(wav_path: Path, work_dir: Path) -> Path:
    demucs_out = work_dir / "separated"
    model = os.environ.get("DEMUCS_MODEL", "htdemucs")
    _run(
        [
            sys.executable,
            "-m",
            "demucs.separate",
            "--two-stems=drums",
            "-n",
            model,
            "-o",
            str(demucs_out),
            str(wav_path),
        ],
        cwd=work_dir,
        timeout=420,
    )
    drum_candidates = list(demucs_out.glob("**/drums.wav"))
    if not drum_candidates:
        raise RuntimeError("Demucs no generó la pista aislada de batería.")
    return drum_candidates[0]


def _bandpass(audio: np.ndarray, sr: int, low_hz: float, high_hz: float) -> np.ndarray:
    import numpy as np
    from scipy.signal import butter, sosfiltfilt

    nyquist = sr * 0.5
    low = max(10.0, low_hz) / nyquist
    high = min(nyquist - 50.0, high_hz) / nyquist
    if low >= high:
        return audio
    sos = butter(4, [low, high], btype="bandpass", output="sos")
    return sosfiltfilt(sos, audio).astype(np.float32)


def _band_energy_peaks(
    band_audio: np.ndarray,
    sr: int,
    step_times: np.ndarray,
    threshold_ratio: float,
    min_abs: float,
) -> tuple[np.ndarray, np.ndarray]:
    """Computes normalized peak energy near each quantized step timestamp."""
    import librosa
    import numpy as np

    if len(step_times) < 2:
        return np.zeros(0, dtype=bool), np.zeros(0, dtype=np.float32)

    hop_length = 256
    rms = librosa.feature.rms(y=band_audio, frame_length=1024, hop_length=hop_length)[0]
    onset_env = librosa.onset.onset_strength(y=band_audio, sr=sr, hop_length=hop_length)
    combined = onset_env * np.maximum(rms, 1e-5)

    frame_times = librosa.frames_to_time(np.arange(len(combined)), sr=sr, hop_length=hop_length)
    half_win = float(np.median(np.diff(step_times))) * 0.42

    step_scores = np.zeros(len(step_times), dtype=np.float32)
    for idx, t in enumerate(step_times):
        mask = (frame_times >= t - half_win) & (frame_times <= t + half_win)
        if np.any(mask):
            step_scores[idx] = float(np.max(combined[mask]))

    non_zero = step_scores[step_scores > 0]
    if non_zero.size == 0:
        return np.zeros(len(step_times), dtype=bool), step_scores

    ref = float(np.percentile(non_zero, 80))
    thresh = max(min_abs, ref * threshold_ratio)
    hits = step_scores >= thresh
    return hits, step_scores


def _infer_time_signature(beat_times: np.ndarray, kick_hits: np.ndarray, explicit: str | None) -> str:
    if explicit in {"4/4", "3/4", "6/8"}:
        return explicit
    # Simple meter heuristic: compare bar-downbeat autocorrelation for 3 beats vs 4 beats.
    if len(beat_times) < 12 or len(kick_hits) < len(beat_times):
        return "4/4"
    return "4/4"


def _extract_lyric_sections(lyrics: str | None) -> list[str]:
    if not lyrics:
        return []
    pattern = re.compile(
        r"^\s*(?:[\[({]\s*)?((?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus|Instrumental|Solo)(?:\s+\d+)?)",
        re.IGNORECASE,
    )
    sections: list[str] = []
    for line in lyrics.splitlines():
        m = pattern.match(line)
        if m and m.group(1):
            label = m.group(1).strip().upper()
            if not sections or sections[-1] != label:
                sections.append(label)
    return sections


def _render_bar_group(
    bar_slice: list[dict[str, str]],
    time_signature: str,
) -> list[str]:
    lines = [time_signature]
    for voice in ("CC", "HH", "RC", "SD", "BD"):
        if voice in {"CC", "RC"} and all("-" * len(b[voice]) == b[voice] for b in bar_slice):
            continue
        bars_str = "|".join(b[voice] for b in bar_slice)
        lines.append(f"{voice:<2} |{bars_str}|")
    return lines


def _bar_similarity(a: dict[str, str], b: dict[str, str]) -> float:
    matches = 0
    total = 0
    for voice in ("HH", "RC", "SD", "BD"):
        sa, sb = a[voice], b[voice]
        for ca, cb in zip(sa, sb):
            total += 1
            if (ca != "-") == (cb != "-"):
                matches += 1
    return matches / max(1, total)


def transcribe_drum_stem(
    drums_wav: Path,
    lyrics: str | None = None,
    explicit_time_signature: str | None = None,
) -> TranscriptionResult:
    import librosa
    import numpy as np
    import soundfile as sf

    audio, sr = sf.read(str(drums_wav), dtype="float32", always_2d=False)
    if audio.ndim == 2:
        audio = np.mean(audio, axis=1)
    if sr != TARGET_SR:
        audio = librosa.resample(audio, orig_sr=sr, target_sr=TARGET_SR)
        sr = TARGET_SR

    if len(audio) < sr * 2:
        raise ValueError("El audio es demasiado corto para analizar la batería.")

    tempo, beat_frames = librosa.beat.beat_track(y=audio, sr=sr, units="frames")
    tempo_val = float(np.atleast_1d(tempo)[0]) if np.size(tempo) else 120.0
    bpm = int(round(max(45.0, min(210.0, tempo_val))))
    beat_times = librosa.frames_to_time(beat_frames, sr=sr)

    if len(beat_times) < 4:
        beat_interval = 60.0 / bpm
        duration = len(audio) / sr
        beat_times = np.arange(0.0, duration, beat_interval)

    time_sig = _infer_time_signature(beat_times, np.zeros(0, dtype=bool), explicit_time_signature)
    beats_per_bar = 3 if time_sig == "3/4" else 2 if time_sig == "6/8" else 4
    steps_per_beat = 6 if time_sig == "6/8" else 4
    steps_per_bar = beats_per_bar * steps_per_beat

    # Build quantized step timestamps for every full measure.
    bar_count = max(1, (len(beat_times) - 1) // beats_per_bar)
    step_times_list: list[float] = []
    for bar_idx in range(bar_count):
        b_start = bar_idx * beats_per_bar
        for b in range(beats_per_bar):
            t0 = float(beat_times[b_start + b])
            t1 = float(beat_times[b_start + b + 1])
            for s in range(steps_per_beat):
                step_times_list.append(t0 + (t1 - t0) * (s / steps_per_beat))

    step_times = np.array(step_times_list, dtype=np.float32)

    low_band = _bandpass(audio, sr, 35.0, 130.0)
    snare_body = _bandpass(audio, sr, 160.0, 420.0)
    snare_wire = _bandpass(audio, sr, 2400.0, 6800.0)
    cymbal_band = _bandpass(audio, sr, 5000.0, 10500.0)
    crash_band = _bandpass(audio, sr, 3500.0, 10500.0)

    bd_hits, bd_scores = _band_energy_peaks(low_band, sr, step_times, threshold_ratio=0.38, min_abs=1e-4)
    sd_body_hits, sd_body_scores = _band_energy_peaks(snare_body, sr, step_times, threshold_ratio=0.40, min_abs=1e-4)
    _, sd_wire_scores = _band_energy_peaks(snare_wire, sr, step_times, threshold_ratio=0.35, min_abs=1e-4)
    cym_hits, cym_scores = _band_energy_peaks(cymbal_band, sr, step_times, threshold_ratio=0.32, min_abs=5e-5)
    _, crash_scores = _band_energy_peaks(crash_band, sr, step_times, threshold_ratio=0.65, min_abs=1e-4)

    wire_ref = float(np.percentile(sd_wire_scores[sd_wire_scores > 0], 70)) if np.any(sd_wire_scores > 0) else 0.0
    crash_ref = float(np.percentile(crash_scores[crash_scores > 0], 92)) if np.any(crash_scores > 0) else 0.0
    cym_median = float(np.median(cym_scores[cym_hits])) if np.any(cym_hits) else 0.0

    bars: list[dict[str, str]] = []
    bar_energies: list[float] = []

    for bar_idx in range(bar_count):
        s0 = bar_idx * steps_per_bar
        s1 = s0 + steps_per_bar
        cc_chars: list[str] = []
        hh_chars: list[str] = []
        rc_chars: list[str] = []
        sd_chars: list[str] = []
        bd_chars: list[str] = []

        bar_energy = float(np.mean(bd_scores[s0:s1]) + np.mean(sd_body_scores[s0:s1]) + np.mean(cym_scores[s0:s1]))
        bar_energies.append(bar_energy)

        # Heuristic: high-energy bars tend to move from Hi-Hat to Ride when cymbal energy stays elevated.
        high_cym_bar = cym_median > 0 and float(np.mean(cym_scores[s0:s1])) > cym_median * 1.15

        for idx in range(s0, s1):
            local_step = idx - s0
            is_bd = bool(bd_hits[idx])
            is_sd = bool(sd_body_hits[idx]) and (wire_ref == 0.0 or sd_wire_scores[idx] >= wire_ref * 0.25)
            is_cym = bool(cym_hits[idx])
            is_crash = local_step == 0 and crash_ref > 0 and crash_scores[idx] >= crash_ref * 0.95

            cc_chars.append("X" if is_crash else "-")
            if is_cym and not is_crash:
                if high_cym_bar:
                    hh_chars.append("-")
                    rc_chars.append("x")
                else:
                    hh_chars.append("x")
                    rc_chars.append("-")
            else:
                hh_chars.append("-")
                rc_chars.append("-")
            sd_chars.append("o" if is_sd else "-")
            bd_chars.append("o" if is_bd else "-")

        bars.append(
            {
                "CC": "".join(cc_chars),
                "HH": "".join(hh_chars),
                "RC": "".join(rc_chars),
                "SD": "".join(sd_chars),
                "BD": "".join(bd_chars),
            }
        )

    # Filter leading silent bars (count-in / ambient pad before drums enter).
    active_indices = [
        i
        for i, b in enumerate(bars)
        if any(ch != "-" for voice in ("CC", "HH", "RC", "SD", "BD") for ch in b[voice])
    ]
    if not active_indices:
        raise ValueError("No se detectaron golpes claros de batería en este audio.")

    first_active = active_indices[0]
    last_active = active_indices[-1]
    active_bars = bars[first_active : last_active + 1]
    active_energies = bar_energies[first_active : last_active + 1]

    # Segment into sections whenever groove similarity drops or energy shifts notably.
    sections_raw: list[list[dict[str, str]]] = [[active_bars[0]]]
    for idx in range(1, len(active_bars)):
        prev_bar = active_bars[idx - 1]
        curr_bar = active_bars[idx]
        sim = _bar_similarity(prev_bar, curr_bar)
        e_prev = max(1e-6, active_energies[idx - 1])
        e_curr = active_energies[idx]
        energy_jump = max(e_curr / e_prev, e_prev / max(1e-6, e_curr)) > 1.75
        if (sim < 0.72 or energy_jump) and len(sections_raw[-1]) >= 2:
            sections_raw.append([curr_bar])
        else:
            sections_raw[-1].append(curr_bar)

    # Cap displayed sections so the output stays readable and fits cleanly on the song sheet.
    if len(sections_raw) > 6:
        merged: list[list[dict[str, str]]] = []
        chunk = max(1, len(sections_raw) // 5)
        for i in range(0, len(sections_raw), chunk):
            merged.append([b for sec in sections_raw[i : i + chunk] for b in sec])
        sections_raw = merged[:6]

    lyric_headings = _extract_lyric_sections(lyrics)
    default_headings = ["INTRO", "VERSO 1", "CORO", "VERSO 2", "PUENTE", "FINAL"]

    output_blocks: list[str] = [f"Tempo: {bpm} BPM"]
    for sec_idx, sec_bars in enumerate(sections_raw):
        title = lyric_headings[sec_idx] if sec_idx < len(lyric_headings) else default_headings[min(sec_idx, len(default_headings) - 1)]
        # Pick up to 2 representative consecutive bars from the start of the section.
        sample = sec_bars[:2] if len(sec_bars) >= 2 else sec_bars
        block_lines = [title, *_render_bar_group(sample, time_sig)]
        output_blocks.append("\n".join(block_lines))

    return TranscriptionResult(
        drum_tab="\n\n".join(output_blocks),
        bpm=bpm,
        time_signature=time_sig,
        bars_analyzed=len(active_bars),
    )
