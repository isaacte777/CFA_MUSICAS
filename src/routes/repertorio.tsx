import * as CatalogMenu from '@radix-ui/react-dropdown-menu';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { servicesOptions } from '@/lib/services-query';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { songLink, youtubeId } from '@/lib/cfa-data';
import { ArrowLeft, ArrowDownUp, ChevronDown, Download, Ellipsis, ExternalLink, Info, Library, LockKeyhole, Music2, Pencil, Play, Plus, RefreshCw, Search, SlidersHorizontal, Trash2, Upload, X } from 'lucide-react';
import {
  matchesSongSearch,
  songKey,
  type LibraryEntry,
  type LibrarySong,
} from '@/lib/library-data';
import { useChurchLibrary } from '@/lib/church-library';
import { SongLyricsButton } from '@/components/SongLyrics';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { cfaLogoUrl } from '@/lib/brand';
import { useBackPanel } from '@/lib/use-back-panel';
import { APP_BACK_EVENT } from '@/lib/app-back-navigation';
import { splitSongDrumDetails } from '@/lib/drum-tablature';
import { CatalogSongEditorDialog } from '@/components/CatalogSongEditorDialog';
import { RepertoireSongSources } from '@/components/RepertoireSongSources';
import { SongForm, type SongEditor } from '@/components/SongForm';
import { repertoireTone } from '@/lib/repertorio-tone';
import { repertoireSections, type RepertoireSection, type RepertoireSectionIndex } from '@/lib/repertorio-sections';
import { songCategoryLabels } from '@/lib/song-category';
import '@/components/repertorio-catalog.css';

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

const CATALOG_SCROLL_THRESHOLD = 10;

type Tab = 'songs' | 'people';
type Editing = { mode: 'new' } | { mode: 'edit'; song: LibrarySong } | null;
type RepertorioContentProps = {
  inline?: boolean;
  serviceYear?: number;
  activeTab?: Tab;
  onActiveTabChange?: (tab: Tab) => void;
};

/**
 * Contenido del repertorio (tabs Canciones/Convocados + herramientas).
 * Se exporta para poder reutilizarlo inline en la página principal (nav tab)
 * sin necesidad de navegar a una ruta aparte.
 *
 * Cuando se usa inline (`inline: true`), muestra un header de sección con el
 * título y subtítulo; la página completa /repertorio no lo muestra porque
 * ya tiene su propia cabecera.
 */
export function RepertorioContent({ inline = false, activeTab, onActiveTabChange, serviceYear }: RepertorioContentProps) {
  const library = useChurchLibrary(serviceYear);
  const { songs, people, roles } = library;
  const auth = useAdminAuth();
  const [internalTab, setInternalTab] = useState<Tab>('songs');
  const tab = activeTab ?? internalTab;
  const setTab = onActiveTabChange ?? setInternalTab;
  const peopleBack = useBackPanel(tab === 'people', open => setInternalTab(open ? 'people' : 'songs'), !inline);
  const closePeople = useRef(peopleBack.hide);
  closePeople.current = peopleBack.hide;
  function openRepertoireTab(next: Tab) {
    if (inline) setTab(next);
    else if (next === 'songs') peopleBack.hide();
    else peopleBack.show();
  }
  const [query, setQuery] = useState('');
  const [managedSong, setManagedSong] = useState<{ song: LibrarySong; scope: string } | null>(null);
  const [songFeedback, setSongFeedback] = useState('');
  const managementTrigger = useRef<HTMLButtonElement | null>(null);
  const managedKey = managedSong ? songKey(managedSong.song) : '';
  const managedOccurrences = library.songOccurrences?.get(managedKey) ?? [];
  const managedCopy = library.personalSongCopies?.get(managedKey);
  const canManageSong = (song: LibrarySong) => Boolean(library.listManagementScope &&
    (library.songOccurrences?.has(songKey(song)) || library.personalSongCopies?.has(songKey(song))));
  function closeManagement() {
    setManagedSong(null);
    const trigger = managementTrigger.current;
    managementTrigger.current = null;
    requestAnimationFrame(() => { if (trigger?.isConnected) trigger.focus({ preventScroll: true }); });
  }
  useEffect(() => {
    setManagedSong(null);
    setSongFeedback('');
    managementTrigger.current = null;
  }, [library.listManagementScope]);
  function openManagement(song: LibrarySong, origin: HTMLButtonElement) {
    if (!library.listManagementScope || !canManageSong(song)) return;
    managementTrigger.current = origin;
    setSongFeedback('');
    setManagedSong({ song, scope: library.listManagementScope });
  }
  const [editing, setEditing] = useState<Editing>(null);
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [syncingLocalCatalog, setSyncingLocalCatalog] = useState(false);
  const backupInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inline) return; // The calendar owns browser history for inline tabs.
    function handleAppBack(event: Event) {
      if (event.defaultPrevented || tab !== 'people') return;
      event.preventDefault();
      closePeople.current();
    }
    window.addEventListener(APP_BACK_EVENT, handleAppBack);
    return () => window.removeEventListener(APP_BACK_EVENT, handleAppBack);
  }, [inline, tab]);

  const filtered = useMemo(() => {
    const list = query ? songs.filter(song => matchesSongSearch(song, query)) : songs;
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
    if (!window.confirm('Se completarán únicamente los datos faltantes de canciones que ya existen en el catálogo global, usando este dispositivo como respaldo. No se agregarán canciones ausentes ni se restaurarán canciones eliminadas. ¿Continuar?')) return;
    setSyncingLocalCatalog(true);
    setBackupFeedback(null);
    try {
      const result = await library.syncLocalSongsToGlobal();
      setBackupFeedback({
        kind: 'success',
        message: !result.matchedSongs
          ? 'No hay coincidencias con el catálogo actual. No se agregaron ni se restauraron canciones.'
          : !result.localHasDetails
            ? 'No hay letras, tonalidades ni enlaces adicionales para completar las canciones existentes.'
            : result.imported
              ? `Se completaron los datos de ${result.imported} canciones existentes en el catálogo global.`
              : 'Los datos disponibles de las canciones coincidentes ya están completos.',
      });
    } catch (error) {
      setBackupFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'No se pudo completar el catálogo compartido.' });
    } finally {
      setSyncingLocalCatalog(false);
    }
  }

  const backupMenu = auth.isAdmin && (
    <CatalogMenu.Root modal={false}>
      <CatalogMenu.Trigger className="rep-catalog-backup-trigger" aria-busy={syncingLocalCatalog}>
        <Download aria-hidden="true" /><span>Respaldo</span><ChevronDown className="rep-catalog-backup-chevron" aria-hidden="true" />
      </CatalogMenu.Trigger>
      <CatalogMenu.Portal>
        <CatalogMenu.Content className="rep-catalog-row-menu rep-catalog-backup-menu" align="end" sideOffset={6} collisionPadding={12}>
          <CatalogMenu.Label className="rep-catalog-backup-label">
            {auth.multiTenantReady ? 'Respaldo de la iglesia activa' : 'Respaldo del repertorio local'}
          </CatalogMenu.Label>
          <CatalogMenu.Item className="rep-catalog-row-menu-item" onSelect={downloadBackup}>
            <Download aria-hidden="true" />Exportar
          </CatalogMenu.Item>
          <CatalogMenu.Item className="rep-catalog-row-menu-item" onSelect={() => backupInput.current?.click()}>
            <Upload aria-hidden="true" />Importar
          </CatalogMenu.Item>
          {auth.multiTenantReady && auth.isSuperAdmin && (
            <CatalogMenu.Item className="rep-catalog-row-menu-item" disabled={syncingLocalCatalog || library.isLoading} onSelect={() => void syncLocalCatalog()}>
              <RefreshCw aria-hidden="true" />{syncingLocalCatalog ? 'Completando…' : 'Completar datos'}
            </CatalogMenu.Item>
          )}
        </CatalogMenu.Content>
      </CatalogMenu.Portal>
    </CatalogMenu.Root>
  );

  return (
    <>
      <RepertorioNav compact={inline} tools={backupMenu} tab={tab} songs={songs.length} people={people.length + roles.length} onTab={openRepertoireTab} />
      {auth.isAdmin && <>
        <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={event => void importBackup(event)} aria-label="Seleccionar respaldo de repertorio" />
        {backupFeedback && <p className={`library-backup-feedback rep-catalog-backup-feedback ${backupFeedback.kind}`} role={backupFeedback.kind === 'error' ? 'alert' : 'status'}>{backupFeedback.message}</p>}
      </>}
      {songFeedback && <p className="library-backup-feedback rep-catalog-backup-feedback success" role="status">{songFeedback}</p>}
      {library.error && <p className="library-backup-feedback error" role="alert">{library.error instanceof Error ? library.error.message : 'No se pudo cargar el repertorio.'}</p>}

            {tab === 'songs' ? (
              <SongsTab
                songs={filtered}
                loading={library.songsLoading}
                sectionIndex={library.repertoireSectionIndex}
                isAdmin={auth.multiTenantReady ? auth.isSuperAdmin : auth.isAdmin}
                catalogEditor={library.catalogEditor}
                canManageSong={canManageSong}
                onManageSong={openManagement}
                editing={editing}
                query={query}
                onQuery={setQuery}
                onAdd={() => setEditing({ mode: 'new' })}
                onEditSong={song => setEditing({ mode: 'edit', song })}
                onCancelEdit={() => setEditing(null)}
                onSave={async input => {
                  await library.saveSong(input, editing?.mode === 'edit' ? editing.song.id : undefined);
                  if (editing?.mode !== 'edit' || input.name !== editing.song.name || input.source !== editing.song.source || input.lead !== editing.song.lead) setQuery('');
                  setEditing(null);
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
      {managedSong && managedSong.scope === library.listManagementScope && (managedOccurrences.length || managedCopy) ?
        <RepertoireSongSources name={managedSong.song.name} occurrences={managedOccurrences} personal={managedCopy} onClose={closeManagement}
          onSave={async (replacement, occurrence) => {
            if (occurrence) await library.updateListSong(occurrence, replacement);
            else await library.updatePersonalSong(managedKey, replacement);
            setSongFeedback(replacement ? 'Cambios guardados.' : occurrence ? 'Canción quitada de la lista seleccionada.' : 'Copia quitada de este dispositivo.');
            if (replacement && replacement.name !== managedSong.song.name) setQuery('');
          }} /> : null}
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

export function RepertorioNav({ compact = false, tab, songs, people, onTab, tools }: {
  compact?: boolean;
  tab: Tab;
  songs: number;
  people: number;
  onTab: (next: Tab) => void;
  tools?: ReactNode;
}) {
  const tabs = <div className="repertorio-tabs" role="tablist" aria-label="Secciones del repertorio">
    <Button variant="source" size="source" className={`rep-tab ${tab === 'songs' ? 'active' : ''}`} role="tab" aria-selected={tab === 'songs'} onClick={() => onTab('songs')}>
      <Music2 className="icon" aria-hidden="true" />Canciones <span className="rep-count">{songs}</span>
    </Button>
    <Button variant="source" size="source" className={`rep-tab ${tab === 'people' ? 'active' : ''}`} role="tab" aria-selected={tab === 'people'} onClick={() => onTab('people')}>
      <Library className="icon" aria-hidden="true" />Convocados <span className="rep-count">{people}</span>
    </Button>
  </div>;

  if (!compact) return tools ? <div className="rep-standalone-header">{tools}{tabs}</div> : tabs;
  const heading = <div className="rep-compact-title"><span aria-hidden="true"><Library className="icon" /></span><h2>Repertorio</h2></div>;
  return <div className="rep-compact-header">
    {tools ? <div className="rep-compact-heading">{heading}{tools}</div> : heading}
    {tabs}
  </div>;
}

function useCatalogDisclosure() {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setOpen(false);
      if (root.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [open]);

  return { open, setOpen, popoverId, root, button };
}

function CatalogInfo() {
  const { open, setOpen, popoverId, root, button } = useCatalogDisclosure();
  return <div className="rep-catalog-info" ref={root}>
    <button ref={button} type="button" className="rep-catalog-info-trigger" aria-label="Sobre el catálogo" aria-expanded={open} aria-controls={popoverId} onClick={() => setOpen(value => !value)}>
      <Info className="icon" aria-hidden="true" /><span>Sobre el catálogo</span>
    </button>
    <div id={popoverId} className="rep-catalog-info-popover" role="region" aria-label="Información del catálogo" hidden={!open}>
      <p><strong>Qué canciones aparecen</strong><br />El repertorio incluye el catálogo global y las canciones de las listas guardadas de esta iglesia.</p>
      <p><strong>Secciones</strong><br />Se muestran las categorías del repertorio y de las listas guardadas. Un tema puede aparecer en más de una.</p>
      <p><strong>Quién puede editar</strong><br />Solo el Owner puede modificar el catálogo global.</p>
    </div>
  </div>;
}

function CatalogSongActionsMenu({ name, link, video, onDelete }: {
  name: string;
  link: string | null;
  video: boolean;
  onDelete?: (origin: HTMLButtonElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const pendingDelete = useRef(false);
  return <CatalogMenu.Root modal={false}>
    <CatalogMenu.Trigger ref={trigger} className="rep-catalog-more" aria-label={`Más acciones para ${name}`} title="Más acciones">
      <Ellipsis className="icon" aria-hidden="true" />
    </CatalogMenu.Trigger>
    <CatalogMenu.Portal>
      <CatalogMenu.Content className="rep-catalog-row-menu" align="end" sideOffset={5} collisionPadding={12}
        onCloseAutoFocus={event => {
          if (!pendingDelete.current) return;
          event.preventDefault();
          pendingDelete.current = false;
          onDelete?.(trigger.current);
        }}>
        {link && <CatalogMenu.Item asChild className="rep-catalog-row-menu-item">
          <a href={link} target="_blank" rel="noopener noreferrer">
            {video ? <Play aria-hidden="true" /> : <ExternalLink aria-hidden="true" />}
            {video ? 'Ver en YouTube' : 'Abrir enlace'}
          </a>
        </CatalogMenu.Item>}
        {onDelete && <CatalogMenu.Item className="rep-catalog-row-menu-item danger" onSelect={() => { pendingDelete.current = true; }}>
          <Trash2 aria-hidden="true" />Eliminar
        </CatalogMenu.Item>}
      </CatalogMenu.Content>
    </CatalogMenu.Portal>
  </CatalogMenu.Root>;
}

/** Start playback only on request; changing the selected song unmounts its player. */
function CatalogSongVideo({ video, name }: { video: string; name: string }) {
  const [playing, setPlaying] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  useLayoutEffect(() => {
    if (playing) frameRef.current?.focus({ preventScroll: true });
  }, [playing]);
  const id = encodeURIComponent(video);
  return (
    <div className="rep-catalog-video">
      {playing ? (
        <iframe
          ref={frameRef}
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`}
          title={`Video de ${name}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button type="button" aria-label={`Reproducir video de ${name}`} onClick={() => setPlaying(true)}>
          <img src={`https://i.ytimg.com/vi/${id}/mqdefault.jpg`} alt="" loading="lazy"
            referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />
          <span className="rep-catalog-video-play"><Play className="icon" aria-hidden="true" /></span>
        </button>
      )}
    </div>
  );
}

export function SongsTab({
  songs,
  sectionIndex,
  loading,
  isAdmin,
  catalogEditor,
  canManageSong,
  onManageSong,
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
  sectionIndex?: RepertoireSectionIndex;
  loading: boolean;
  isAdmin: boolean;
  catalogEditor: (song: LibrarySong | undefined, clearFilter?: () => void) => SongEditor | undefined;
  canManageSong?: (song: LibrarySong) => boolean;
  onManageSong?: (song: LibrarySong, origin: HTMLButtonElement) => void;
  editing: Editing;
  query: string;
  onQuery: (value: string) => void;
  onAdd: () => void;
  onEditSong: (song: LibrarySong) => void;
  onCancelEdit: () => void;
  onSave: (input: Omit<LibrarySong, 'id' | 'updatedAt'>) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [deleteTarget, setDeleteTarget] = useState<LibrarySong | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const deleteOrigin = useRef<HTMLButtonElement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const songFormRef = useRef<HTMLDivElement>(null);
  const editorOrigin = useRef<HTMLButtonElement | null>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const catalogList = useRef<HTMLDivElement>(null);
  const editScope = editing?.mode === 'edit' && isAdmin ? catalogEditor(editing.song)?.scope : undefined;
  const [filter, setFilter] = useState<'all' | 'lyrics' | 'video'>('all');
  const [reversed, setReversed] = useState(false);
  const filterPanel = useCatalogDisclosure();
  const [section, setSection] = useState<RepertoireSection | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const results = useMemo(() => {
    const catalog = songs.map(song => {
      const { chordLyrics, drumTab, drumPdf } = splitSongDrumDetails(song.lyrics ?? '');
      const drums = drumPdf.trim() && drumTab.trim() ? 'Tablatura y partitura' : drumPdf.trim() ? 'Partitura' : drumTab.trim() ? 'Tablatura' : '';
      return { song, lyrics: Boolean(chordLyrics.trim()), drums, link: songLink(song), video: youtubeId(song), sections: sectionIndex?.get(songKey(song)) };
    }).filter(item => (filter === 'all' || item[filter]) && (section === 'all' || item.song.category === section || item.sections?.has(section)));
    return reversed ? catalog.reverse() : catalog;
  }, [songs, filter, reversed, section, sectionIndex]);
  const scrollResults = results.length >= CATALOG_SCROLL_THRESHOLD;
  const sectionLabel = repertoireSections.find(item => item.id === section)?.label;
  const playlist = useMemo(() => results.map(item => item.song), [results]);
  const selectedIndex = Math.max(0, results.findIndex(item => item.song.id === selectedId));
  const selected = results[selectedIndex];
  const getEditor = isAdmin ? (i: number) => catalogEditor(playlist[i], () => onQuery('')) : undefined;
  const canOpen = (song: LibrarySong) => Boolean(song.lyrics?.trim() || songLink(song) || isAdmin && catalogEditor(song));


  useLayoutEffect(() => {
    if (catalogList.current) catalogList.current.scrollTop = 0;
  }, [query, filter, section, reversed]);

  useEffect(() => {
    if (editing?.mode !== 'new') return;
    const frame = requestAnimationFrame(() => {
      songFormRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [editing]);

  function openEditor(song: LibrarySong, origin: HTMLButtonElement) {
    editorOrigin.current = origin;
    onEditSong(song);
  }

  function restoreEditorFocus() {
    const origin = editorOrigin.current;
    editorOrigin.current = null;
    if (origin?.isConnected && origin.getClientRects().length) origin.focus({ preventScroll: true });
    else searchInput.current?.focus({ preventScroll: true });
  }

  function askDelete(song: LibrarySong, origin: HTMLButtonElement | null) {
    deleteOrigin.current = origin;
    setDeleteError('');
    setDeleteTarget(song);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : 'No se pudo eliminar la canción.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <section className="rep-catalog" aria-label="Catálogo de canciones">
        <div className="rep-catalog-toolbar">
          <div className="repertorio-search">
            <Search className="icon" />
            <input ref={searchInput} type="search" value={query} onChange={e => onQuery(e.target.value)} placeholder="Buscar en canciones…" aria-label="Buscar canción" />
            {query && <Button variant="source" size="source" className="clear-btn" aria-label="Limpiar búsqueda" onClick={() => onQuery('')}><X className="icon" /></Button>}
          </div>
          <div className="rep-catalog-toolbar-disclosure" ref={filterPanel.root}>
            <button type="button" ref={filterPanel.button} className="rep-catalog-mobile-filters"
              aria-expanded={filterPanel.open} aria-controls={filterPanel.popoverId}
              aria-label={filter === 'all' ? 'Filtros' : `Filtros: ${filter === 'lyrics' ? 'Con letra' : 'Con video'}`}
              data-active={filter !== 'all' || reversed || undefined}
              onClick={() => filterPanel.setOpen(value => !value)}>
              <SlidersHorizontal className="icon" aria-hidden="true" /><span>Filtros</span>
            </button>
            <div className="rep-catalog-toolbar-actions" id={filterPanel.popoverId}
              data-expanded={filterPanel.open} role="region" aria-label="Filtros y orden">
              <div className="rep-catalog-filters" role="group" aria-label="Filtrar canciones">
                {([['all', 'Todas'], ['lyrics', 'Con letra'], ['video', 'Con video']] as const).map(([value, label]) =>
                  <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
              </div>
              <button type="button" className="rep-catalog-order" aria-label={reversed ? 'Ordenar de A a Z' : 'Ordenar de Z a A'} onClick={() => setReversed(value => !value)}>
                <ArrowDownUp className="icon" aria-hidden="true" /><span>{reversed ? 'Z–A' : 'A–Z'}</span>
              </button>
              {isAdmin && <Button variant="source" size="source" className="primary-btn rep-catalog-add" onClick={() => { filterPanel.setOpen(false); onAdd(); }}><Plus className="icon" />Agregar canción</Button>}
            </div>
          </div>
        </div>

        <div className="rep-catalog-sections" role="group" aria-label="Sección de la lista">
          <span className="rep-catalog-section-label" aria-hidden="true">Sección</span>
          <button type="button" aria-label="Todas las secciones" aria-pressed={section === 'all'} onClick={() => setSection('all')}>Todas</button>
          {repertoireSections.map(item => <button type="button" key={item.id} aria-pressed={section === item.id}
            onClick={() => setSection(item.id)}>{item.label}</button>)}
        </div>

        {editing?.mode === 'new' && (
          <div ref={songFormRef} className="song-form-scroll-target">
            <SongForm song={null} onCancel={onCancelEdit} onSave={onSave} />
          </div>
        )}

        <div className="rep-catalog-caption">
          <span role="status">{loading && !results.length ? 'Buscando canciones…' : `${results.length} ${results.length === 1 ? 'canción' : 'canciones'}`}</span>
          {!isAdmin && <CatalogInfo />}
        </div>

        {results.length === 0 ? (
          <p className="rep-catalog-empty">{loading ? 'Buscando en el catálogo y las listas guardadas…' : query || filter !== 'all' ? 'No hay canciones que coincidan con esta búsqueda y los filtros.' : sectionLabel ? `No hay canciones en ${sectionLabel} todavía. Podés asignar la categoría al editar una canción o al preparar una lista.` : 'Aún no hay canciones en el repertorio.'}</p>
        ) : (
          <div className="rep-catalog-layout">
            <div ref={catalogList} className={`rep-catalog-list-frame${scrollResults ? ' is-scroll' : ''}`}
              role={scrollResults ? 'region' : undefined} aria-label={scrollResults ? 'Resultados desplazables' : undefined}
              tabIndex={scrollResults ? 0 : undefined} data-can-edit={isAdmin || undefined} data-can-manage={(!isAdmin && results.some(item => canManageSong?.(item.song))) || undefined}>
              <div className="rep-catalog-columns" aria-hidden="true"><span>Canción</span><span>Voces</span><span>Tono</span><span /></div>
              <ul className="rep-catalog-list" aria-label="Canciones del repertorio">
                {results.map((item, index) => {
                  const { song, link } = item;
                  const editable = isAdmin && Boolean(catalogEditor(song));
                  const manageable = !editable && Boolean(canManageSong?.(song) && onManageSong);
                  const listingAction = manageable && <button type="button" className="rep-catalog-manage-source"
                    aria-label={`Gestionar ${song.name}`} title="Editar o quitar"
                    onClick={event => onManageSong?.(song, event.currentTarget)}><Pencil className="icon" aria-hidden="true" /></button>;
                  const showViewer = canOpen(song);
                  const phoneTone = repertoireTone(song.note ?? '');
                  const phoneMeta = [phoneTone.note, song.lead && `Voces: ${song.lead}`, item.drums, !showViewer && 'Sin letra'].filter(Boolean).join(' · ');
                  return <li key={song.id} className="rep-catalog-row" data-selected={song.id === selected?.song.id || undefined}>
                    <div className="rep-catalog-song">
                      <button type="button" className="rep-catalog-select" aria-pressed={song.id === selected?.song.id} onClick={() => setSelectedId(song.id)}>
                        <strong>{song.name}</strong>{song.source && <small>{song.source}</small>}
                      </button>
                      <div className="rep-catalog-phone-title">
                        <strong>{song.name}</strong>{song.source && <small>{song.source}</small>}
                        {(phoneTone.key || phoneMeta) && <div className="rep-catalog-phone-meta">
                          {phoneTone.key && <span className="rep-catalog-phone-tone" title={song.note}>{phoneTone.key}</span>}
                          {phoneMeta && <span className="rep-catalog-phone-note">{phoneMeta}</span>}
                        </div>}
                      </div>
                    </div>
                    <div className="rep-catalog-voices">{song.lead || '—'}</div>
                    <div className="rep-catalog-tone"><span title={song.note || 'Tonalidad no indicada'}>{song.note || '—'}</span></div>
                    <div className="rep-catalog-actions" data-editable={editable || manageable || undefined}>
                      {listingAction}
                      {editable && <button type="button" className="rep-catalog-edit-mobile" aria-label={`Editar canción: ${song.name}`} title="Editar" onClick={event => openEditor(song, event.currentTarget)}>
                        <Pencil className="icon" aria-hidden="true" />
                      </button>}
                      {link && <a className="rep-catalog-external" href={link} target="_blank" rel="noopener noreferrer" aria-label={`${item.video ? 'YouTube' : 'Abrir enlace'} de ${song.name}`} title={item.video ? 'Ver en YouTube' : 'Abrir enlace'}>
                        {item.video ? <Play className="icon" aria-hidden="true" /> : <ExternalLink className="icon" aria-hidden="true" />}
                      </a>}
                      {showViewer && <SongLyricsButton song={song} songs={playlist} songIndex={index} {...(getEditor ? { getEditor } : {})} />}
                      {editable && <CatalogSongActionsMenu name={song.name} link={link} video={Boolean(item.video)} onDelete={origin => askDelete(song, origin)} />}
                      {manageable && link && <CatalogSongActionsMenu name={song.name} link={link} video={Boolean(item.video)} />}
                    </div>
                    {editable && <div className="rep-catalog-admin">
                      <Button variant="source" size="source" className="icon-btn" aria-label={`Editar ${song.name}`} title="Editar" onClick={event => openEditor(song, event.currentTarget)}><Pencil className="icon" /></Button>
                      <Button variant="source" size="source" className="icon-btn danger" aria-label={`Eliminar ${song.name}`} title="Eliminar" onClick={event => askDelete(song, event.currentTarget)}><Trash2 className="icon" /></Button>
                    </div>}
                  </li>;
                })}
              </ul>
            </div>
            {selected && <aside className="rep-catalog-detail" aria-label="Ficha de la canción">
              {selected.video
                ? <CatalogSongVideo key={`${selected.song.id}:${selected.video}`} video={selected.video} name={selected.song.name} />
                : <div className="rep-catalog-cover" aria-hidden="true"><Music2 className="icon" /></div>}
              <p className="rep-catalog-kicker">Ficha de la canción</p>
              <h3>{selected.song.name}</h3>
              {selected.song.source && <p className="rep-catalog-artist">{selected.song.source}</p>}
              <dl>
                <div><dt>Voces</dt><dd>{selected.song.lead || 'No indicadas'}</dd></div>
                <div><dt>Tonalidad</dt><dd>{selected.song.note || 'No indicada'}</dd></div>
                <div><dt>Letra y acordes</dt><dd>{selected.lyrics ? 'Disponible' : 'Sin cargar'}</dd></div>
                {selected.drums && <div><dt>Batería</dt><dd>{selected.drums}</dd></div>}
                {selected.song.category && <div><dt>Categoría</dt><dd>{songCategoryLabels[selected.song.category]}</dd></div>}
                {!!selected.sections?.size && <div><dt>En listas</dt><dd>{repertoireSections.filter(item => selected.sections?.has(item.id)).map(item => item.label).join(' · ')}</dd></div>}
              </dl>
              <div className="rep-catalog-detail-actions">
                {canOpen(selected.song) && <SongLyricsButton song={selected.song} songs={playlist} songIndex={selectedIndex} {...(getEditor ? { getEditor } : {})}
                  buttonClassName="rep-catalog-detail-open" buttonText={selected.lyrics || selected.drums ? 'Ver letra y acordes' : 'Abrir canción'} />}
                {selected.link && <a className="rep-catalog-detail-link" href={selected.link} target="_blank" rel="noopener noreferrer">
                  {selected.video ? <Play className="icon" aria-hidden="true" /> : <ExternalLink className="icon" aria-hidden="true" />}{selected.video ? 'Ver en YouTube' : 'Abrir enlace'}
                </a>}
              </div>
            </aside>}
          </div>
        )}
      </section>
      {editing?.mode === 'edit' && editScope && <CatalogSongEditorDialog key={editing.song.id} song={editing.song} scope={editScope}
        onClose={onCancelEdit} onSave={onSave} onReturnFocus={restoreEditorFocus} />}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={open => {
          if (!open && !deleting) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
      >
        <AlertDialogContent className="song-delete-dialog" onCloseAutoFocus={event => {
          const origin = deleteOrigin.current;
          deleteOrigin.current = null;
          if (origin?.isConnected) {
            event.preventDefault();
            origin.focus({ preventScroll: true });
          }
        }}>
          <AlertDialogHeader className="song-delete-header">
            <div className="song-delete-icon" aria-hidden="true"><Trash2 className="icon" /></div>
            <AlertDialogTitle className="song-delete-title">¿Eliminar esta canción?</AlertDialogTitle>
            <AlertDialogDescription className="song-delete-description">
              Se eliminará del catálogo:
              <strong>“{deleteTarget?.name}”</strong>
              Si figura en listas guardadas, esas listas no se modificarán.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p className="song-delete-error" role="alert">{deleteError}</p>}
          <AlertDialogFooter className="song-delete-footer">
            <AlertDialogCancel className="song-delete-cancel" disabled={deleting}>Conservar canción</AlertDialogCancel>
            <AlertDialogAction
              className="song-delete-action"
              disabled={deleting}
              onClick={event => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deleting ? 'Eliminando…' : 'Sí, eliminar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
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
