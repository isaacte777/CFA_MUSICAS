import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Music2, ScrollText, X } from 'lucide-react';
import { songLink, youtubeId, type Song } from '@/lib/cfa-data';

/** "Letra" button for a song row; opens a window with the title, artist, lyrics and YouTube video. */
export function SongLyricsButton({ song }: { song: Song }) {
  const [open, setOpen] = useState(false);
  if (!song.name) return null;
  return <>
    <button type="button" className="song-go song-lyrics" aria-label={`Ver letra de ${song.name}`} title="Ver letra" onClick={e => { e.stopPropagation(); setOpen(true); }}><ScrollText className="icon" />Letra</button>
    {open && createPortal(<LyricsWindow song={song} onClose={() => setOpen(false)} />, document.body)}
  </>;
}

function LyricsWindow({ song, onClose }: { song: Song; onClose: () => void }) {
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
      const elements = Array.from(ref.current?.querySelectorAll<HTMLElement>('button,a[href],iframe') ?? []);
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener('keydown', keydown, true);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown, true); previous?.focus(); };
  }, []);
  const video = youtubeId(song), link = songLink(song), lyrics = (song.lyrics ?? '').trim();
  return <div className="overlay lyrics-overlay" onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className={`lyrics-modal ${link ? '' : 'no-video'}`} role="dialog" aria-modal="true" aria-labelledby="lyrics-title">
      <header className="lyrics-head">
        <div className="lyrics-heading">
          <span className="lyrics-eyebrow"><Music2 className="icon" />Letra</span>
          <h2 id="lyrics-title">{song.name}</h2>
          {song.source && <p className="lyrics-artist">{song.source}</p>}
        </div>
        <button type="button" className="lyrics-close" aria-label="Cerrar letra" onClick={onClose}><X className="icon" /></button>
      </header>
      <div className="lyrics-body">
        {link && <div className="lyrics-media">
          {video
            ? <div className="lyrics-video"><iframe src={`https://www.youtube-nocookie.com/embed/${video}?rel=0`} title={`Video de ${song.name}`} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
            : <p className="lyrics-novideo">El enlace de esta canción no es de YouTube, así que no se puede reproducir aquí.</p>}
          <div className="lyrics-meta">
            {song.lead && <span className="lyrics-chip"><strong>Voces</strong>{song.lead}</span>}
            {song.note && <span className="lyrics-chip"><strong>Nota</strong>{song.note}</span>}
            <a className="lyrics-open" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink className="icon" />{video ? 'Abrir en YouTube' : 'Abrir enlace'}</a>
          </div>
        </div>}
        <div className="lyrics-text-wrap">
          {lyrics
            ? <p className="lyrics-text">{lyrics}</p>
            : <div className="lyrics-empty"><span className="lyrics-empty-icon"><ScrollText className="icon" /></span><strong>Aún no se agregó la letra de esta canción</strong><span>Cuando un administrador la cargue, va a aparecer aquí.</span></div>}
        </div>
      </div>
    </div>
  </div>;
}
