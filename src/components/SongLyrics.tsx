import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Music2, ScrollText, X, Minus, Plus, RotateCcw, Minimize2, Maximize2, Play, Pause, ArrowUp, Type } from 'lucide-react';
import { songLink, youtubeId, type Song } from '@/lib/cfa-data';
import { Button } from '@/components/ui/button';
import { chordSegments, originalKey, parseLyrics, transposeChord, transposeKeyLine } from '@/lib/song-transposition';
import '@/song-transposition.css';
import { musicianKeys, scrollPosition } from '@/lib/musician-viewer';

/** "Letra" button for a song row; opens a window with the title, artist, lyrics and YouTube video. */
export function SongLyricsButton({ song }: { song: Song }) {
  const [open, setOpen] = useState(false);
  if (!song.name) return null;
  return <>
    <Button variant="source" size="source" type="button" className="song-go song-lyrics" aria-label={`Ver letra de ${song.name}`} title="Ver letra" onClick={e => { e.stopPropagation(); setOpen(true); }}><ScrollText className="icon" /></Button>
    {open && createPortal(<LyricsWindow song={song} onClose={() => setOpen(false)} />, document.body)}
  </>;
}

function LyricsWindow({ song, onClose }: { song: Song; onClose: () => void }) {
  const [semitones, setSemitones] = useState(0);
  const [mini, setMini] = useState(false);
  const [fontSize, setFontSize] = useState(2);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(24);
  const textRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    // Capture phase: this window sits above the song sheet, so its keys must not reach the sheet's own dialog.
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current(); return; }
      if (event.key !== 'Tab') return;
      event.stopPropagation();
      const elements = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],iframe,input,select') ?? []).filter(e => e.getClientRects().length > 0);
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', keydown, true);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown, true); previous?.focus(); };
  }, []);
  const video = youtubeId(song), link = songLink(song), lyrics = (song.lyrics ?? '').replace(/^\n+|\n+$/g, '');
  const lines = parseLyrics(lyrics), hasChords = lines.some(line => line.chords.length > 0);
  const key = originalKey(lyrics), preferFlats = key?.includes('b') ?? lyrics.includes('b');
  const currentKey = key ? transposeChord(key, semitones, preferFlats) : '';
  function scrollArea() { return window.matchMedia('(max-width: 820px)').matches ? bodyRef.current : textRef.current; }
  function toStart() { setPlaying(false); const area = scrollArea(); if (area) area.scrollTop = 0; }
  useEffect(() => {
    if (!playing) return;
    let frame = 0, previous = 0, position = scrollArea()?.scrollTop ?? 0;
    function tick(time: number) {
      const area = scrollArea();
      if (!area) { setPlaying(false); return; }
      const maximum = area.scrollHeight - area.clientHeight;
      position = scrollPosition(position, maximum, speed, previous ? (time - previous) / 1000 : 0);
      previous = time; area.scrollTop = position;
      if (position >= maximum) { setPlaying(false); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed]);
  return <div className="overlay lyrics-overlay" onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className={`lyrics-modal musician-viewer ${link ? '' : 'no-video'}`} role="dialog" aria-modal="true" aria-labelledby="lyrics-title">
      <header className="lyrics-head">
        <div className="lyrics-heading">
          <span className="lyrics-eyebrow"><Music2 className="icon" />Letra y acordes</span>
          <h2 id="lyrics-title">{song.name}</h2>
          {song.source && <p className="lyrics-artist">{song.source}</p>}
        </div>
        <Button variant="source" size="source" type="button" className="lyrics-close" aria-label="Cerrar letra" onClick={onClose}><X className="icon" /></Button>
      </header>
      <div className="musician-toolbar">
      {hasChords && <div className="musician-control-group" aria-label="Tonalidad">
        <Button variant="source" size="source" className="transpose-step" aria-label="Bajar medio tono" title="Bajar medio tono" onClick={() => setSemitones(n => n - 1)}><Minus /></Button>
        <label className="musician-key"><span>Tono</span><select aria-label="Elegir tonalidad" value={semitones % 12 < 0 ? semitones % 12 + 12 : semitones % 12} onChange={e => setSemitones(Number(e.target.value))}>{musicianKeys.map((_, n) => <option value={n} key={n}>{key ? transposeChord(key, n, preferFlats) : '—'}</option>)}</select></label>
        <Button variant="source" size="source" className="transpose-step" aria-label="Subir medio tono" title="Subir medio tono" onClick={() => setSemitones(n => n + 1)}><Plus /></Button>
        <Button variant="source" size="source" className="musician-icon" aria-label="Tono original" title="Tono original" disabled={semitones === 0} onClick={() => setSemitones(0)}><RotateCcw /></Button>
      </div>}
      <div className="musician-control-group" aria-label="Tamaño de letra"><Type className="icon" /><Button variant="source" size="source" className="musician-icon" aria-label="Reducir letra" title="Reducir letra" disabled={fontSize === 1} onClick={() => setFontSize(n => Math.max(1, n - 1))}><Minus /></Button><output className="musician-value">{12 + fontSize * 2}</output><Button variant="source" size="source" className="musician-icon" aria-label="Aumentar letra" title="Aumentar letra" disabled={fontSize === 5} onClick={() => setFontSize(n => Math.min(5, n + 1))}><Plus /></Button></div>
      <output className="musician-tone" aria-live="polite">{hasChords && `Original ${key} · Actual ${currentKey}`}</output>
      </div>
      <div className="lyrics-body" ref={bodyRef} onWheel={() => setPlaying(false)} onTouchStart={() => setPlaying(false)}>
        {link && <div className="lyrics-media">
          {video
            ? <div className={`lyrics-player ${mini ? 'is-mini' : ''}`}><div className="lyrics-video"><iframe src={`https://www.youtube-nocookie.com/embed/${video}?rel=0`} title={`Video de ${song.name}`} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
              <div className="mini-info" aria-hidden={!mini}><span className="mini-eq"><i /><i /><i /><i /></span><span className="mini-text"><strong>{song.name}</strong>{song.source && <small>{song.source}</small>}</span></div>
              <Button variant="source" size="source" type="button" className="mini-toggle" aria-label={mini ? 'Mostrar video' : 'Achicar video'} title={mini ? 'Mostrar video' : 'Achicar video'} onClick={() => setMini(m => !m)}>{mini ? <Maximize2 className="icon" /> : <Minimize2 className="icon" />}</Button></div>
            : <p className="lyrics-novideo">El enlace de esta canción no es de YouTube, así que no se puede reproducir aquí.</p>}
          <div className="lyrics-meta">
            {song.lead && <span className="lyrics-chip"><strong>Voces</strong>{song.lead}</span>}
            {song.note && <span className="lyrics-chip"><strong>Nota</strong>{song.note}</span>}
            <a className="lyrics-open" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="icon" />{video ? 'Abrir en YouTube' : 'Abrir enlace'}</a>
          </div>
        </div>}
        <div className="lyrics-text-wrap" ref={textRef} data-font-size={fontSize}>
          {lyrics
            ? hasChords ? <div className="chord-sheet">{lines.map((line, i) => line.chords.length ? <div className="chord-line" key={i}>
              {line.chords[0] && line.chords[0].column > 0 && <span className="chord-segment"><span className="chord-symbol">{' '.repeat(line.chords[0].column)}</span><span>{(line.verse ?? '').slice(0, line.chords[0].column)}</span></span>}
              {chordSegments(line).map((segment, j) => <span className="chord-segment" key={j} style={{ minWidth: `${segment.width}ch` }}><span className="chord-symbol">{transposeChord(segment.text, semitones, preferFlats)}</span><span>{segment.verse || '\u00a0'}</span></span>)}
            </div> : <div className="chord-prose" key={i}>{transposeKeyLine(line.text, semitones, preferFlats) || '\u00a0'}</div>)}</div> : <p className="lyrics-text">{lyrics}</p>
            : <div className="lyrics-empty"><span className="lyrics-empty-icon"><ScrollText className="icon" /></span><strong>Aún no se agregó la letra de esta canción</strong><span>Cuando un administrador la cargue, va a aparecer aquí.</span></div>}
        </div>
      </div>
      {lyrics && <footer className="musician-scrollbar"><Button variant="source" size="source" className={`musician-scroll-toggle ${playing ? 'is-playing' : ''}`} aria-label={playing ? 'Pausar desplazamiento' : 'Iniciar desplazamiento'} aria-pressed={playing} onClick={() => { const area = scrollArea(); if (!playing && area && area.scrollTop >= area.scrollHeight - area.clientHeight - 1) area.scrollTop = 0; setPlaying(p => !p); }}>{playing ? <Pause /> : <Play />}<span>Auto-scroll</span></Button><label className="musician-speed"><span>Velocidad</span><input aria-label="Velocidad de desplazamiento" type="range" min="12" max="60" step="2" value={speed} onChange={e => setSpeed(Number(e.target.value))} /></label><Button variant="source" size="source" className="musician-icon" aria-label="Volver al inicio" title="Volver al inicio" onClick={toStart}><ArrowUp /></Button></footer>}
    </div>
  </div>;
}
