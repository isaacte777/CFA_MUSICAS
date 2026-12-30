import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { RepertorioNav, SongsTab } from '@/routes/repertorio';
import { matchesSongSearch, songKey, type LibrarySong } from '@/lib/library-data';
import type { RepertoireSectionIndex } from '@/lib/repertorio-sections';
import type { SongEditor } from '@/components/SongForm';

const songs: LibrarySong[] = [
  { id: 'a', name: 'Admirable', source: 'CFA', lead: 'Luz', note: 'E', link: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', lyrics: '[Verso]\nE\nLetra de muestra', updatedAt: 0 },
  { id: 'b', name: 'A conversar', source: '', lead: '', note: '', link: '', lyrics: '', updatedAt: 0 },
  { id: 'c', name: 'Ángeles cantando están', source: 'Villancico', lead: 'Otra voz', note: 'A', link: '', lyrics: '[Coro]\nA\nCanción de ejemplo', updatedAt: 0 },
  { id: 'd', name: 'Referencia', source: 'Archivo', lead: '', note: '', lyrics: '', link: 'https://example.org/ensayo', updatedAt: 0 },
].sort((a,b) => a.name.localeCompare(b.name, 'es'));

function setup(isAdmin = false, sectionIndex?: RepertoireSectionIndex, fixtureSongs = songs) {
  const add = vi.fn(), edit = vi.fn(), remove = vi.fn();
  const editor: SongEditor = { scope: 'global', save: async () => {} };
  function Fixture() {
    const [query,setQuery] = useState('');
    return <SongsTab songs={fixtureSongs.filter(song => matchesSongSearch(song,query))} loading={false}
      {...(sectionIndex ? { sectionIndex } : {})} isAdmin={isAdmin} catalogEditor={song=>song?.id==='a'?editor:undefined}
      editing={null} query={query} onQuery={setQuery} onAdd={add} onEditSong={edit} onCancelEdit={()=>{}}
      onSave={()=>{}} onDelete={remove} />;
  }
  render(<Fixture />);
  return {add,edit,remove};
}
afterEach(cleanup);
describe('Repertorio compacto', () => {
  it('shows both counters once in the compact inline heading', () => {
    const onTab=vi.fn();
    render(<RepertorioNav compact tab="songs" songs={48} people={8} onTab={onTab} />);
    expect(screen.getByRole('heading',{name:'Repertorio'})).toBeInTheDocument();
    expect(screen.getAllByText('48')).toHaveLength(1);
    expect(screen.getAllByText('8')).toHaveLength(1);
    expect(screen.getByRole('tab',{name:'Canciones 48'})).toHaveAttribute('aria-selected','true');
    fireEvent.click(screen.getByRole('tab',{name:'Convocados 8'}));
    expect(onTab).toHaveBeenCalledWith('people');
  });

  it('keeps owner tools after the tabs in a compact owner header', () => {
    const onTab=vi.fn();
    render(<RepertorioNav compact compactTools tab="songs" songs={50} people={29} onTab={onTab}
      tools={<div className="rep-review-tools"><button aria-label="Pendientes"/><button aria-label="Respaldo"/></div>} />);
    const nav=screen.getByRole('heading',{name:'Repertorio'}).closest('.rep-compact-owner-header');
    expect(nav).toBeInTheDocument();
    expect(nav?.children[1]).toBe(screen.getByRole('tablist',{name:'Secciones del repertorio'}));
    expect(nav?.children[2]).toContainElement(screen.getByRole('button',{name:'Pendientes'}));
    expect(nav?.children[2]).toContainElement(screen.getByRole('button',{name:'Respaldo'}));
  });

  it('shows the selected song on the side and retains the search after using the real viewer', () => {
    setup();
    fireEvent.click(screen.getByRole('button', {name:/^Admirable CFA$/}));
    const pane=screen.getByRole('complementary',{name:'Ficha de la canción'});
    expect(within(pane).getByRole('heading',{name:'Admirable'})).toBeInTheDocument();
    const action=within(pane).getByRole('button',{name:'Ver letra y acordes: Admirable'});
    expect(action).toHaveClass('song-lyrics-labeled');
    expect(action).not.toHaveClass('song-go');
    expect(within(pane).getByRole('link',{name:'Ver en YouTube'})).toHaveAttribute('href',songs.find(song=>song.id==='a')!.link);
    const search=screen.getByRole('searchbox',{name:'Buscar canción'});
    fireEvent.change(search,{target:{value:'angeles'}});
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button',{name:'Ver letra de Ángeles cantando están'}));
    expect(screen.getByRole('dialog',{name:'Ángeles cantando están'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Cerrar letra'}));
    expect(search).toHaveValue('angeles');
  });
  it('shows and plays only the selected song video, and resets on selection changes', () => {
    setup(false, undefined, [...songs, {
      ...songs.find(song => song.id === 'a')!, id: 'e', name: 'Aleluya', link: 'https://youtu.be/ccwJ3dAv9co',
    }]);
    const pane = within(screen.getByRole('complementary', { name: 'Ficha de la canción' }));
    fireEvent.click(screen.getByRole('button', { name: 'Admirable CFA' }));
    expect(pane.getByRole('button', { name: 'Reproducir video de Admirable' }).querySelector('img'))
      .toHaveAttribute('src', 'https://i.ytimg.com/vi/aqz-KE-bpKQ/mqdefault.jpg');
    expect(pane.queryByTitle('Video de Admirable')).toBeNull();
    fireEvent.click(pane.getByRole('button', { name: 'Reproducir video de Admirable' }));
    expect(pane.getByTitle('Video de Admirable')).toHaveAttribute('src', expect.stringContaining('/embed/aqz-KE-bpKQ?'));

    fireEvent.click(screen.getByRole('button', { name: 'Aleluya CFA' }));
    expect(pane.queryByTitle('Video de Admirable')).toBeNull();
    expect(pane.getByRole('button', { name: 'Reproducir video de Aleluya' }).querySelector('img'))
      .toHaveAttribute('src', 'https://i.ytimg.com/vi/ccwJ3dAv9co/mqdefault.jpg');
    fireEvent.click(pane.getByRole('button', { name: 'Reproducir video de Aleluya' }));
    expect(pane.getByTitle('Video de Aleluya')).toHaveAttribute('src', expect.stringContaining('/embed/ccwJ3dAv9co?'));

    fireEvent.click(screen.getByRole('button', { name: 'Referencia Archivo' }));
    expect(pane.queryByTitle('Video de Aleluya')).toBeNull();
    expect(pane.queryByRole('button', { name: /Reproducir video/ })).toBeNull();
    expect(pane.getByRole('link', { name: 'Abrir enlace' })).toHaveAttribute('href', 'https://example.org/ensayo');
    fireEvent.click(screen.getByRole('button', { name: 'A conversar' }));
    expect(pane.queryByRole('link', { name: 'Ver en YouTube' })).toBeNull();
  });

  it('combines saved-list sections with video and search, and keeps unclassified songs under all', () => {
    const admirable = songs.find(song=>song.id==='a')!;
    const angels = songs.find(song=>song.id==='c')!;
    setup(false, new Map([
      [songKey(admirable), new Set<'praise' | 'worship' | 'interlude'>(['praise', 'worship'])],
      [songKey(angels), new Set<'praise' | 'worship' | 'interlude'>(['interlude'])],
    ]));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', {name:'Alabanza'}));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('listitem')).toHaveTextContent('Admirable');
    fireEvent.click(screen.getByRole('button', {name:'Adoración'}));
    expect(screen.getByRole('listitem')).toHaveTextContent('Admirable');
    fireEvent.click(screen.getByRole('button', {name:'Intermedio'}));
    expect(screen.getByRole('listitem')).toHaveTextContent('Ángeles cantando están');
    fireEvent.click(screen.getByRole('button', {name:'Con video'}));
    expect(screen.queryByRole('listitem')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name:'Todas las secciones'}));
    expect(screen.getByRole('listitem')).toHaveTextContent('Admirable');
    fireEvent.click(screen.getByRole('button', {name:'Todas',exact:true}));
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it('finds an explicitly categorized catalog song even if it never appeared in a list', () => {
    setup(false, new Map(), songs.map(song => song.id === 'a' ? { ...song, category: 'worship' } : song));
    fireEvent.click(screen.getByRole('button', {name:'Adoración'}));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('listitem')).toHaveTextContent('Admirable');
  });

  it('keeps multiselect actions tied to the visible playlist and only filters actual YouTube links', () => {
    setup();
    fireEvent.click(screen.getByRole('button',{name:'Con video'}));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button',{name:'Ver letra de Admirable'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Con letra'}));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button',{name:'Ordenar de Z a A'}));
    const rows=screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Ángeles cantando están');
    fireEvent.click(within(rows[0]!).getByRole('button',{name:'Ver letra de Ángeles cantando están'}));
    fireEvent.click(screen.getByRole('button',{name:'Siguiente canción'}));
    expect(screen.getByRole('dialog',{name:'Admirable'})).toBeInTheDocument();
  });
  it('preserves applied filters after dismissing the mobile filter panel', () => {
    setup();
    const button = screen.getByRole('button', {name:'Filtros'});
    const panel = screen.getByRole('region', {name:'Filtros y orden'});
    expect(panel).toHaveAttribute('data-expanded', 'false');
    fireEvent.click(button);
    expect(panel).toHaveAttribute('data-expanded', 'true');
    fireEvent.click(within(panel).getByRole('button', {name:'Con letra'}));
    expect(button).toHaveAccessibleName('Filtros: Con letra');
    expect(button).toHaveAttribute('data-active', 'true');
    within(panel).getByRole('button', {name:'Con letra'}).focus();
    fireEvent.keyDown(panel, {key:'Escape'});
    expect(button).toHaveFocus();
    expect(panel).toHaveAttribute('data-expanded', 'false');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByRole('searchbox'));
    expect(panel).toHaveAttribute('data-expanded', 'false');
  });

  it('opens the catalogue explanation on demand and closes on Escape or an outside click', () => {
    setup();
    const button = screen.getByRole('button', { name: 'Sobre el catálogo' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Información del catálogo' })).toBeNull();
    const list = screen.getByRole('list', { name: 'Canciones del repertorio' });
    fireEvent.click(button);
    expect(screen.getByRole('region', { name: 'Información del catálogo' })).toHaveTextContent('Solo el Owner');
    expect(screen.getByRole('list', { name: 'Canciones del repertorio' })).toBe(list);
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    fireEvent.pointerDown(screen.getByRole('searchbox', { name: 'Buscar canción' }));
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('scrolls at ten matching songs and removes the internal scroll when a search leaves fewer', () => {
    setup(false, undefined, Array.from({length:10}, (_, i)=>({
      ...songs[0]!, id:String(i), name:i < 9 ? `Tema ${i + 1}` : 'Otro canto',
    })));
    const frame = screen.getByRole('region',{name:'Resultados desplazables'});
    expect(frame).toHaveAttribute('tabindex','0');
    expect(within(frame).getAllByRole('listitem')).toHaveLength(10);
    frame.scrollTop = 100;
    fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Tema'}});
    expect(screen.queryByRole('region',{name:'Resultados desplazables'})).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
    expect(frame.scrollTop).toBe(0);
  });

  it('offers a direct mobile edit button and keeps YouTube and protected deletion in the other actions', async () => {
    const {edit, remove} = setup(true);
    expect(screen.queryByRole('button',{name:'Más acciones para A conversar'})).toBeNull();
    const trigger = screen.getByRole('button',{name:'Más acciones para Admirable'});
    fireEvent.click(screen.getByRole('button',{name:'Editar canción: Admirable'}));
    expect(edit).toHaveBeenCalledWith(expect.objectContaining({id:'a'}));
    fireEvent.keyDown(trigger, {key:'Enter'});
    expect(await screen.findByRole('menuitem',{name:'Ver en YouTube'})).toHaveAttribute('href',songs.find(song=>song.id==='a')!.link);
    fireEvent.click(await screen.findByRole('menuitem',{name:'Eliminar'}));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Admirable');
    fireEvent.click(screen.getByRole('button',{name:'Conservar canción'}));
    expect(remove).not.toHaveBeenCalled();
  });

  it('opens the row pencil in a modal without replacing the catalog and preserves a draft on save failure', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('Error de prueba')).mockResolvedValueOnce(undefined);
    const original = songs.find(song => song.id === 'a')!;
    function EditFixture() {
      const [song, setSong] = useState<LibrarySong | null>(null);
      return <SongsTab songs={[original]} loading={false} isAdmin catalogEditor={() => ({scope:'Catálogo global', save})}
        editing={song ? {mode:'edit', song} : null} query="" onQuery={()=>{}} onAdd={()=>{}}
        onEditSong={setSong} onCancelEdit={()=>setSong(null)} onDelete={()=>{}}
        onSave={async input=>{await save(input);setSong(null);}} />;
    }
    render(<EditFixture />);
    const list = screen.getByRole('list',{name:'Canciones del repertorio'});
    fireEvent.click(screen.getByRole('button',{name:'Editar canción: Admirable'}));
    const dialog = screen.getByRole('dialog',{name:'Editar Admirable'});
    expect(list).not.toContainElement(dialog);
    expect(document.querySelector('.song-form-scroll-target')).toBeNull();
    const tone = within(dialog).getByLabelText('Tonalidad / Nota');
    fireEvent.change(tone,{target:{value:'F#'}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Guardar cambios'}));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Error de prueba');
    expect(tone).toHaveValue('F#');
    fireEvent.click(within(dialog).getByRole('button',{name:'Guardar cambios'}));
    await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Editar Admirable'})).toBeNull());
    expect(save).toHaveBeenLastCalledWith(expect.objectContaining({note:'F#'}));
    expect(screen.getByRole('list',{name:'Canciones del repertorio'})).toBe(list);
  });

  it('preserves admin controls only for records the catalog editor allows', () => {
    const {add,edit,remove}=setup(true);
    fireEvent.click(screen.getByRole('button',{name:'Agregar canción'}));
    expect(add).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button',{name:'Editar A conversar'})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Editar Admirable'}));
    expect(edit).toHaveBeenCalledWith(expect.objectContaining({id:'a'}));
    fireEvent.click(screen.getByRole('button',{name:'Eliminar Admirable'}));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Conservar canción'}));
    expect(remove).not.toHaveBeenCalled();
  });
});
