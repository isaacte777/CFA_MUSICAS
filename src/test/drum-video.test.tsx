import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeDrumVideoUrl } from '@/lib/drum-video';
import { combineSongLyricsAndDrumTab, splitSongDrumDetails } from '@/lib/drum-tablature';
import { SongForm } from '@/components/SongForm';
import { SongLyricsButton } from '@/components/SongLyrics';

const main = 'https://www.youtube.com/watch?v=TESTMAIN001';
const cover = 'https://youtu.be/TESTCOVER01';
const canonical = 'https://www.youtube.com/watch?v=TESTCOVER01';
const draft = { name: 'Ensayo de batería', source: '', lead: '', note: 'C', link: main, lyrics: 'Tono: C\nC G\nTexto de prueba' };
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Optional user-entered drum cover', () => {
  it('validates user supplied URLs and rejects non YouTube or invalid schemes', () => {
    expect(normalizeDrumVideoUrl(cover)).toBe(canonical);
    expect(normalizeDrumVideoUrl('https://www.youtube.com/watch?v=TESTCOVER01&feature=share')).toBe(canonical);
    expect(normalizeDrumVideoUrl('https://www.youtube.com.evil.test/watch?v=TESTCOVER01')).toBe('');
    expect(normalizeDrumVideoUrl('javascript:alert(1)')).toBe('');
    expect(normalizeDrumVideoUrl('https://youtu.be/not-real')).toBe('');
    expect(normalizeDrumVideoUrl('https://evil.test/TESTCOVER01')).toBe('');
  });
  it('roundtrips independently of lyrics, tab, pdf, tempo and songsterr; removes explicitly', () => {
    const packed = combineSongLyricsAndDrumTab(draft.lyrics, 'HH |x-x-|', 'https://example.test/a.pdf', 'https://example.test/a.json', 100, canonical);
    const parts = splitSongDrumDetails(packed);
    expect(parts).toMatchObject({chordLyrics: draft.lyrics, drumTab: 'HH |x-x-|', drumBpm:100, drumPdf:'https://example.test/a.pdf', songsterrTabUrl:'https://example.test/a.json', drumVideoUrl:canonical});
    const edited = combineSongLyricsAndDrumTab('Texto editado', parts.drumTab, parts.drumPdf, parts.songsterrTabUrl, parts.drumBpm, parts.drumVideoUrl);
    expect(splitSongDrumDetails(edited).drumVideoUrl).toBe(canonical);
    expect(splitSongDrumDetails(combineSongLyricsAndDrumTab(edited, '', '', '', null, '')).drumVideoUrl).toBeUndefined();
  });
  it('saves the second link and retains the first link in the form', async () => {
    const save = vi.fn();
    render(<SongForm song={draft} onSave={save} onCancel={()=>{}} />);
    const details = document.querySelector<HTMLDetailsElement>('.drum-cover-field')!;
    expect(details.open).toBe(false);
    details.open = true;
    fireEvent.change(screen.getByLabelText('Enlace de YouTube para batería'),{target:{value:cover}});
    fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({link:main, lyrics:expect.stringContaining(canonical)}));
  });
  it('rejects invalid data without saving', () => {
    const save=vi.fn();
    render(<SongForm song={draft} onSave={save} onCancel={()=>{}} />);
    document.querySelector<HTMLDetailsElement>('.drum-cover-field')!.open=true;
    fireEvent.change(screen.getByLabelText('Enlace de YouTube para batería'),{target:{value:'https://example.test/'}});
    fireEvent.click(screen.getByRole('button',{name:'Guardar cambios'}));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('enlace válido');
  });
  it('automatically switches to the cover for drums and returns to the original for other instruments', () => {
    render(<SongLyricsButton song={{...draft, lyrics:combineSongLyricsAndDrumTab(draft.lyrics,'','','',null,canonical)}} />);
    fireEvent.click(screen.getByRole('button',{name:'Ver letra de Ensayo de batería'}));
    expect(document.querySelector('iframe')!.src).toContain('TESTMAIN001');
    fireEvent.click(screen.getByRole('button',{name:'Herramientas'}));
    fireEvent.click(screen.getByLabelText('Batería'));
    fireEvent.click(screen.getByRole('button',{name:'Cerrar herramientas'}));
    expect(document.querySelector('iframe')!.src).toContain('TESTCOVER01');
    const player = document.querySelector('iframe');
    fireEvent.click(screen.getByRole('button',{name:'Ampliar video en el visor'}));
    expect(document.querySelector('.lyrics-video-focus')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBe(player);
    fireEvent.click(screen.getByRole('button',{name:'Pantalla completa'}));
    expect(document.querySelector('.lyrics-video-screen')).toBeInTheDocument();
    expect(document.querySelector('iframe')).toBe(player);
    fireEvent.click(screen.getByRole('button',{name:'Salir de pantalla completa'}));
    expect(document.querySelector('.lyrics-video-focus')).toBeInTheDocument();
    expect(document.querySelector('.lyrics-video-screen')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Volver a letra y tablatura'}));
    expect(document.querySelector('.lyrics-video-focus')).not.toBeInTheDocument();
    expect(document.querySelector('iframe')).toBe(player);
    fireEvent.click(within(screen.getByRole('group',{name:'Elegir video para batería'})).getByRole('button',{name:'Original'}));
    expect(document.querySelector('iframe')!.src).toContain('TESTMAIN001');
    fireEvent.click(within(screen.getByRole('group',{name:'Elegir video para batería'})).getByRole('button',{name:'Cover'}));
    expect(document.querySelector('iframe')!.src).toContain('TESTCOVER01');
    fireEvent.click(screen.getByRole('button',{name:'Herramientas'}));
    fireEvent.click(screen.getByLabelText('Piano'));
    fireEvent.click(screen.getByRole('button',{name:'Cerrar herramientas'}));
    expect(document.querySelector('iframe')!.src).toContain('TESTMAIN001');
  });
  it('falls back to the main video when a drum cover is not configured', () => {
    render(<SongLyricsButton song={draft} />);
    fireEvent.click(screen.getByRole('button',{name:'Ver letra de Ensayo de batería'}));
    fireEvent.click(screen.getByRole('button',{name:'Herramientas'}));
    fireEvent.click(screen.getByLabelText('Batería'));
    fireEvent.click(screen.getByRole('button',{name:'Cerrar herramientas'}));
    expect(document.querySelector('iframe')!.src).toContain('TESTMAIN001');
    expect(screen.queryByRole('group',{name:'Elegir video para batería'})).not.toBeInTheDocument();
  });
});
