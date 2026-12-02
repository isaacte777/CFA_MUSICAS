import { useState } from 'react';
import { Eye, EyeOff, Maximize2, Minimize2, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Keep one iframe mounted so changing its presentation never restarts playback. */
export function SongVideoPanel({ video, name }: { video: string; name: string }) {
  const [compact, setCompact] = useState(false);
  const [hidden, setHidden] = useState(false);
  return <section className={`song-video-panel ${compact ? 'is-compact' : ''} ${hidden ? 'is-hidden' : ''}`} aria-label="Reproductor de la canción">
    <header className="song-video-head">
      <span className="song-video-label"><Play aria-hidden="true" />YouTube</span>
      <div className="song-video-actions">
        {!hidden && <Button variant="source" size="source" className="song-video-control" aria-label={compact ? 'Ampliar video' : 'Achicar video'} title={compact ? 'Ampliar video' : 'Achicar video'} onClick={() => setCompact(value => !value)}>{compact ? <Maximize2 /> : <Minimize2 />}</Button>}
        <Button variant="source" size="source" className="song-video-control" aria-label={hidden ? 'Mostrar video' : 'Ocultar video'} title={hidden ? 'Mostrar video' : 'Ocultar video'} aria-expanded={!hidden} onClick={() => setHidden(value => !value)}>{hidden ? <Eye /> : <EyeOff />}</Button>
      </div>
    </header>
    <div className="song-video-content" hidden={hidden}>
      <div className="lyrics-video"><iframe src={`https://www.youtube-nocookie.com/embed/${video}?rel=0`} title={`Video de ${name}`} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div>
      {compact && <span className="song-video-name">{name}</span>}
    </div>
  </section>;
}