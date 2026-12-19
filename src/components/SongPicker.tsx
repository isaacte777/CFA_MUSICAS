import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { matchesSongSearch, useLibrary, type LibrarySong } from '@/lib/library-data';
import { SongCategorySelect } from '@/components/SongCategorySelect';
import { sectionCategory } from '@/lib/repertorio-sections';
import { songCategoryLabels, type SongCategory } from '@/lib/song-category';
import { SongLyricsButton } from '@/components/SongLyrics';
import type { SongEditor } from '@/components/SongForm';

/** Floating picker that lets an editor insert a song already in the repertoire. */
export function SongPicker({ onSelect, onClose, songs: suppliedSongs, isLoading = false, catalogEditor, categoryTarget }: {
  onSelect: (song: LibrarySong) => void;
  onClose: () => void;
  songs?: LibrarySong[];
  isLoading?: boolean;
  categoryTarget?: string;
  catalogEditor?: (song: LibrarySong | undefined, clearFilter?: () => void) => SongEditor | undefined;
}) {
  const localLibrary = useLibrary();
  const songs = suppliedSongs ?? localLibrary.songs;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SongCategory>();
  const defaultCategory = categoryTarget !== undefined ? sectionCategory(categoryTarget) : undefined;
  const choose = (song: LibrarySong) => onSelect(categoryTarget === undefined ? song : {
    ...song, category: category ?? (defaultCategory ? undefined : song.category),
  });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLInputElement>('input')?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = useMemo(() => {
    const list = query ? songs.filter(song => matchesSongSearch(song, query)) : songs;
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [songs, query]);

  return (
    <div className="overlay song-picker-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className="song-picker" role="dialog" aria-modal="true" aria-label="Repertorio de canciones">
        <header className="song-picker-head">
          <h2>Repertorio</h2>
          <button className="close-btn" type="button" aria-label="Cerrar" onClick={onClose}><X className="icon" /></button>
        </header>
        <div className="song-picker-search">
          <Search className="icon" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Buscar canción, artista o voz…"
            aria-label="Buscar en el repertorio"
          />
        </div>
        {categoryTarget !== undefined && <div className="song-picker-category">
          <SongCategorySelect label="Categoría en esta lista" value={category} onChange={setCategory}
            emptyLabel={defaultCategory ? `Según la sección: ${songCategoryLabels[defaultCategory]}` : 'Usar la categoría del repertorio'} />
        </div>}
        <div className="song-picker-list">
          {isLoading ? (
            <p className="hint">Cargando el repertorio…</p>
          ) : filtered.length === 0 ? (
            <p className="hint">No se encontraron canciones{query ? ` para “${query}”` : ''}.</p>
          ) : (
            filtered.map((song, index) => (
              <div className="song-picker-item" key={song.id}>
                <button className="song-picker-main" type="button" onClick={() => choose(song)}>
                  <span className="sp-name">{song.name}</span>
                  {song.source && <span className="sp-source">{song.source}</span>}
                  {song.lead && <span className="sp-lead">{song.lead}</span>}
                </button>
                <div className="song-picker-actions">
                  {(song.lyrics?.trim() || catalogEditor?.(song)) && <SongLyricsButton song={song} songs={filtered} songIndex={index} getEditor={i => catalogEditor?.(filtered[i], () => setQuery(''))} />}
                  <button className="sp-add" type="button" aria-label={`Agregar ${song.name} a la lista`} title="Agregar a la lista" onClick={() => choose(song)}>
                    <Plus className="icon" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
