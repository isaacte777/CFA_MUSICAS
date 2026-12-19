import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SongForm } from '@/components/SongForm';
import { ScheduleEditor } from '@/components/ScheduleEditor';
import type { Service } from '@/lib/cfa-data';
import { indexRepertoireSections } from '@/lib/repertorio-sections';
import { readCatalogLyrics, writeCatalogLyrics } from '@/lib/song-category';
import { mergeSavedServiceSongs, parseLibraryBackup, serializeLibraryBackup, songKey } from '@/lib/library-data';
import { saveServiceSchema, serviceSchema } from '@/lib/service-validation';

const mock = vi.hoisted(() => ({
  song: { id: 'base', name: 'Alabemos', source: 'CFA', lead: '', note: 'C', link: '', lyrics: '', category: 'praise' as const, updatedAt: 0 },
}));
vi.mock('@/lib/church-library', () => ({
  useChurchLibrary: () => ({ people: [], roles: [], songs: [mock.song], songsLoading: false, songsError: null }),
}));
vi.mock('@/components/AdminAuthProvider', () => ({
  useAdminAuth: () => ({ isAdmin: true, isSuperAdmin: false, multiTenantReady: true }),
}));
afterEach(cleanup);

describe('Categorías de las canciones', () => {
  it('round-trips metadata without rewriting lyrics or tablature, including lyrics-free songs', () => {
    const text = 'C          F\r\nTexto\r\n\r\n[[BATERIA]]\nx-o-\n[[/BATERIA]]\n';
    expect(readCatalogLyrics(writeCatalogLyrics(text, 'praise'))).toEqual({ lyrics: text, category: 'praise' });
    expect(readCatalogLyrics(writeCatalogLyrics('', 'interlude'))).toEqual({ lyrics: '', category: 'interlude' });
    expect(writeCatalogLyrics(writeCatalogLyrics(text, 'worship'))).toBe(text);
    expect(readCatalogLyrics('[[CFA_CATEGORY_V1:nope]]')).toEqual({ lyrics: '[[CFA_CATEGORY_V1:nope]]' });
    expect(() => writeCatalogLyrics('a'.repeat(20000), 'praise')).toThrow('demasiado largas');
  });

  it('preserves the category in a backup and does not overwrite it with list-specific usage', () => {
    const backup = serializeLibraryBackup({ songs: [mock.song], people: [], roles: [] });
    expect(parseLibraryBackup(backup).songs[0]?.category).toBe('praise');
    const content: Service = {
      roles: [], voces: [], sections: [{ title: 'Alabanzas', songs: [{ ...mock.song, category: 'interlude' }] }],
    };
    const checked = saveServiceSchema.parse({ date: '2026-12-19', content, originalDate: null, expectedUpdatedAt: null });
    const loaded = serviceSchema.parse(JSON.parse(JSON.stringify(checked.content)));
    const row = { content: loaded, updatedAt: '2026-12-19T01:00:00Z' };
    expect(indexRepertoireSections([row]).get(songKey(mock.song))).toEqual(new Set(['interlude']));
    expect(mergeSavedServiceSongs([mock.song], [row])[0]?.category).toBe('praise');
  });

  it('submits an explicit category when creating a song and allows clearing it later', async () => {
    const save = vi.fn();
    render(<SongForm song={null} onCancel={() => {}} onSave={save} />);
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Nueva canción' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Categoría' }), { target: { value: 'worship' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar al repertorio' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Nueva canción', category: 'worship' })));
    cleanup();
    render(<SongForm song={mock.song} onCancel={() => {}} onSave={save} />);
    const category = screen.getByRole('combobox', { name: 'Categoría' });
    expect(category).toHaveValue('praise');
    fireEvent.change(category, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ name: mock.song.name, category: undefined })));
  });

  it('sets a category in the picker, keeps editing it in the list, and supports a new song', () => {
    let last: Service = { roles: [], voces: [], sections: [{ title: 'Alabanzas', songs: [] }] };
    function Fixture() {
      const [value, setValue] = useState(last);
      return <ScheduleEditor value={value} onChange={next => { last = next; setValue(next); }} />;
    }
    render(<Fixture />);
    fireEvent.click(screen.getByRole('tab', {name:'Alabanzas'}));
    fireEvent.click(screen.getByRole('button', {name:'Buscar en repertorio'}));
    const dialog = screen.getByRole('dialog', {name:'Repertorio de canciones'});
    fireEvent.change(within(dialog).getByRole('combobox', {name:'Categoría en esta lista'}), {target:{value:'interlude'}});
    fireEvent.click(within(dialog).getByRole('button', {name:'Agregar Alabemos a la lista'}));
    expect(last.sections[0]?.songs[0]?.category).toBe('interlude');
    fireEvent.change(screen.getByRole('combobox', {name:'Categoría en esta lista'}), {target:{value:'worship'}});
    expect(last.sections[0]?.songs[0]?.category).toBe('worship');
    fireEvent.click(screen.getByRole('button', {name:/^Agregar canción$/}));
    fireEvent.change(screen.getAllByRole('combobox', {name:'Categoría en esta lista'})[1]!, {target:{value:'praise'}});
    expect(last.sections[0]?.songs[1]?.category).toBe('praise');
    expect(mock.song.category).toBe('praise');
  });
});
