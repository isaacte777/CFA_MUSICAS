import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe('Chord selection in a song', () => {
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
