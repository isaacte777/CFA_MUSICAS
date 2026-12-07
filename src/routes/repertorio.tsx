import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { servicesOptions } from '@/lib/services-query';
import { Button } from '@/components/ui/button';
import { songLink, type Service } from '@/lib/cfa-data';
import { ArrowLeft, Download, Library, LockKeyhole, Music2, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import {
  mergeSavedServiceSongs,
  recordSavedServices,
  songKey,
  type LibraryEntry,
  type LibrarySong,
} from '@/lib/library-data';
import { useChurchLibrary } from '@/lib/church-library';
import { SongLyricsButton } from '@/components/SongLyrics';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { cfaLogoUrl } from '@/lib/brand';

export const Route = createFileRoute('/repertorio')({
  head: () => ({
    meta: [
      { title: 'CFA Músicas · Repertorio' },
      { name: 'description', content: 'Canciones con letras y acordes, y convocados del ministerio de CFA Artes Caacupé.' },
      { property: 'og:title', content: 'CFA Músicas · Repertorio' },
      { property: 'og:description', content: 'Canciones, letras, acordes y equipos de CFA Artes Caacupé.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(servicesOptions(new Date().getFullYear())),
  component: Repertorio,
});

type Tab = 'songs' | 'people';
type Editing = { mode: 'new' } | { mode: 'edit'; song: LibrarySong } | null;

/**
 * Contenido del repertorio (tabs Canciones/Convocados + herramientas).
 * Se exporta para poder reutilizarlo inline en la página principal (nav tab)
 * sin necesidad de navegar a una ruta aparte.
 *
 * Cuando se usa inline (`inline: true`), muestra un header de sección con el
 * título y subtítulo; la página completa /repertorio no lo muestra porque
 * ya tiene su propia cabecera.
 */
export function RepertorioContent({ inline = false }: { inline?: boolean }) {
  const library = useChurchLibrary();
  const { people, roles } = library;
  const auth = useAdminAuth();
  const queryClient = useQueryClient();
  const { data: savedLists } = useSuspenseQuery(servicesOptions(new Date().getFullYear(), auth.multiTenantReady ? auth.activeChurchId : null));
  const globalSongKeys = useMemo(() => new Set(library.songs.map(songKey)), [library.songs]);
  const songs = useMemo(
    () => auth.multiTenantReady && auth.activeChurchId ? mergeSavedServiceSongs(library.songs, savedLists) : library.songs,
    [auth.activeChurchId, auth.multiTenantReady, library.songs, savedLists],
  );
  useEffect(() => {
    if (!auth.isAdmin || auth.multiTenantReady) return;
    const cachedLists = queryClient.getQueriesData<Array<{ content: Service; updatedAt: string }>>({ queryKey: ['services'] });
    recordSavedServices(cachedLists.flatMap(([, rows]) => rows ?? []));
  }, [savedLists, auth.isAdmin, auth.multiTenantReady, queryClient]);
  const [tab, setTab] = useState<Tab>('songs');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Editing>(null);
  const [mounted, setMounted] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [syncingLocalCatalog, setSyncingLocalCatalog] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);

  // Avoid SSR/client hydration mismatch: personalize only after mount.
  useEffect(() => setMounted(true), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? songs.filter(s => `${s.name} ${s.source} ${s.lead}`.toLowerCase().includes(q)) : songs;
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [songs, query]);

  function downloadBackup() {
    try {
      const url = URL.createObjectURL(new Blob([library.exportBackup()], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `cfa-musicas-repertorio-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setBackupFeedback({ kind: 'success', message: 'Respaldo descargado. Guárdalo de forma segura: incluye letras y nombres de convocados.' });
    } catch (error) {
      setBackupFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'No se pudo exportar el respaldo.' });
    }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBackupFeedback(null);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('El respaldo supera el límite de 5 MB.');
      const raw = await file.text();
      const confirmation = auth.multiTenantReady
        ? 'Se importarán las canciones al catálogo global y los convocados a la iglesia activa, sin borrar los datos existentes. ¿Continuar?'
        : 'Se reemplazará el almacenamiento local de canciones y convocados con el contenido del respaldo. ¿Continuar?';
      if (!window.confirm(confirmation)) return;
      const imported = await library.importBackup(raw);
      setBackupFeedback({ kind: 'success', message: `${auth.multiTenantReady ? 'Importación completada' : 'Respaldo restaurado'}: ${imported.songs} canciones, ${imported.people} personas y ${imported.roles} roles.` });
    } catch (error) {
      setBackupFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'No se pudo importar el respaldo.' });
    } finally {
      input.value = '';
    }
  }

  async function syncLocalCatalog() {
    if (!window.confirm('Se completará el catálogo compartido con las canciones guardadas en este dispositivo. Los datos que ya están cargados en Supabase se conservarán. ¿Continuar?')) return;
    setSyncingLocalCatalog(true);
    setBackupFeedback(null);
    try {
      const result = await library.syncLocalSongsToGlobal();
      setBackupFeedback({
        kind: result.localHasDetails ? 'success' : 'error',
        message: !result.localHasDetails
          ? 'Este dispositivo no tiene letras, tonalidades ni enlaces locales para enviar. Ejecuta esta acción en el navegador donde todavía aparece el repertorio completo.'
          : result.imported
            ? `Se compartieron ${result.imported} canciones con sus letras, tonalidades y enlaces.`
            : 'Los datos de este dispositivo ya están en el catálogo compartido.',
      });
    } catch (error) {
      setBackupFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'No se pudo completar el catálogo compartido.' });
    } finally {
      setSyncingLocalCatalog(false);
    }
  }

  return (
    <>
      {inline && (
        <div className="rep-inline-head">
          <div className="rep-inline-icon"><Library className="icon" /></div>
          <div className="rep-inline-text">
            <h2>Repertorio</h2>
            <p>Canciones con letra y acordes, y convocados del ministerio</p>
          </div>
          <div className="rep-inline-stats">
            <span><strong>{songs.length}</strong> canciones</span>
            <span><strong>{people.length + roles.length}</strong> convocados</span>
          </div>
        </div>
      )}
      {auth.isAdmin && <div className="library-backup-tools">
        <div>
          <strong>{auth.multiTenantReady ? 'Respaldo de la iglesia activa' : 'Respaldo del repertorio local'}</strong>
          <span>{auth.multiTenantReady ? 'El catálogo global se comparte; también se muestran las canciones de servicios guardados en la iglesia activa.' : 'Exporta antes de migrar las canciones y convocados a Supabase.'}</span>
        </div>
        <div className="library-backup-actions">
          <Button variant="source" size="source" className="today-btn" type="button" onClick={downloadBackup}><Download className="icon" />Exportar</Button>
          <Button variant="source" size="source" className="today-btn" type="button" onClick={() => backupInput.current?.click()}><Upload className="icon" />Importar</Button>
          {auth.multiTenantReady && auth.isSuperAdmin && <Button variant="source" size="source" className="today-btn" type="button" disabled={syncingLocalCatalog || library.isLoading} onClick={() => void syncLocalCatalog()}><Upload className="icon" />Completar catálogo</Button>}
          <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={event => void importBackup(event)} aria-label="Seleccionar respaldo de repertorio" />
        </div>
        {backupFeedback && <p className={`library-backup-feedback ${backupFeedback.kind}`} role={backupFeedback.kind === 'error' ? 'alert' : 'status'}>{backupFeedback.message}</p>}
      </div>}
      {library.error && <p className="library-backup-feedback error" role="alert">{library.error instanceof Error ? library.error.message : 'No se pudo cargar el repertorio.'}</p>}
      <div className="repertorio-tabs" role="tablist" aria-label="Secciones del repertorio">
          <Button variant="source" size="source" className={`rep-tab ${tab === 'songs' ? 'active' : ''}`} role="tab" aria-selected={tab === 'songs'} onClick={() => setTab('songs')}>
                <Music2 className="icon" />Canciones <span className="rep-count">{songs.length}</span>
              </Button>
              <Button variant="source" size="source" className={`rep-tab ${tab === 'people' ? 'active' : ''}`} role="tab" aria-selected={tab === 'people'} onClick={() => setTab('people')}>
                <Library className="icon" />Convocados <span className="rep-count">{people.length + roles.length}</span>
              </Button>
            </div>

            {tab === 'songs' ? (
              <SongsTab
                songs={filtered}
                isAdmin={auth.multiTenantReady ? auth.isSuperAdmin : auth.isAdmin}
                canEditSong={song => !auth.multiTenantReady || globalSongKeys.has(songKey(song))}
                editing={editing}
                query={query}
                onQuery={setQuery}
                onAdd={() => setEditing({ mode: 'new' })}
                onEditSong={song => setEditing({ mode: 'edit', song })}
                onCancelEdit={() => setEditing(null)}
                onSave={async input => {
                  await library.saveSong(input, editing?.mode === 'edit' ? editing.song.id : undefined);
                  setEditing(null);
                  setQuery('');
                }}
                onDelete={id => library.deleteSong(id)}
              />
            ) : (
              <ConvocadosTab
                people={people}
                roles={roles}
                isAdmin={auth.multiTenantReady ? auth.isChurchAdmin : auth.isAdmin}
                onAddPerson={name => library.saveRosterEntry('person', name)}
                onAddRole={name => library.saveRosterEntry('role', name)}
                onRemovePerson={id => library.deleteRosterEntry('person', id)}
                onRemoveRole={id => library.deleteRosterEntry('role', id)}
              />
            )}
      </>
    );
}

/**
 * Página completa de repertorio (header + contenido). Se mantiene para el
 * acceso directo a la ruta /repertorio; el nav principal usa <RepertorioContent/>
 * inline en la pantalla principal.
 */
function Repertorio() {
  const auth = useAdminAuth();
  return (
    <div className="repertorio-page">
      <header className="repertorio-header">
        <div className="repertorio-inner">
          <div className="brand">
            <div className="brand-logo"><img src={cfaLogoUrl} alt="CFA Artes" className="logo-img" /></div>
            <div className="brand-text"><h1>CFA ARTES</h1><p>Repertorio del ministerio</p></div>
          </div>
          <Link to="/" className="ghost-btn" aria-label="Volver al calendario"><ArrowLeft className="icon" />Calendario</Link>
        </div>
      </header>

      <main className="repertorio-main">
        {!auth.isAdmin ? (
          <div className="repertorio-locked">
            <div className="locked-card">
              <LockKeyhole className="locked-icon" />
              <h2>Acceso de administrador</h2>
              <p>El repertorio de canciones y convocados está disponible para administradores. Iniciá sesión para ver, editar y reutilizar el material del ministerio.</p>
              <Link to="/" className="primary-btn">Volver al calendario</Link>
              <p className="locked-hint">Usá “Administrar” en la cabecera para iniciar sesión.</p>
            </div>
          </div>
        ) : <RepertorioContent />}
      </main>
    </div>
  );
}

function SongsTab({
  songs,
  isAdmin,
  canEditSong,
  editing,
  query,
  onQuery,
  onAdd,
  onEditSong,
  onCancelEdit,
  onSave,
  onDelete,
}: {
  songs: LibrarySong[];
  isAdmin: boolean;
  canEditSong: (song: LibrarySong) => boolean;
  editing: Editing;
  query: string;
  onQuery: (value: string) => void;
  onAdd: () => void;
  onEditSong: (song: LibrarySong) => void;
  onCancelEdit: () => void;
  onSave: (input: Omit<LibrarySong, 'id' | 'updatedAt'>) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  return (
    <>
      <div className="repertorio-toolbar">
        <div className="repertorio-search">
          <Search className="icon" />
          <input value={query} onChange={e => onQuery(e.target.value)} placeholder="Buscar canción, artista o voz…" aria-label="Buscar canción" />
          {query && <Button variant="source" size="source" className="clear-btn" aria-label="Limpiar búsqueda" onClick={() => onQuery('')}><X className="icon" /></Button>}
        </div>
        {isAdmin && <Button variant="source" size="source" className="primary-btn" onClick={onAdd}><Plus className="icon" />Agregar canción</Button>}
      </div>
      {!isAdmin && <p className="repertorio-note">Solo Super Admin puede crear, editar o eliminar canciones del catálogo global.</p>}

      {editing && (
        <SongForm key={editing.mode === 'edit' ? editing.song.id : 'new'} song={editing.mode === 'edit' ? editing.song : null} onCancel={onCancelEdit} onSave={onSave} />
      )}

      {songs.length === 0 ? (
        <p className="hint">{query ? `No hay canciones para “${query}”.` : 'Aún no hay canciones en el repertorio.'}</p>
      ) : (
        <div className={`song-grid ${songs.length >= 12 ? 'is-scroll' : ''}`}>
          {songs.map((song, index) => (
            <article className="song-card" key={song.id}>
              <div className="song-card-head">
                <div className="song-card-titles">
                  <h3>{song.name}</h3>
                  {song.source && <p>{song.source}</p>}
                </div>
                <div className="song-card-actions">
                  {(song.lyrics.trim() || songLink(song)) && <SongLyricsButton song={song} songs={songs} songIndex={index} />}
                  {isAdmin && canEditSong(song) && (
                    <>
                      <Button variant="source" size="source" className="icon-btn" aria-label={`Editar ${song.name}`} title="Editar" onClick={() => onEditSong(song)}><Pencil className="icon" /></Button>
                      <Button variant="source" size="source" className="icon-btn danger" aria-label={`Eliminar ${song.name}`} title="Eliminar" onClick={() => { if (window.confirm(`¿Eliminar “${song.name}” del repertorio?`)) void onDelete(song.id); }}><Trash2 className="icon" /></Button>
                    </>
                  )}
                </div>
              </div>
              <div className="song-card-meta">
                {song.lead && <span><strong>Voces:</strong> {song.lead}</span>}
                {song.note && <span><strong>Tonalidad:</strong> {song.note}</span>}
                {songLink(song) && <a className="song-card-link" href={songLink(song) ?? undefined} target="_blank" rel="noopener noreferrer">{song.link}</a>}
              </div>
              {song.lyrics?.trim() && (
                <pre className="song-card-lyrics">{song.lyrics.split('\n').slice(0, 4).join('\n')}{song.lyrics.split('\n').length > 4 ? '\n…' : ''}</pre>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function SongForm({ song, onCancel, onSave }: { song: LibrarySong | null; onCancel: () => void; onSave: (input: Omit<LibrarySong, 'id' | 'updatedAt'>) => void | Promise<void> }) {
  const [name, setName] = useState(song?.name ?? '');
  const [source, setSource] = useState(song?.source ?? '');
  const [lead, setLead] = useState(song?.lead ?? '');
  const [note, setNote] = useState(song?.note ?? '');
  const [link, setLink] = useState(song?.link ?? '');
  const [lyrics, setLyrics] = useState(song?.lyrics ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setError(''); setBusy(true);
    try {
      await onSave({ name: name.trim(), source: source.trim(), lead: lead.trim(), note: note.trim(), link: link.trim(), lyrics });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar la canción.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="song-form" onSubmit={submit}>
      <h3>{song ? 'Editar canción' : 'Nueva canción'}</h3>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="song-form-grid">
        <label>Nombre<textarea value={name} rows={1} required onChange={e => setName(e.target.value)} placeholder="Nombre de la canción" /></label>
        <label>Artista / Fuente<input value={source} onChange={e => setSource(e.target.value)} placeholder="Ej. Cfa Music" /></label>
        <label>Voces<input value={lead} onChange={e => setLead(e.target.value)} placeholder="Quién la dirige" /></label>
        <label>Tonalidad / Nota<input value={note} onChange={e => setNote(e.target.value)} placeholder="Ej. Do Mayor" /></label>
        <label className="song-form-wide">Link (YouTube, Spotify…)<input type="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" /></label>
        <label className="song-form-wide">Letra y acordes<textarea value={lyrics} rows={8} maxLength={20000} onChange={e => setLyrics(e.target.value)} placeholder="Pega aquí la letra con sus acordes" /></label>
      </div>
      <div className="song-form-actions">
        <Button variant="source" size="source" type="button" className="today-btn" disabled={busy} onClick={onCancel}>Cancelar</Button>
        <Button variant="source" size="source" type="submit" className="primary-btn" disabled={busy}>{busy ? 'Guardando…' : song ? 'Guardar cambios' : 'Agregar al repertorio'}</Button>
      </div>
    </form>
  );
}

function ConvocadosTab({ people, roles, isAdmin, onAddPerson, onAddRole, onRemovePerson, onRemoveRole }: {
  people: LibraryEntry[];
  roles: LibraryEntry[];
  isAdmin: boolean;
  onAddPerson: (name: string) => void | Promise<void>;
  onAddRole: (name: string) => void | Promise<void>;
  onRemovePerson: (id: string) => void | Promise<void>;
  onRemoveRole: (id: string) => void | Promise<void>;
}) {
  const [person, setPerson] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState('');

  async function addP() { if (person.trim()) { setError(''); try { await onAddPerson(person); setPerson(''); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo agregar la persona.'); } } }
  async function addR() { if (role.trim()) { setError(''); try { await onAddRole(role); setRole(''); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo agregar el rol.'); } } }
  async function remove(action: () => void | Promise<void>) { setError(''); try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo quitar el elemento.'); } }

  return (
    <div className="convocados-wrap">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!isAdmin && <p className="repertorio-note">Los convocados y roles solo pueden ser modificados por el administrador de la iglesia activa.</p>}
      <section className="convocados-col">
        <h3>Personas <span className="rep-count">{people.length}</span></h3>
        <p className="convocados-help">Aparecen al escribir voces y músicos en una lista, y como sugerencias para reutilizarlas.</p>
        {isAdmin && (
          <div className="convocados-add">
            <input value={person} onChange={e => setPerson(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addP(); } }} placeholder="Nombre de persona" aria-label="Nueva persona" />
            <Button variant="source" size="source" className="primary-btn" type="button" onClick={addP}><Plus className="icon" />Agregar</Button>
          </div>
        )}
        {people.length === 0 ? <p className="hint">Sin nombres todavía.</p> : (
          <div className="convocados-chips">
            {people.map(entry => (
              <span className="conv-chip" key={entry.id}>{entry.name}{isAdmin && <Button variant="source" size="source" type="button" aria-label={`Quitar ${entry.name}`} onClick={() => void remove(() => onRemovePerson(entry.id))}><X className="icon" /></Button>}</span>
            ))}
          </div>
        )}
      </section>

      <section className="convocados-col">
        <h3>Roles / Instrumentos <span className="rep-count">{roles.length}</span></h3>
        <p className="convocados-help">Cargos como Teclado, Batería o Voces, listos para reutilizar en cada planilla.</p>
        {isAdmin && (
          <div className="convocados-add">
            <input value={role} onChange={e => setRole(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addR(); } }} placeholder="Nombre del rol" aria-label="Nuevo rol" />
            <Button variant="source" size="source" className="primary-btn" type="button" onClick={addR}><Plus className="icon" />Agregar</Button>
          </div>
        )}
        {roles.length === 0 ? <p className="hint">Sin roles todavía.</p> : (
          <div className="convocados-chips">
            {roles.map(entry => (
              <span className="conv-chip" key={entry.id}>{entry.name}{isAdmin && <Button variant="source" size="source" type="button" aria-label={`Quitar ${entry.name}`} onClick={() => void remove(() => onRemoveRole(entry.id))}><X className="icon" /></Button>}</span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
