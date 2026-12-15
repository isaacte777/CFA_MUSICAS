import { useEffect, useMemo, useState, type RefObject } from 'react';
import { Minus, Pause, Plus } from 'lucide-react';
import { estimateTimings, karaokePosition, lookupTimings, selectTimings, videoTimings, type karaokeSheet } from '@/lib/karaoke';
import type { YouTubePlaybackState } from './SongVideoPanel';

type Position = ReturnType<typeof karaokePosition>;

export function KaraokeBar({ sheet, clock, video, name, artist, onPosition, onPause }: {
  sheet: ReturnType<typeof karaokeSheet>;
  clock: RefObject<YouTubePlaybackState>;
  video: string;
  name: string;
  artist: string;
  onPosition: (position: Position) => void;
  onPause: () => void;
}) {
  const storageKey = 'cfa-karaoke-offset:' + video;
  const [offset, setOffset] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(storageKey));
      return Number.isFinite(saved) ? saved : 0;
    } catch { return 0; }
  });
  const [playback, setPlayback] = useState(clock.current);
  const [results, setResults] = useState<unknown>(null);
  const duration = playback.duration || 0;
  const authored = sheet.authored.length > 0;

  useEffect(() => {
    const timer = window.setInterval(() => setPlayback(clock.current), 32);
    return () => window.clearInterval(timer);
  }, [clock]);

  useEffect(() => {
    if (authored) return;
    const controller = new AbortController();
    let cancelled = false;
    const timer = window.setTimeout(() => controller.abort(), 6500);
    lookupTimings(name, artist, controller.signal)
      .then(data => { if (!cancelled) setResults(data ?? []); })
      .catch(() => { if (!cancelled) setResults([]); })
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [authored, name, artist]);

  const remote = useMemo(() => selectTimings(sheet.phrases, results, duration), [sheet, results, duration]);
  const track = useMemo(() => videoTimings(video, sheet.phrases, remote, duration), [video, sheet, remote, duration]);
  const cues = useMemo(() => {
    if (authored) return sheet.authored;
    if (!track && results === null) return [];
    return track?.cues ?? estimateTimings(sheet.phrases, duration);
  }, [sheet, authored, track, results, duration]);
  const waiting = !playback.playing && !playback.currentTime;
  const position = waiting || playback.ended ? null
    : karaokePosition(sheet.lines, cues, playback.currentTime + offset, track?.duration || duration);
  const line = position?.line, chord = position?.chord, start = position?.start, end = position?.end;
  useEffect(() => {
    if (line === undefined || chord === undefined || start === undefined || end === undefined) onPosition(null);
    else onPosition({ line, chord, start, end });
  }, [onPosition, line, chord, start, end]);

  function adjust(value: number) {
    const rounded = Math.round(value * 10) / 10;
    setOffset(rounded);
    try { localStorage.setItem(storageKey, String(rounded)); } catch { /* Keep the session adjustment. */ }
  }

  const source = authored ? 'Tiempos de la letra' : track && track !== remote && playback.currentTime < 56.5
    ? 'Voz sincronizada' : results === null ? 'Buscando tiempos…' : remote ? 'LRCLIB' : 'Estimado';
  const status = playback.ended ? 'Fin del video' : waiting ? 'Dale play a YouTube'
    : !playback.playing ? 'En pausa' : source;
  return <div className="karaoke-bar" role="group" aria-label="Karaoke">
    <button type="button" className="karaoke-pause" onClick={onPause} aria-label="Pausar karaoke" title="Pausar karaoke"><Pause /></button>
    <div className="karaoke-status"><strong>Karaoke</strong><span>{status}</span></div>
    <div className="karaoke-offset" aria-label="Ajustar sincronización" role="group">
      <button type="button" aria-label="Atrasar la letra 0,1 segundos" title="Atrasar la letra 0,1 s" onClick={() => adjust(offset - 0.1)}><Minus /></button>
      <button type="button" aria-label="Restablecer sincronización" title="Restablecer sincronización" onClick={() => adjust(0)}>{offset > 0 ? '+' : ''}{offset.toFixed(1)} s</button>
      <button type="button" aria-label="Adelantar la letra 0,1 segundos" title="Adelantar la letra 0,1 s" onClick={() => adjust(offset + 0.1)}><Plus /></button>
    </div>
  </div>;
}
