import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';
import { HarmonicDegrees } from '@/components/HarmonicDegrees';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Harmonic degrees in the song viewer', () => {
  it('opens the reference and synchronizes with transposition and capo', () => {
    render(<SongLyricsButton song={{ name: 'Prueba armónica', source: '', lead: '', note: 'C', lyrics: 'Tono: C\nC Dm G\nTexto de prueba' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Prueba armónica' }));
    const summary = screen.getByText('Grados armónicos').closest('summary')!;
    const details = summary.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    // jsdom does not always implement the summary default action.
    if (!details.open) details.open = true;
    const grid = details.querySelector('dl')!;
    expect(Array.from(grid.querySelectorAll('dd')).map(el => el.textContent)).toEqual(['C','Dm','Em','F','G','Am','Bdim']);
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    fireEvent.click(screen.getByLabelText('Posición del capo'));
    fireEvent.click(screen.getByRole('button', { name: '2.º traste' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    expect(grid.querySelector('dd')).toHaveTextContent('C#');
    expect(grid.querySelector('.harmonic-degrees-shape')).toHaveTextContent('B');
    expect(within(details).getByText(/Segunda fila: posiciones con capo 2/)).toBeInTheDocument();
  });
  it('updates the seven degrees without remounting the opened panel', () => {
    const { rerender } = render(<HarmonicDegrees soundingKey="C" playingKey="C" capo={0} />);
    const details = document.querySelector('details')!;
    details.open = true;
    rerender(<HarmonicDegrees soundingKey="Am" playingKey="Gm" capo={2} />);
    expect(details.open).toBe(true);
    expect(details.querySelector('dd')).toHaveTextContent('Am');
    expect(details.querySelector('.harmonic-degrees-shape')).toHaveTextContent('Gm');
  });
});
