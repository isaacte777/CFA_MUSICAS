import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('Chord selection in a song', () => {
  it('opens D5 and its transposed Eb5 power chord with a fingering', () => {
    render(<SongLyricsButton song={{ name: 'Quintas', source: '', lead: '', note: '', lyrics: 'Tono: D\nD5 B5 G5\nMi vergüenza' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Quintas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver cifra de guitarra de D5' }));
    expect(screen.getByRole('img', { name: 'Posiciones de guitarra para D5' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar diagrama' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver cifra de guitarra de D#5' }));
    expect(screen.getByRole('img', { name: 'Posiciones de guitarra para D#5' })).toBeInTheDocument();
  });
  it('transposes dotted and inline chords and opens their matching diagram', () => {
    render(<SongLyricsButton song={{ name: 'Formatos', source: '', lead: '', note: '', lyrics: 'INTRO E F#m C#m A //\nESTROFA\nE. F#m. C#m. A\nEres fiel\n[E]Cantamos [A]hoy' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Formatos' }));
    expect(screen.getAllByRole('button', { name: 'Ver cifra de guitarra de F#m' })).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    expect(screen.queryByRole('button', { name: 'Ver cifra de guitarra de F#m' })).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver cifra de guitarra de Gm' })[0] ?? screen.getByRole('button', { name: 'Ver cifra de guitarra de Dm' }));
    expect(screen.getByRole('dialog', { name: 'Diagrama de cifra de Gm' })).toBeInTheDocument();
  });
  it('dismisses the chord on lyrics scroll without resetting the reading position', async () => {
    const { container } = render(<SongLyricsButton song={{ name: 'Lectura', source: '', lead: '', note: '', lyrics: 'Tono: Db\nBbm Db\nFue por amor' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Lectura' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver cifra de guitarra de Db' }));
    expect(screen.getByRole('dialog', { name: 'Diagrama de cifra de Db' })).toBeInTheDocument();
    const area = container.ownerDocument.querySelector('.lyrics-text-wrap');
    if (!(area instanceof HTMLElement)) throw new Error('Missing reading area');
    area.scrollTop = 240;
    fireEvent.scroll(area);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Diagrama de cifra de Db' })).not.toBeInTheDocument());
    expect(area.scrollTop).toBe(240);
    expect(screen.getByRole('dialog', { name: 'Lectura' })).toBeInTheDocument();
  });
  it('opens only the selected chord, closes it, and resets selection when the tone changes', async () => {
    render(<SongLyricsButton song={{ name: 'Prueba de guitarra', source: '', lead: '', note: '', lyrics: 'Tono: Db\nIntro: Bbm Gb\nBbm   Db\nFue por amor\nAb\nQue te entregaste' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Prueba de guitarra' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver cifra de guitarra de Bbm' })[0] ?? screen.getByRole('button', { name: 'Ver cifra de guitarra de Gb' }));
    expect(screen.getByRole('dialog', { name: 'Diagrama de cifra de Bbm' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar diagrama' }));
    expect(screen.queryByRole('dialog', { name: 'Diagrama de cifra de Bbm' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver cifra de guitarra de Db' }));
    expect(screen.getByRole('dialog', { name: 'Diagrama de cifra de Db' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Diagrama de cifra de Db' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Ver cifra de guitarra de D' }));
    expect(screen.getByRole('dialog', { name: 'Diagrama de cifra de D' })).toBeInTheDocument();
  });
});
