import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';
import { HarmonicDegrees } from '@/components/HarmonicDegrees';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); });

describe('Harmonic degrees in the song viewer', () => {
  it('lives in the tools drawer, not the reading sheet, and synchronizes with transposition and capo', () => {
    render(<SongLyricsButton song={{ name: 'Prueba armónica', source: '', lead: '', note: 'C', lyrics: 'Tono: C\nC Dm G\nTexto de prueba' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Prueba armónica' }));
    expect(document.querySelector('.lyrics-text-wrap .harmonic-degrees')).toBeNull();
    const details = document.querySelector<HTMLDetailsElement>('.lyrics-tools-drawer .harmonic-degrees')!;
    expect(details).not.toBeNull();
    expect(details.closest('aside')).toHaveAttribute('inert');
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(details.open).toBe(false);
    const summary = within(details).getByText('Grados armónicos').closest('summary')!;
    fireEvent.click(summary);
    if (!details.open) details.open = true;
    const table = within(details).getByRole('table');
    expect(Array.from(table.querySelectorAll('tbody td')).map(el => el.textContent)).toEqual(['C','Dm','Em','F','G','Am','Bdim']);
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    fireEvent.click(screen.getByLabelText('Posición del capo'));
    fireEvent.click(screen.getByRole('button', { name: '2.º traste' }));
    expect(table.querySelector('td')).toHaveTextContent('C#');
    expect(table.querySelector('.harmonic-degrees-shape')).toHaveTextContent('B');
    expect(within(details).getByText(/posiciones en/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    expect(details.closest('aside')).toHaveAttribute('inert');
  });
  it('updates the seven degrees without remounting the opened panel', () => {
    const { rerender } = render(<HarmonicDegrees soundingKey="C" playingKey="C" capo={0} />);
    const details = document.querySelector('details')!;
    details.open = true;
    rerender(<HarmonicDegrees soundingKey="Am" playingKey="Gm" capo={2} />);
    expect(details.open).toBe(true);
    expect(details.querySelector('td')).toHaveTextContent('Am');
    expect(details.querySelector('.harmonic-degrees-shape')).toHaveTextContent('Gm');
  });
});
