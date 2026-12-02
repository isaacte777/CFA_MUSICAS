import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUp,
  ChevronDown,
  SlidersHorizontal,
  ExternalLink,
  Guitar,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { songLink, youtubeId, type Song } from '@/lib/cfa-data';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { chordSegments, originalKey, parseLyrics, transposeChord, transposeKeyLine } from '@/lib/song-transposition';
import { capoFrets, capoLabel, capoTransposition, musicianKeys, scrollPosition } from '@/lib/musician-viewer';
import { GuitarChordButton } from '@/components/GuitarChordButton';
import { SongVideoPanel } from '@/components/SongVideoPanel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { instruments, isInstrument, type Instrument } from '@/lib/instrument-chords';
import '@/song-transposition.css';
import '@/components/musician-tools.css';
import '@/components/chord-diagram.css';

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
  const [toolsOpen, setToolsOpen] = useState(false);
  const [semitones, setSemitones] = useState(0);
  const [capo, setCapo] = useState(0);
  const [fontSize, setFontSize] = useState(2);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(24);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [instrument, setInstrument] = useState<Instrument>('guitar');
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
      if (document.querySelector('[data-musician-instrument-menu]')) return;
      if (event.key === 'Escape') {
        if (ref.current?.querySelector('[data-chord-popover]')) return;
        event.preventDefault(); event.stopPropagation(); close.current(); return;
      }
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
  const guitarInstrument = instrument === 'guitar' || instrument === 'electric';
  const activeCapo = guitarInstrument ? capo : 0;
  const chordShift = capoTransposition(semitones, activeCapo);
  const currentKey = key ? transposeChord(key, semitones, preferFlats) : '';
  const playingKey = key ? transposeChord(key, chordShift, preferFlats) : '';
  const speedLabel = speed <= 24 ? 'Suave' : speed <= 40 ? 'Media' : 'Rápida';

  useEffect(() => { setSelectedChord(null); }, [semitones, capo, instrument]);

  function scrollArea() { return textRef.current; }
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

      <Collapsible className="musician-tools" open={toolsOpen} onOpenChange={setToolsOpen}>
        <CollapsibleTrigger asChild>
          <Button variant="source" size="source" type="button" className="musician-tools-trigger">
            <SlidersHorizontal /><span>Herramientas</span><ChevronDown className="musician-tools-chevron" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="musician-tools-content">
      <section className="musician-toolbar" aria-label="Ajustes de interpretación">
        <div className="musician-controls">
          <div className="musician-control-group musician-instrument-control">
            <label className="musician-control-label" htmlFor="musician-instrument"><Music2 className="icon" />Instrumento</label>
            <Select value={instrument} onValueChange={value => { if (isInstrument(value)) setInstrument(value); }}>
              <SelectTrigger id="musician-instrument" aria-label="Instrumento" className="musician-instrument-select"><SelectValue /></SelectTrigger>
              <SelectContent data-musician-instrument-menu className="musician-instrument-menu">{instruments.map(item => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {hasChords && <>
            <div className="musician-control-group musician-key-control">
              <span className="musician-control-label"><Music2 className="icon" />Tonalidad</span>
              <div className="musician-control-row">
                <Button variant="source" size="source" type="button" className="transpose-step" aria-label="Bajar medio tono" title="Bajar medio tono" onClick={() => setSemitones(n => n - 1)}><Minus /></Button>
                <select className="musician-key-select" aria-label="Elegir tonalidad" value={semitones % 12 < 0 ? semitones % 12 + 12 : semitones % 12} onChange={e => setSemitones(Number(e.target.value))}>
                  {musicianKeys.map((_, n) => <option value={n} key={n}>{key ? transposeChord(key, n, preferFlats) : '—'}</option>)}
                </select>
                <Button variant="source" size="source" type="button" className="transpose-step" aria-label="Subir medio tono" title="Subir medio tono" onClick={() => setSemitones(n => n + 1)}><Plus /></Button>
                <Button variant="source" size="source" type="button" className="musician-icon musician-reset" aria-label="Tono original" title="Volver al tono original" disabled={semitones === 0} onClick={() => setSemitones(0)}><RotateCcw /></Button>
              </div>
            </div>

            {guitarInstrument && <div className="musician-control-group musician-capo-control">
              <label className="musician-control-label" htmlFor="musician-capo"><Guitar className="icon" />Capo</label>
              <div className="musician-control-row">
                <select id="musician-capo" className="musician-capo-select" aria-label="Posición del capo" value={capo} onChange={e => setCapo(Number(e.target.value))}>
                  {capoFrets.map(fret => <option value={fret} key={fret}>{capoLabel(fret)}</option>)}
                </select>
              </div>
            </div>}
          </>}

          <div className="musician-control-group musician-font-control">
            <span className="musician-control-label"><Type className="icon" />Texto</span>
            <div className="musician-control-row">
              <Button variant="source" size="source" type="button" className="musician-icon" aria-label="Reducir letra" title="Reducir letra" disabled={fontSize === 1} onClick={() => setFontSize(n => Math.max(1, n - 1))}><Minus /></Button>
              <output className="musician-value" aria-label="Tamaño de texto">{12 + fontSize * 2}</output>
              <Button variant="source" size="source" type="button" className="musician-icon" aria-label="Aumentar letra" title="Aumentar letra" disabled={fontSize === 5} onClick={() => setFontSize(n => Math.min(5, n + 1))}><Plus /></Button>
            </div>
          </div>
        </div>

        {hasChords && <output className="musician-tone" aria-live="polite">
          <span>Tono original <strong>{key ?? '—'}</strong></span>
          <span><Volume2 className="icon" />Suena en <strong>{currentKey || '—'}</strong></span>
          <span className={activeCapo ? 'has-capo' : ''}><Music2 className="icon" />{activeCapo ? `Capo ${activeCapo} · ` : ''}Acordes en <strong>{playingKey || '—'}</strong></span>
        </output>}
      </section>
      {lyrics && <div className="musician-scrollbar">
        <Button variant="source" size="source" type="button" className={`musician-scroll-toggle ${playing ? 'is-playing' : ''}`} aria-label={playing ? 'Pausar desplazamiento' : 'Iniciar desplazamiento'} aria-pressed={playing} onClick={() => { const area = scrollArea(); if (!playing && area && area.scrollTop >= area.scrollHeight - area.clientHeight - 1) area.scrollTop = 0; setPlaying(p => !p); }}>
          {playing ? <Pause /> : <Play />}<span>{playing ? 'Pausar' : 'Auto-scroll'}</span>
        </Button>
        <label className="musician-speed">
          <span>Velocidad <output>{speedLabel}</output></span>
          <input aria-label="Velocidad de desplazamiento" type="range" min="12" max="60" step="2" value={speed} onChange={e => setSpeed(Number(e.target.value))} />
        </label>
        <Button variant="source" size="source" type="button" className="musician-start" aria-label="Volver al inicio" title="Volver al inicio" onClick={toStart}><ArrowUp /><span>Inicio</span></Button>
      </div>}
        </CollapsibleContent>
      </Collapsible>

      <div className="lyrics-body" ref={bodyRef} onWheel={() => setPlaying(false)} onTouchStart={() => setPlaying(false)}>
        {link && <div className="lyrics-media">
          {video
            ? <SongVideoPanel video={video} name={song.name} />
            : <p className="lyrics-novideo">El enlace de esta canción no es de YouTube, así que no se puede reproducir aquí.</p>}
          <div className="lyrics-meta">
            {song.lead && <span className="lyrics-chip"><strong>Voces</strong>{song.lead}</span>}
            {song.note && <span className="lyrics-chip"><strong>Nota</strong>{song.note}</span>}
            <a className="lyrics-open" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="icon" />{video ? 'Abrir en YouTube' : 'Abrir enlace'}</a>
          </div>
        </div>}
        <div className="lyrics-text-wrap" ref={textRef} data-font-size={fontSize} onScroll={() => setSelectedChord(null)}>
          {lyrics
            ? hasChords ? <div className="chord-sheet">{lines.map((line, i) => line.chords.length ? <div className="chord-line" key={i}>
              {line.chords[0] && line.chords[0].column > 0 && <span className="chord-segment"><span className="chord-symbol">{line.text.slice(0, line.chords[0].column)}</span><span>{(line.verse ?? '').slice(0, line.chords[0].column)}</span></span>}
              {chordSegments(line).map((segment, j) => { const label = transposeChord(segment.text, chordShift, preferFlats); const id = `${i}-${j}`; return <span className="chord-segment" key={j} style={{ minWidth: `${segment.width}ch` }}><span className="chord-symbol"><GuitarChordButton name={label} instrument={instrument} boundary={textRef.current} open={selectedChord === id} onOpenChange={open => setSelectedChord(c => open ? id : c === id ? null : c)} />{segment.suffix}</span><span>{segment.verse || '\u00a0'}</span></span>; })}
            </div> : <div className="chord-prose" key={i}>{transposeKeyLine(line.text, semitones, preferFlats) || '\u00a0'}</div>)}</div> : <p className="lyrics-text">{lyrics}</p>
            : <div className="lyrics-empty"><span className="lyrics-empty-icon"><ScrollText className="icon" /></span><strong>Aún no se agregó la letra de esta canción</strong><span>Cuando un administrador la cargue, va a aparecer aquí.</span></div>}
        </div>
      </div>


    </div>
  </div>;
}
