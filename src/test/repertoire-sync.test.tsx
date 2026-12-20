import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, createMemoryHistory, RouterContextProvider } from '@tanstack/react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeSavedServiceSongs, mergeServiceSongs, recordService, recordSavedServices, rememberPublishedSongs, toSong, type LibrarySong } from '@/lib/library-data';
import type { Service, Song } from '@/lib/cfa-data';
import { RepertorioContent, Route } from '@/routes/repertorio';
import { routeTree } from '@/routeTree.gen';

const testState = vi.hoisted(() => ({
  auth: {
    isAdmin: true,
    isChurchAdmin: false,
    isSuperAdmin: false,
    multiTenantReady: false,
    activeChurchId: null as string | null,
    churches: [] as never[],
    loading: false,
    email: 'test@example.com',
    error: '',
    refresh: vi.fn(),
  },
  localServices: [] as unknown[],
  churchServices: [] as unknown[],
}));

vi.mock('@/components/AdminAuthProvider', () => ({
  useAdminAuth: () => testState.auth,
}));
vi.mock('@/lib/services.functions', () => ({
  listServices: vi.fn(async () => testState.localServices),
  listAuthenticatedServices: vi.fn(async () => testState.localServices),
  listChurchServices: vi.fn(async () => testState.churchServices),
  saveService: vi.fn(),
  deleteService: vi.fn(),
}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/tenant.functions', () => ({
  listGlobalSongs: vi.fn(async () => { throw new Error('No global catalog in this local-library test.'); }),
  listPublicCfaPraiseTeam: vi.fn(async () => []),
  listChurchRoster: vi.fn(async () => ({ people: [], roles: [] })),
  saveGlobalSong: vi.fn(),
  deleteGlobalSong: vi.fn(),
  saveChurchRosterEntry: vi.fn(),
  deleteChurchRosterEntry: vi.fn(),
  importGlobalSongs: vi.fn(),
  importChurchRoster: vi.fn(),
}));

const lyrics = 'Tono: Db\nBbm       Db\nFue por amor';
const videoUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const complete: Song = { name: 'Prueba de repertorio', source: 'Cfa Music', lead: 'Heidy', note: 'Db (Re bemol)', link: videoUrl, lyrics };
const service = (song: Song): Service => ({ roles: [], voces: [], sections: [{ title: 'ADORACIONES', songs: [song] }] });
const entry: LibrarySong = { ...complete, id: 'existing', link: complete.link ?? '', lyrics, updatedAt: 100 };
const activeChurchId = '4a537243-9e03-45e8-9835-7dbdbe956fe1';
const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

describe('Repertoire coordination with saved lists', () => {
  beforeEach(() => {
    localStorage.clear();
    testState.auth.isAdmin = true;
    testState.auth.isChurchAdmin = false;
    testState.auth.isSuperAdmin = false;
    testState.auth.multiTenantReady = false;
    testState.auth.activeChurchId = null;
    testState.localServices = [];
    testState.churchServices = [];
  });

  it('imports video, key and exact chord spacing from a saved list', () => {
    const merged = mergeServiceSongs([], [complete], 200);
    expect(merged[0]).toMatchObject({ name: 'Prueba de repertorio', link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', note: 'Db (Re bemol)', lyrics });
    if (!merged[0]) throw new Error('Song missing');
    expect(toSong(merged[0])).toEqual(complete);
  });

  it('does not erase lyrics, video or key when another list has empty metadata', () => {
    const merged = mergeServiceSongs([entry], [{ ...complete, lyrics: '', link: '', note: '' }], 200);
    expect(merged[0]?.lyrics).toBe(lyrics);
    expect(merged[0]?.link).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(merged[0]?.note).toBe('Db (Re bemol)');
  });

  it('updates the same song and artist without duplicate entries', () => {
    const merged = mergeServiceSongs([entry], [{ ...complete, name: '  PRUEBA DE REPERTORIO  ', source: 'cfa music', lyrics: 'Tono: Eb\nCm Eb\nNueva letra' }], 200);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.id).toBe('existing');
    expect(merged[0]?.lyrics).toBe('Tono: Eb\nCm Eb\nNueva letra');
  });

  it('keeps the latest lyrics when an older saved list is loaded later', () => {
    const merged = mergeServiceSongs([entry], [{ ...complete, lyrics: 'Letra antigua' }], 50);
    expect(merged[0]?.lyrics).toBe(lyrics);
    expect(merged).toBe(mergeServiceSongs(merged, [complete], 100));
  });

  it('recovers existing saved-list metadata and persists it in the local repertoire', () => {
    const saved = { ...complete, name: 'Canción recuperada' };
    recordSavedServices([{ content: service(saved), updatedAt: '2026-12-01T20:00:00Z' }]);
    const stored = JSON.parse(localStorage.getItem('cfa-musicas-library-v1') ?? '{}') as { songs: LibrarySong[] };
    expect(stored.songs.find(song => song.name === 'Canción recuperada')).toMatchObject({ lyrics, note: 'Db (Re bemol)', link: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
  });

  it('merges songs from saved services into the active church repertoire without changing the catalog', () => {
    const saved = { ...complete, name: 'Sábado en iglesia activa' };
    const merged = mergeSavedServiceSongs([], [{ content: service(saved), updatedAt: '2026-12-19T20:00:00Z' }]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      name: 'Sábado en iglesia activa',
      link: complete.link,
      note: complete.note,
      lyrics: complete.lyrics,
    });
  });

  it('retains published songs removed from a later list only for the saving admin and church', async () => {
    testState.auth.isChurchAdmin = true;
    testState.auth.multiTenantReady = true;
    testState.auth.activeChurchId = activeChurchId;
    const email = testState.auth.email;
    rememberPublishedSongs(activeChurchId, email, { ...service(complete), publishSchedule: true });
    rememberPublishedSongs(activeChurchId, email, { ...service({ ...complete, name: 'Siguiente' }), publishSchedule: true });
    rememberPublishedSongs(activeChurchId, email, { ...service({ ...complete, name: 'Privada' }), publishSchedule: false });
    rememberPublishedSongs(activeChurchId, 'other@example.com', service({ ...complete, name: 'Otra cuenta' }));
    rememberPublishedSongs('other', email, service({ ...complete, name: 'Otra iglesia' }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['global-songs'], []);
    render(<QueryClientProvider client={client}><RepertorioContent /></QueryClientProvider>);
    expect(await screen.findByRole('heading', { name: complete.name })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Siguiente' })).toBeInTheDocument();
    expect(document.querySelectorAll('.song-card')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: `Editar ${complete.name}` })).not.toBeInTheDocument();
    client.clear();
  });

  it('shows saved weekend songs and their details only in the active church repertoire', async () => {
    const saturdayName = 'Sábado en iglesia activa';
    const sundayName = 'Domingo en iglesia activa';
    const saturdaySong = { ...complete, name: saturdayName };
    const sundaySong = { ...complete, name: sundayName };
    const year = new Date().getFullYear();
    const saturday = new Date(year, 11, 19);
    saturday.setDate(saturday.getDate() + ((6 - saturday.getDay() + 7) % 7));
    const sunday = new Date(saturday);
    sunday.setDate(sunday.getDate() + 1);
    const saturdayDate = localDateKey(saturday);
    const sundayDate = localDateKey(sunday);
    testState.auth.isChurchAdmin = true;
    testState.auth.multiTenantReady = true;
    testState.auth.activeChurchId = activeChurchId;
    testState.churchServices = [{
      date: saturdayDate,
      content: service(saturdaySong),
      updatedAt: `${saturdayDate}T20:00:00Z`,
    }, {
      date: sundayDate,
      content: service(sundaySong),
      updatedAt: `${sundayDate}T20:00:00Z`,
    }];

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['global-songs'], []);
    client.setQueryData(['services', activeChurchId, year], testState.churchServices);
    render(<QueryClientProvider client={client}><RepertorioContent /></QueryClientProvider>);

    const search = await screen.findByLabelText('Buscar canción');
    fireEvent.change(search, { target: { value: saturdayName } });
    expect(await screen.findByRole('heading', { name: saturdayName })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: videoUrl })).toHaveAttribute('href', videoUrl);
    expect(screen.getByText(/Fue por amor/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Editar ${saturdayName}` })).not.toBeInTheDocument();

    fireEvent.change(search, { target: { value: sundayName } });
    expect(await screen.findByRole('heading', { name: sundayName })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Editar ${sundayName}` })).not.toBeInTheDocument();
    expect(client.getQueryData(['global-songs'])).toEqual([]);
  });

  it('shows a list-added song in the repertoire editor with video, key and chords', async () => {
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    recordService(service({ ...complete, name: 'Canción desde lista' }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['services', new Date().getFullYear()], []);
    const router = createRouter({ routeTree, context: { queryClient: client }, history: createMemoryHistory({ initialEntries: ['/repertorio'] }) });
    const Component = Route.options.component;
    if (!Component) throw new Error('Repertoire component missing');
    try {
      render(<QueryClientProvider client={client}><RouterContextProvider router={router}><Component /></RouterContextProvider></QueryClientProvider>);
      fireEvent.change(await screen.findByLabelText('Buscar canción'), { target: { value: 'Canción desde lista' } });
      expect(await screen.findByRole('heading', { name: 'Canción desde lista' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Editar Canción desde lista' }));
      expect(screen.getByLabelText('Tonalidad / Nota')).toHaveValue('Db (Re bemol)');
      expect(screen.getByLabelText('Link (YouTube, Spotify…)')).toHaveValue('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
      expect(screen.getByLabelText('Letra y acordes')).toHaveValue(lyrics);
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' }));
    } finally {
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('uses a centered confirmation dialog before deleting a song', async () => {
    const songName = 'Canción para eliminar';
    recordService(service({ ...complete, name: songName }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['services', new Date().getFullYear()], []);
    const nativeConfirm = vi.spyOn(window, 'confirm');

    render(<QueryClientProvider client={client}><RepertorioContent /></QueryClientProvider>);
    fireEvent.change(await screen.findByLabelText('Buscar canción'), { target: { value: songName } });
    expect(await screen.findByRole('heading', { name: songName })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Eliminar ${songName}` }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveClass('song-delete-dialog');
    expect(dialog).toHaveTextContent(songName);

    fireEvent.click(screen.getByRole('button', { name: 'Conservar canción' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: songName })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `Eliminar ${songName}` }));
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, eliminar' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: songName })).not.toBeInTheDocument());
    expect(nativeConfirm).not.toHaveBeenCalled();
    nativeConfirm.mockRestore();
    client.clear();
  });
});
