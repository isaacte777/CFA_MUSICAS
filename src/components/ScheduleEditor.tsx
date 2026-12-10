import { ArrowDown, ArrowUp, Plus, Trash2, Search, Bookmark, Sparkles } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SongPicker } from '@/components/SongPicker';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { normalizeSongSearch, toLibraryInput, toSong, type LibrarySong } from '@/lib/library-data';
import { useChurchLibrary } from '@/lib/church-library';
import { combineSongLyricsAndDrumTab, MAX_SONG_LYRICS_LENGTH, splitSongLyricsAndDrumTab } from '@/lib/drum-tablature';
import { BASIC_DRUM_PRESETS } from '@/lib/drum-notation';
import { suggestDrumTab } from '@/lib/drum-tablature-ai';
import type { Service, Song } from '@/lib/cfa-data';

type Props = { value: Service; onChange: (next: Service) => void; serviceYear?: number };

function move<T>(list: T[], i: number, d: number) {
  const j = i + d; if (j < 0 || j >= list.length) return list;
  const current = list[i], target = list[j]; if (current === undefined || target === undefined) return list;
  const next = [...list]; next[i] = target; next[j] = current; return next;
}

function IconBtn({ label, onClick, children, danger }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean }) {
  return <Button variant="source" size="source" type="button" className={`ed-icon ${danger ? 'danger' : ''}`} aria-label={label} title={label} onClick={onClick}>{children}</Button>;
}

export function ScheduleEditor({ value, onChange, serviceYear = new Date().getFullYear() }: Props) {
  const auth = useAdminAuth();
  const library = useChurchLibrary(serviceYear);
  const { people, roles } = library;
  const [picker, setPicker] = useState<number | null>(null);
  const [libraryError, setLibraryError] = useState('');
  const [suggestingRow, setSuggestingRow] = useState<string | null>(null);
  const [suggestionRow, setSuggestionRow] = useState<{ section: number; song: number } | null>(null);
  const canSaveGlobalSong = auth.multiTenantReady ? auth.isSuperAdmin : auth.isAdmin;
  const set = (patch: Partial<Service>) => onChange({ ...value, ...patch });
  const setSong = (s: number, j: number, patch: Partial<Song>) => set({ sections: value.sections.map((sec, i) => i !== s ? sec : { ...sec, songs: sec.songs.map((song, k) => k === j ? { ...song, ...patch } : song) }) });
  const addSongToSection = (s: number, song: LibrarySong) => set({ sections: value.sections.map((sec, i) => i !== s ? sec : { ...sec, songs: [...sec.songs, toSong(song)] }) });
  const findSongSuggestions = (title: string, sectionIndex: number, songIndex: number) => {
    const query = normalizeSongSearch(title);
    if (query.length < 2) return [];
    const songsInService: LibrarySong[] = value.sections.flatMap((section, currentSection) =>
      section.songs.flatMap((song, currentSong) => currentSection === sectionIndex && currentSong === songIndex ? [] : [{
        ...song,
        id: `current-service-${currentSection}-${currentSong}`,
        updatedAt: 0,
        link: song.link ?? '',
        lyrics: song.lyrics ?? '',
      }]),
    );
    const candidates = new Map<string, LibrarySong>();
    for (const song of [...library.songs, ...songsInService]) {
      const identity = `${normalizeSongSearch(song.name)}::${normalizeSongSearch(song.source)}`;
      if (!candidates.has(identity)) candidates.set(identity, song);
    }
    return [...candidates.values()]
      .filter(song => normalizeSongSearch(song.name).includes(query))
      .sort((a, b) => {
        const exactMatch = Number(normalizeSongSearch(b.name) === query) - Number(normalizeSongSearch(a.name) === query);
        return exactMatch || a.name.localeCompare(b.name, 'es') || a.source.localeCompare(b.source, 'es');
      })
      .slice(0, 5);
  };

  return <div className="ed-wrap">
    <datalist id="library-roles">{roles.map(entry => <option key={entry.id} value={entry.name} />)}</datalist>
    <datalist id="library-people">{people.map(entry => <option key={entry.id} value={entry.name} />)}</datalist>
    <div className="ed-grid">
      <div className="ed-col">
        <section className="ed-card"><h3>Convocados</h3>
          {value.roles.map((r, i) => <div className="ed-line ed-pair" key={i}>
            <input aria-label="Instrumento o rol" value={r.name} placeholder="Rol" list="library-roles" onChange={e => set({ roles: value.roles.map((x, k) => k === i ? { ...x, name: e.target.value } : x) })} />
            <input aria-label={`Persona en ${r.name}`} value={r.person} placeholder="A confirmar" list="library-people" onChange={e => set({ roles: value.roles.map((x, k) => k === i ? { ...x, person: e.target.value } : x) })} />
            <IconBtn label="Subir músico" onClick={() => set({ roles: move(value.roles, i, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar músico" onClick={() => set({ roles: move(value.roles, i, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar músico" danger onClick={() => set({ roles: value.roles.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ roles: [...value.roles, { name: '', person: '' }] })}><Plus />Agregar músico</Button>
        </section>
        <section className="ed-card"><h3>Voces</h3>
          {value.voces.map((v, i) => <div className="ed-line" key={i}>
            <input aria-label={`Voz ${i + 1}`} value={v} placeholder="Nombre" list="library-people" onChange={e => set({ voces: value.voces.map((x, k) => k === i ? e.target.value : x) })} />
            <IconBtn label="Subir voz" onClick={() => set({ voces: move(value.voces, i, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar voz" onClick={() => set({ voces: move(value.voces, i, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar voz" danger onClick={() => set({ voces: value.voces.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ voces: [...value.voces, ''] })}><Plus />Agregar voz</Button>
        </section>
        <section className="ed-card ed-publication">
          <h3>Publicación</h3>
          <label className="ed-publish-option">
            <input
              type="checkbox"
              checked={value.publishSchedule === true}
              onChange={event => set({ publishSchedule: event.target.checked })}
            />
            <span>Publicar esta planilla para los usuarios</span>
          </label>
          <p>Guarda como borrador para ocultar toda la planilla. Publícala cuando esté lista para que los usuarios puedan verla.</p>
        </section>
      </div>
      <div className="ed-col">
        {value.sections.map((sec, s) => <section className="ed-card" key={s}>
          <div className="ed-line ed-section">
            <input aria-label="Nombre de la sección" className="ed-title" value={sec.title} onChange={e => set({ sections: value.sections.map((x, k) => k === s ? { ...x, title: e.target.value } : x) })} />
            <IconBtn label="Subir sección" onClick={() => set({ sections: move(value.sections, s, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar sección" onClick={() => set({ sections: move(value.sections, s, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar sección" danger onClick={() => set({ sections: value.sections.filter((_, k) => k !== s) })}><Trash2 /></IconBtn>
          </div>
          {sec.songs.map((song, j) => {
            const isSuggestionRow = suggestionRow?.section === s && suggestionRow.song === j;
            const suggestionQuery = normalizeSongSearch(song.name);
            const hasSuggestionQuery = isSuggestionRow && suggestionQuery.length >= 2;
            const suggestions = hasSuggestionQuery ? findSongSuggestions(song.name, s, j) : [];
            const suggestionsId = `ed-song-suggestions-${s}-${j}`;
            return <div className="ed-song" key={j}>
              <div className="ed-song-title-field" onBlur={event => {
                const nextFocus = event.relatedTarget;
                if (!(nextFocus instanceof Node) || !event.currentTarget.contains(nextFocus)) setSuggestionRow(null);
              }}>
                <input
                  aria-label="Canción"
                  aria-autocomplete="list"
                  aria-controls={hasSuggestionQuery ? suggestionsId : undefined}
                  aria-expanded={hasSuggestionQuery}
                  value={song.name}
                  placeholder="Canción"
                  onFocus={() => setSuggestionRow({ section: s, song: j })}
                  onChange={event => {
                    setSuggestionRow({ section: s, song: j });
                    setSong(s, j, { name: event.target.value });
                  }}
                />
                {hasSuggestionQuery && <div id={suggestionsId} className="ed-song-suggestions">
                  {suggestions.length > 0 ? <>
                    <p className="ed-song-suggestions-hint">Canciones existentes con un título parecido:</p>
                    <div role="listbox" aria-label="Coincidencias del repertorio">
                      {suggestions.map(existing => <button
                        key={existing.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="ed-song-suggestion"
                        onPointerDown={event => event.preventDefault()}
                        onClick={() => {
                          setSong(s, j, {
                            name: existing.name,
                            source: existing.source.trim() ? existing.source : song.source,
                            lead: existing.lead.trim() ? existing.lead : song.lead,
                            note: existing.note.trim() ? existing.note : song.note,
                            link: existing.link.trim() ? existing.link : (song.link ?? ''),
                            lyrics: existing.lyrics.trim() ? existing.lyrics : (song.lyrics ?? ''),
                          });
                          setSuggestionRow(null);
                        }}
                      >
                        <span className="ed-song-suggestion-info">
                          <strong>{existing.name}</strong>
                          <small>{existing.source || 'Artista o fuente sin indicar'}</small>
                        </span>
                        <span className="ed-song-suggestion-details">
                          {existing.note && <small>{existing.note}</small>}
                          {existing.link.trim() && <small>Enlace</small>}
                          {existing.lyrics.trim() && <small>Letra</small>}
                        </span>
                      </button>)}
                    </div>
                  </> : <p className="ed-song-suggestions-empty" role="status">
                    {library.songsLoading
                      ? 'Buscando en el repertorio…'
                      : library.songsError
                        ? 'No se pudo cargar el repertorio. Revisa el aviso de error.'
                        : 'No encontramos coincidencias en el repertorio de esta iglesia y año.'}
                  </p>}
                </div>}
              </div>
              <input aria-label="Artista" value={song.source} placeholder="Artista" onChange={e => setSong(s, j, { source: e.target.value })} />
              <input aria-label="Voces de la canción" value={song.lead} placeholder="Voces" onChange={e => setSong(s, j, { lead: e.target.value })} />
              <input className="ed-link" type="url" inputMode="url" aria-label="Link de la canción" value={song.link ?? ''} placeholder="Link (YouTube, Spotify…)" onChange={e => setSong(s, j, { link: e.target.value })} />
              <input className="ed-song-note" aria-label="Nota de la canción" value={song.note} placeholder="Nota / tonalidad" onChange={e => setSong(s, j, { note: e.target.value })} />
              {canSaveGlobalSong && <IconBtn label="Guardar en repertorio global" onClick={() => { setLibraryError(''); void library.saveSong(toLibraryInput(song)).catch(cause => setLibraryError(cause instanceof Error ? cause.message : 'No se pudo guardar en el repertorio.')); }}><Bookmark /></IconBtn>}
              {(() => {
                const { chordLyrics, drumTab } = splitSongLyricsAndDrumTab(song.lyrics ?? '');
                const rowKey = `${s}-${j}`;
                const isSuggesting = suggestingRow === rowKey;
                const drumInputId = `ed-drum-tab-${s}-${j}`;
                return (
                  <details className="ed-lyrics" open={Boolean(song.lyrics) || undefined}>
                    <summary>Letra{chordLyrics.trim() ? ' · cargada' : ' · sin cargar'}{drumTab.trim() ? ' · batería' : ''}</summary>
                    <textarea aria-label="Letra de la canción" rows={6} maxLength={MAX_SONG_LYRICS_LENGTH} value={chordLyrics} placeholder="Pega aquí la letra de la canción" onChange={e => setSong(s, j, { lyrics: combineSongLyricsAndDrumTab(e.target.value, drumTab) })} />
                    <div className="ed-drum-tab-field">
                      <div className="drum-tab-field-head">
                        <label className="ed-drum-tab-label" htmlFor={drumInputId}>Tablatura de batería (opcional)</label>
                        <div className="drum-tab-field-actions">
                          <select
                            aria-label="Insertar ritmo básico"
                            className="drum-preset-select"
                            value=""
                            disabled={suggestingRow !== null}
                            onChange={e => {
                              const preset = BASIC_DRUM_PRESETS.find(item => item.id === e.target.value);
                              if (!preset) return;
                              const nextTab = drumTab.trim() ? `${drumTab.replace(/\n+$/, '')}\n\n${preset.tab}` : preset.tab;
                              setSong(s, j, { lyrics: combineSongLyricsAndDrumTab(chordLyrics, nextTab) });
                            }}
                          >
                            <option value="">Ritmos básicos…</option>
                            {BASIC_DRUM_PRESETS.map(preset => (
                              <option key={preset.id} value={preset.id}>{preset.label}</option>
                            ))}
                          </select>
                          <Button
                            variant="source"
                            size="source"
                            type="button"
                            className="today-btn drum-ai-btn"
                            disabled={suggestingRow !== null}
                            onClick={async () => {
                              setLibraryError('');
                              setSuggestingRow(rowKey);
                              try {
                                const suggested = await suggestDrumTab({
                                  name: song.name,
                                  source: song.source,
                                  note: song.note,
                                  lyrics: chordLyrics,
                                });
                                setSong(s, j, { lyrics: combineSongLyricsAndDrumTab(chordLyrics, suggested) });
                              } catch (cause) {
                                setLibraryError(cause instanceof Error ? cause.message : 'No se pudo sugerir la tablatura.');
                              } finally {
                                setSuggestingRow(null);
                              }
                            }}
                          >
                            <Sparkles className="icon" />
                            {isSuggesting ? 'Generando…' : 'Sugerir tablatura (IA)'}
                          </Button>
                        </div>
                      </div>
                      <textarea id={drumInputId} className="drum-tab-input" aria-label="Tablatura de batería" rows={5} maxLength={MAX_SONG_LYRICS_LENGTH} value={drumTab} placeholder={'Ej.\nVerso\nHH |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-------|'} onChange={e => setSong(s, j, { lyrics: combineSongLyricsAndDrumTab(chordLyrics, e.target.value) })} />
                    </div>
                  </details>
                );
              })()}
              <div className="ed-song-actions">
                <IconBtn label="Subir" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: move(x.songs, j, -1) } : x) })}><ArrowUp /></IconBtn>
                <IconBtn label="Bajar" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: move(x.songs, j, 1) } : x) })}><ArrowDown /></IconBtn>
                <IconBtn label="Quitar canción" danger onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: x.songs.filter((_, m) => m !== j) } : x) })}><Trash2 /></IconBtn>
              </div>
            </div>;
          })}
          <div className="ed-section-actions">
            <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: [...x.songs, { name: '', source: '', lead: '', note: '', link: '', lyrics: '' }] } : x) })}><Plus />Agregar canción</Button>
            <Button variant="source" size="source" type="button" className="ed-add secondary" onClick={() => setPicker(s)}><Search />Buscar en repertorio</Button>
          </div>
        </section>)}
        <Button variant="source" size="source" type="button" className="ed-add ed-add-big" onClick={() => set({ sections: [...value.sections, { title: 'NUEVA SECCIÓN', songs: [] }] })}><Plus />Agregar sección</Button>
      </div>
    </div>
    {library.songsError && <p className="form-error" role="alert">No se pudo cargar el repertorio completo: {library.songsError instanceof Error ? library.songsError.message : 'Error desconocido.'}</p>}
    {libraryError && <p className="form-error" role="alert">{libraryError}</p>}
    {picker !== null && <SongPicker
      songs={library.songs}
      isLoading={library.songsLoading}
      onClose={() => setPicker(null)}
      onSelect={song => { addSongToSection(picker, song); setPicker(null); }}
    />}
  </div>;
}
