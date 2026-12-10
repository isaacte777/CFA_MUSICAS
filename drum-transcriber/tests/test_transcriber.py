import unittest
from pathlib import Path
import tempfile

from transcriber import validate_youtube_url


class TranscriberValidationTests(unittest.TestCase):
    def test_accepts_youtube_urls_and_rejects_other_hosts(self):
        self.assertEqual(
            validate_youtube_url("https://www.youtube.com/watch?v=tkNx2UfAfIU"),
            "https://www.youtube.com/watch?v=tkNx2UfAfIU",
        )
        self.assertEqual(
            validate_youtube_url("https://youtu.be/aqz-KE-bpKQ"),
            "https://youtu.be/aqz-KE-bpKQ",
        )
        with self.assertRaises(ValueError):
            validate_youtube_url("http://127.0.0.1:8080/internal")
        with self.assertRaises(ValueError):
            validate_youtube_url("https://evil.example.com/audio.mp3")

    def test_synthetic_drum_transcription_when_audio_deps_installed(self):
        try:
            import numpy as np
            import soundfile as sf
            from transcriber import transcribe_drum_stem
        except ImportError:
            self.skipTest("Heavy audio dependencies (numpy/soundfile/librosa) not installed locally")

        sr = 22050
        bpm = 120.0
        beat_dur = 60.0 / bpm
        duration = beat_dur * 16  # 4 bars of 4/4
        audio = np.zeros(int(sr * duration), dtype=np.float32)

        t_impulse = np.arange(int(sr * 0.08)) / sr
        kick = 0.8 * np.sin(2 * np.pi * 65 * t_impulse) * np.exp(-35 * t_impulse)
        rng = np.random.default_rng(42)
        snare = (0.5 * np.sin(2 * np.pi * 200 * t_impulse) + 0.35 * rng.normal(0, 1, len(t_impulse))) * np.exp(-40 * t_impulse)
        hihat = 0.25 * rng.normal(0, 1, int(sr * 0.04)) * np.exp(-90 * np.arange(int(sr * 0.04)) / sr)

        for beat in range(16):
            pos = int(beat * beat_dur * sr)
            if beat % 2 == 0:
                audio[pos : pos + len(kick)] += kick
            else:
                audio[pos : pos + len(snare)] += snare
            for sub in (0.0, 0.5):
                h_pos = int((beat + sub) * beat_dur * sr)
                if h_pos + len(hihat) < len(audio):
                    audio[h_pos : h_pos + len(hihat)] += hihat

        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / "drums.wav"
            sf.write(str(wav), audio, sr)
            result = transcribe_drum_stem(wav, lyrics="VERSO\nLetra de prueba", explicit_time_signature="4/4")
            self.assertEqual(result.time_signature, "4/4")
            self.assertIn("BD |", result.drum_tab)
            self.assertIn("SD |", result.drum_tab)
            self.assertIn("HH |", result.drum_tab)


if __name__ == "__main__":
    unittest.main()
