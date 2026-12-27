import { ArrowDown, ArrowUp, Plus, Trash2, Search, Bookmark, X, Pencil } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SongCategorySelect } from '@/components/SongCategorySelect';
import { sectionCategory } from '@/lib/repertorio-sections';
import { songCategoryLabels } from '@/lib/song-category';
import { SongPicker } from '@/components/SongPicker';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { normalizeSongSearch, toLibraryInput, toSong, type LibrarySong } from '@/lib/library-data';
import { useChurchLibrary } from '@/lib/church-library';
import { combineSongLyricsAndDrumTab, MAX_SONG_LYRICS_LENGTH, splitSongDrumDetails } from '@/lib/drum-tablature';
import { DrumVideoField } from '@/components/DrumVideoField';
import { DrumTabEditor } from '@/components/DrumTabEditor';
import type { Service, Song } from '@/lib/cfa-data';

type Props = { value: Service; onChange: (next: Service) => void; serviceYear?: number };

function move<T>(list: T[], i: number, d: number) {
  const j = i + d; if (j < 0 || j >= list.length) return list;
  const current = list[i], target = list[j]; if (current === undefined || target === undefined) return list;
  const next = [...list]; next[i] = target; next[j] = current; return next;
}

function IconBtn({ label, onClick, children, danger, className }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean; className?: string }) {
  return <Button variant="source" size="source" type="button" className={`ed-icon ${danger ? 'danger' : ''} ${className ?? ''}`} aria-label={label} title={label} onClick={onClick}>{children}</Button>;
}

type Tab =
  | { id: 'convocados'; label: string; kind: 'convocados' }
  | { id: 'voces'; label: string; kind: 'voces' }
  | { id: `sec-${number}`; label: string; kind: 'section'; index: number };

/** Búsqueda de canciones existentes con título parecido al ingresado. */
function findSongSuggestions(librarySongs: LibrarySong[], sections: Service['sections'], title: string, sectionIndex: number, songIndex: number): LibrarySong[] {
  const query = normalizeSongSearch(title);
  if (query.length < 2) return [];
  const songsInService: LibrarySong[] = sections.flatMap((section, currentSection) =>
    section.songs.flatMap((song, currentSong) => currentSection === sectionIndex && currentSong === songIndex ? [] : [{
      ...song,
      id: `current-service-${currentSection}-${currentSong}`,
      updatedAt: 0,
      link: song.link ?? '',
      lyrics: song.lyrics ?? '',
    }]),
  );
  const candidates = new Map<string, LibrarySong>();
  for (const song of [...librarySongs, ...songsInService]) {
    const identity = `${normalizeSongSearch(song.name)}::${normalizeSongSearch(song.source)}`;
    if (!candidates.has(identity)) candidates.set(identity, song);
  }
  return [...candidates.values()]
    .filter(song => normalizeSongSearch(`${song.name} ${song.source}`).includes(query))
    .sort((a, b) => {
      const exactMatch = Number(normalizeSongSearch(b.name) === query) - Number(normalizeSongSearch(a.name) === query);
      return exactMatch || a.name.localeCompare(b.name, 'es') || a.source.localeCompare(b.source, 'es');
    })
    .slice(0, 5);
}

export function ScheduleEditor({ value, onChange, serviceYear = new Date().getFullYear() }: Props) {
  const auth = useAdminAuth();
  const library = useChurchLibrary(serviceYear);
  const { people, roles } = library;
  const [picker, setPicker] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [libraryError, setLibraryError] = useState('');
  const [suggestionRow, setSuggestionRow] = useState<{ section: number; song: number } | null>(null);
  const [titlesOpen, setTitlesOpen] = useState(false);
  const canSaveGlobalSong = auth.multiTenantReady ? auth.isSuperAdmin : auth.isAdmin;
  const set = (patch: Partial<Service>) => onChange({ ...value, ...patch });
  const setSong = (s: number, j: number, patch: Partial<Song>) => set({ sections: value.sections.map((sec, i) => i !== s ? sec : { ...sec, songs: sec.songs.map((song, k) => k === j ? { ...song, ...patch } : song) }) });
  const addSongToSection = (s: number, song: LibrarySong) => set({ sections: value.sections.map((sec, i) => i !== s ? sec : { ...sec, songs: [...sec.songs, toSong(song)] }) });

  // Lista unificada de secciones del editor, en orden: Convocados, Voces y
  // cada sección dinámica. El carrusel usa estos nombres como tabs. La
  // configuración de Publicación vive en un pie de página aparte (ver más abajo).
  const tabs: Tab[] = [
    { id: 'convocados', label: 'Convocados', kind: 'convocados' },
    { id: 'voces', label: 'Voces', kind: 'voces' },
    ...value.sections.map((sec, i) => ({ id: `sec-${i}`, label: sec.title || 'Sección', kind: 'section', index: i }) as Tab),
  ];

  // Mantener el tab activo válido si cambian las secciones (agregar/quitar).
  useEffect(() => {
    if (active > tabs.length - 1) setActive(Math.max(0, tabs.length - 1));
  }, [tabs.length, active]);

  // tabs siempre tiene al menos Convocados y Voces, así que el tab activo existe.
  const tab = tabs[active] as Tab;

  // Añadir un nuevo título de sección al carrusel. El nuevo título se acomoda
  // al final de la lista de secciones y se selecciona para editarlo.
  function addSection() {
    const next = [...value.sections, { title: 'NUEVA SECCIÓN', songs: [] }];
    set({ sections: next });
    setActive(tabs.length); // índice del nuevo tab (los tabs de secciones siguen a Convocados/Voces)
  }

  // Quitar un título de sección del carrusel, reajustando el tab activo.
  function removeSection(index: number) {
    const next = value.sections.filter((_, i) => i !== index);
    set({ sections: next });
    const sectionTabIndex = 2 + index; // Convocados(0) + Voces(1) + el índice de la sección
    if (active === sectionTabIndex || active > next.length + 1) {
      setActive(Math.min(sectionTabIndex, Math.max(0, next.length + 1)));
    }
  }

  return <div className="ed-wrap">
    <datalist id="library-roles">{roles.map(entry => <option key={entry.id} value={entry.name} />)}</datalist>
    <datalist id="library-people">{people.map(entry => <option key={entry.id} value={entry.name} />)}</datalist>

    {/* Carrusel de secciones (funcional en móvil y desktop). Cada boton es el
        titulo de una seccion de la planilla. El boton de lapiz al inicio abre
        una ventana aparte para editar y agregar titulos. */}
    <div className="ed-tabs" role="tablist" aria-label="Secciones del editor">
      <IconBtn label="Editar títulos" className="ed-tabs-edit" onClick={() => setTitlesOpen(true)}><Pencil /></IconBtn>
      {tabs.map((t, i) => (
        <Button key={t.id} variant="source" size="source" type="button" role="tab" aria-selected={i === active} className={`ed-tab ${i === active ? 'active' : ''}`} onClick={() => setActive(i)}>
          {t.label}
        </Button>
      ))}
    </div>

    {/* Panel de la sección activa */}
    <div className="ed-panel">
      {tab.kind === 'convocados' && (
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
      )}

      {tab.kind === 'voces' && (
        <section className="ed-card"><h3>Voces</h3>
          {value.voces.map((v, i) => <div className="ed-line" key={i}>
            <input aria-label={`Voz ${i + 1}`} value={v} placeholder="Nombre" list="library-people" onChange={e => set({ voces: value.voces.map((x, k) => k === i ? e.target.value : x) })} />
            <IconBtn label="Subir voz" onClick={() => set({ voces: move(value.voces, i, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar voz" onClick={() => set({ voces: move(value.voces, i, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar voz" danger onClick={() => set({ voces: value.voces.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ voces: [...value.voces, ''] })}><Plus />Agregar voz</Button>
        </section>
      )}

      {tab.kind === 'section' && (
        <SectionCard
          index={tab.index}
          service={value}
          library={library}
          canSaveGlobalSong={canSaveGlobalSong}
          suggestionRow={suggestionRow}
          setSuggestionRow={setSuggestionRow}
          onSaveGlobal={song => { setLibraryError(''); void library.saveSong(toLibraryInput(song)).catch(cause => setLibraryError(cause instanceof Error ? cause.message : 'No se pudo guardar en el repertorio.')); }}
          setLibraryError={setLibraryError}
          onChange={set}
          onSetSong={setSong}
          onPicker={() => setPicker(tab.index)}
        />
      )}
    </div>

    {/* Pie de página: opciones de administración sobre la publicación de la lista */}
    <footer className="ed-publish-footer">
      <div className="ed-publish-footer-inner">
        <span className="ed-publish-footer-label">Publicación</span>
        <label className="ed-publish-option">
          <input
            type="checkbox"
            checked={value.publishSchedule === true}
            onChange={event => set({ publishSchedule: event.target.checked })}
          />
          <span>Publicar esta planilla para los usuarios</span>
        </label>
        <p className="ed-publish-footer-hint">Guarda como borrador para ocultar toda la planilla. Publícala cuando esté lista para que los usuarios puedan verla.</p>
      </div>
    </footer>

    {library.songsError && <p className="form-error" role="alert">No se pudo cargar el repertorio completo: {library.songsError instanceof Error ? library.songsError.message : 'Error desconocido.'}</p>}
    {libraryError && <p className="form-error" role="alert">{libraryError}</p>}
    {picker !== null && <SongPicker
      songs={library.songs}
      catalogEditor={library.catalogEditor}
      isLoading={library.songsLoading}
      categoryTarget={value.sections[picker]?.title ?? ''}
      onClose={() => setPicker(null)}
      onSelect={song => { addSongToSection(picker, song); setPicker(null); }}
    />}

    {titlesOpen && (
      <TitlesEditor
        sections={value.sections}
        activeTab={active}
        onRename={(i, title) => {
          set({ sections: value.sections.map((sec, k) => k === i ? { ...sec, title } : sec) });
        }}
        onAdd={() => addSection()}
        onRemove={(i) => removeSection(i)}
        onClose={() => setTitlesOpen(false)}
        onSelect={(i) => { setActive(2 + i); setTitlesOpen(false); }}
      />
    )}
  </div>;
}

/** Panel completo de una sección dinámica (canciones), con sugerencias y editor de batería. */
function SectionCard({
  index,
  service,
  library,
  canSaveGlobalSong,
  suggestionRow,
  setSuggestionRow,
  setLibraryError,
  onSaveGlobal,
  onChange,
  onSetSong,
  onPicker,
}: {
  index: number;
  service: Service;
  library: ReturnType<typeof useChurchLibrary>;
  canSaveGlobalSong: boolean;
  suggestionRow: { section: number; song: number } | null;
  setSuggestionRow: (row: { section: number; song: number } | null) => void;
  setLibraryError: (message: string) => void;
  onSaveGlobal: (song: Song) => void;
  onChange: (patch: Partial<Service>) => void;
  onSetSong: (s: number, j: number, patch: Partial<Song>) => void;
  onPicker: () => void;
}) {
  const sec = service.sections[index];
  if (!sec) return null;
  const defaultCategory = sectionCategory(sec.title);
  const categoryPlaceholder = defaultCategory ? `Según la sección: ${songCategoryLabels[defaultCategory]}` : 'Sin categoría';
  const patchSections = (sections: Service['sections']) => onChange({ sections });
  return <section className="ed-card"><div className="ed-line ed-section">
    <input aria-label="Nombre de la sección" className="ed-title" value={sec.title} onChange={e => patchSections(service.sections.map((x, k) => k === index ? { ...x, title: e.target.value } : x))} />
    <IconBtn label="Subir sección" onClick={() => patchSections(move(service.sections, index, -1))}><ArrowUp /></IconBtn>
    <IconBtn label="Bajar sección" onClick={() => patchSections(move(service.sections, index, 1))}><ArrowDown /></IconBtn>
    <IconBtn label="Quitar sección" danger onClick={() => patchSections(service.sections.filter((_, k) => k !== index))}><Trash2 /></IconBtn>
  </div>
    {sec.songs.map((song, j) => {
      const isSuggestionRow = suggestionRow?.section === index && suggestionRow.song === j;
      const suggestionQuery = normalizeSongSearch(song.name);
      const hasSuggestionQuery = isSuggestionRow && suggestionQuery.length >= 2;
      const suggestions = hasSuggestionQuery ? findSongSuggestions(library.songs, service.sections, song.name, index, j) : [];
      const suggestionsId = `ed-song-suggestions-${index}-${j}`;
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
            onFocus={() => setSuggestionRow({ section: index, song: j })}
            onChange={event => {
              setSuggestionRow({ section: index, song: j });
              onSetSong(index, j, { name: event.target.value });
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
                    onSetSong(index, j, {
                      name: existing.name,
                      source: existing.source.trim() ? existing.source : song.source,
                      lead: existing.lead.trim() ? existing.lead : song.lead,
                      note: existing.note.trim() ? existing.note : song.note,
                      link: existing.link.trim() ? existing.link : (song.link ?? ''),
                      lyrics: existing.lyrics.trim() ? existing.lyrics : (song.lyrics ?? ''),
                      category: song.category ?? (defaultCategory ? undefined : existing.category),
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
                  : 'No encontramos coincidencias en el repertorio de esta iglesia.'}
            </p>}
          </div>}
        </div>
        <input aria-label="Artista" value={song.source} placeholder="Artista" onChange={e => onSetSong(index, j, { source: e.target.value })} />
        <input aria-label="Voces de la canción" value={song.lead} placeholder="Voces" onChange={e => onSetSong(index, j, { lead: e.target.value })} />
        <input className="ed-link" type="url" inputMode="url" aria-label="Link de la canción" value={song.link ?? ''} placeholder="Link (YouTube, Spotify…)" onChange={e => onSetSong(index, j, { link: e.target.value })} />
        <input className="ed-song-note" aria-label="Nota de la canción" value={song.note} placeholder="Nota / tonalidad" onChange={e => onSetSong(index, j, { note: e.target.value })} />
        <SongCategorySelect label="Categoría en esta lista" value={song.category}
          emptyLabel={categoryPlaceholder}
          onChange={category => onSetSong(index, j, { category })} />
        {canSaveGlobalSong && <IconBtn label="Guardar en repertorio global" onClick={() => onSaveGlobal({ ...song, category: song.category ?? defaultCategory })}><Bookmark /></IconBtn>}
        {(() => {
          const { chordLyrics, drumTab, drumPdf, songsterrTabUrl, drumBpm, drumVideoUrl } = splitSongDrumDetails(song.lyrics ?? '');
          const drumInputId = `ed-drum-tab-${index}-${j}`;
          return (
            <>
            <DrumVideoField value={drumVideoUrl ?? ''} commitValidOnly onChange={next => onSetSong(index, j, { lyrics: combineSongLyricsAndDrumTab(chordLyrics, drumTab, drumPdf, songsterrTabUrl, drumBpm, next) })} />
            <details className="ed-lyrics" open={Boolean(song.lyrics) || undefined}>
              <summary>Letra{chordLyrics.trim() ? ' · cargada' : ' · sin cargar'}{(drumTab.trim() || drumPdf.trim()) ? ' · batería' : ''}</summary>
              <textarea aria-label="Letra de la canción" rows={6} maxLength={MAX_SONG_LYRICS_LENGTH} value={chordLyrics} placeholder="Pega aquí la letra de la canción" onChange={e => onSetSong(index, j, { lyrics: combineSongLyricsAndDrumTab(e.target.value, drumTab, drumPdf, songsterrTabUrl, drumBpm, drumVideoUrl) })} />
              <div className="ed-drum-tab-field">
                <DrumTabEditor
                  id={drumInputId}
                  labelClassName="ed-drum-tab-label"
                  value={drumTab}
                  pdfValue={drumPdf}
                  chordLyrics={chordLyrics}
                  songName={song.name}
                  songSource={song.source}
                  songNote={song.note}
                  songLink={song.link}
                  onChange={(nextTab, bpm) => onSetSong(index, j, { lyrics: combineSongLyricsAndDrumTab(chordLyrics, nextTab, drumPdf, songsterrTabUrl, bpm ?? drumBpm, drumVideoUrl) })}
                  onPdfChange={nextPdf => onSetSong(index, j, { lyrics: combineSongLyricsAndDrumTab(chordLyrics, drumTab, nextPdf, songsterrTabUrl, drumBpm, drumVideoUrl) })}
                  onError={setLibraryError}
                />
              </div>
            </details>
            </>
          );
        })()}
        <div className="ed-song-actions">
          <IconBtn label="Subir" onClick={() => patchSections(service.sections.map((x, k) => k === index ? { ...x, songs: move(x.songs, j, -1) } : x))}><ArrowUp /></IconBtn>
          <IconBtn label="Bajar" onClick={() => patchSections(service.sections.map((x, k) => k === index ? { ...x, songs: move(x.songs, j, 1) } : x))}><ArrowDown /></IconBtn>
          <IconBtn label="Quitar canción" danger onClick={() => patchSections(service.sections.map((x, k) => k === index ? { ...x, songs: x.songs.filter((_, m) => m !== j) } : x))}><Trash2 /></IconBtn>
        </div>
      </div>;
    })}
    <div className="ed-section-actions">
      <Button variant="source" size="source" type="button" className="ed-add" onClick={() => patchSections(service.sections.map((x, k) => k === index ? { ...x, songs: [...x.songs, { name: '', source: '', lead: '', note: '', link: '', lyrics: '' }] } : x))}><Plus />Agregar canción</Button>
      <Button variant="source" size="source" type="button" className="ed-add secondary" onClick={onPicker}><Search />Buscar en repertorio</Button>
    </div>
  </section>;
}

/** Ventana aparte para editar y agregar los titulos de las secciones del carrusel. */
function TitlesEditor({
  sections,
  activeTab,
  onRename,
  onAdd,
  onRemove,
  onClose,
  onSelect,
}: {
  sections: Service['sections'];
  activeTab: number;
  onRename: (index: number, title: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onClose: () => void;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="ed-modal-overlay" role="dialog" aria-modal="true" aria-label="Editar títulos de la planilla">
      <div className="ed-modal">
        <div className="ed-modal-head">
          <div>
            <h3>Títulos de la planilla</h3>
            <p>Cada título es un boton del carrusel. Edita, agrega o quita los que necesites; se organizan en la lista.</p>
          </div>
          <IconBtn label="Cerrar" onClick={onClose}><X /></IconBtn>
        </div>

        <div className="ed-modal-body">
          {sections.length === 0 && (
            <p className="ed-modal-empty">No hay títulos aún. Pulsa “Agregar título” para crear el primero.</p>
          )}
          {sections.map((sec, i) => {
            const tabIndex = 2 + i;
            const isActive = activeTab === tabIndex;
            return (
              <div key={i} className={`ed-title-row ${isActive ? 'active' : ''}`}>
                <span className="ed-title-row-index">{i + 1}</span>
                <input
                  className="ed-title-row-input"
                  aria-label={`Título ${i + 1}`}
                  value={sec.title}
                  placeholder="Título de la sección"
                  onChange={e => onRename(i, e.target.value)}
                />
                <button
                  type="button"
                  className={`ed-title-row-btn ${isActive ? 'on' : ''}`}
                  onClick={() => onSelect(i)}
                  title={isActive ? 'Sección activa' : 'Seleccionar en el editor'}
                >
                  {isActive ? 'Activo' : 'Ver'}
                </button>
                <IconBtn label="Quitar título" danger onClick={() => onRemove(i)}><Trash2 /></IconBtn>
              </div>
            );
          })}
        </div>

        <div className="ed-modal-foot">
          <Button variant="source" size="source" type="button" className="ed-add" onClick={onAdd}><Plus />Agregar título</Button>
        </div>
      </div>
    </div>
  );
}
