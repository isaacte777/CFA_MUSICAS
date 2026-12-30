import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

describe('Selected degree reading mode', () => {
  it('shows only selected chords in the reading area, changes with key and restores the normal song', () => {
    render(<SongLyricsButton song={{ name: 'Ensayo de prueba', source: '', lead: '', note: 'C', lyrics: 'Tono: C\nC Dm G\nTexto ficticio' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Ensayo de prueba' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    const details = document.querySelector<HTMLDetailsElement>('.lyrics-tools-drawer .harmonic-degrees')!;
    details.open = true;
    [2,3,6,7].forEach(n => fireEvent.click(within(details).getByRole('button', { name: new RegExp('Seleccionar grado '+n+' ') })));
    fireEvent.click(within(details).getByRole('button', { name: 'Mostrar selección en la canción' }));
    const reading = screen.getByRole('region', { name: 'Grados armónicos seleccionados' });
    expect([...reading.querySelectorAll('.harmonic-reading-card strong')].map(n=>n.textContent)).toEqual(['C','F','G']);
    expect(document.querySelector('.lyrics-text-wrap')).not.toHaveTextContent('ficticio');
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    expect([...reading.querySelectorAll('.harmonic-reading-card strong')].map(n=>n.textContent)).toEqual(['C#','F#','G#']);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    fireEvent.click(within(reading).getByRole('button', { name: 'Ver letras y acordes' }));
    expect(document.querySelector('.lyrics-text-wrap')).toHaveTextContent('ficticio');
    expect(document.querySelector('.harmonic-reading')).toBeNull();
  });

  it('allows degrees when there is a catalog key but no lyrics, and excludes drums', () => {
    render(<SongLyricsButton song={{ name: 'Sin letra', source: '', lead: '', note: 'Am', lyrics: '' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Sin letra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    const details = document.querySelector<HTMLDetailsElement>('.lyrics-tools-drawer .harmonic-degrees')!;
    details.open = true;
    fireEvent.click(within(details).getByRole('button', { name: 'Mostrar selección en la canción' }));
    const reading = screen.getByRole('region', { name: 'Grados armónicos seleccionados' });
    expect(reading.querySelector('.harmonic-reading-card strong')).toHaveTextContent('Am');
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Batería' }));
    expect(document.querySelector('.harmonic-reading')).toBeNull();
    expect(document.querySelector('.lyrics-tools-drawer .harmonic-degrees')).toBeNull();
  });
});

it('uses the same selected degrees in desktop and keeps the existing instrument tools', () => {
  const media = window.matchMedia;
  const mock = vi.spyOn(window, 'matchMedia').mockImplementation(query =>
    query === '(min-width: 960px)' ? { ...media(query), matches: true } : media(query));
  try {
    render(<SongLyricsButton song={{ name: 'Ensayo escritorio', source: '', lead: '', note: 'D', lyrics: 'Tono: D\nD G A\nEjemplo de prueba' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Ensayo escritorio' }));
    const rail = screen.getByRole('complementary', { name: 'Video y herramientas' });
    const details = rail.querySelector<HTMLDetailsElement>('.harmonic-degrees')!;
    details.open = true;
    [2,3,6,7].forEach(n => fireEvent.click(within(details).getByRole('button', { name: new RegExp('Seleccionar grado '+n+' ') })));
    fireEvent.click(within(details).getByRole('button', { name: 'Mostrar selección en la canción' }));
    const reading = screen.getByRole('region', { name: 'Grados armónicos seleccionados' });
    expect([...reading.querySelectorAll('.harmonic-reading-card strong')].map(n=>n.textContent)).toEqual(['D','G','A']);
    fireEvent.change(within(rail).getByRole('combobox', { name: 'Posición del capo' }), { target: { value: '2' } });
    expect([...reading.querySelectorAll('.harmonic-reading-card small')].map(n=>n.textContent)).toEqual(['Capo: C','Capo: F','Capo: G']);
    expect(within(rail).getByRole('combobox', { name: 'Instrumento' })).toBeVisible();
    fireEvent.click(within(reading).getByRole('button', { name: 'Ver letras y acordes' }));
    expect(document.querySelector('.chord-sheet')).not.toBeNull();
  } finally { mock.mockRestore(); }
});

it('switches existing symbols above the lyrics to Roman numerals without changing the text or chord diagrams', () => {
  render(<SongLyricsButton song={{ name: 'Cifrado prueba', source: '', lead: '', note: 'C', lyrics: 'Tono: C\nC Dm G7\nTexto de prueba' }} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Cifrado prueba' }));
  const sheet = document.querySelector('.chord-sheet')!;
  const labels = () => Array.from(sheet.querySelectorAll('.chord-symbol-text')).map(n=>n.textContent);
  expect(labels()).toEqual(['C','Dm','G7']);
  fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
  fireEvent.click(screen.getByRole('button', { name: 'Romanos' }));
  expect(labels()).toEqual(['I','ii','V7']);
  fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
  expect(labels()).toEqual(['I','ii','V7']);
  expect(sheet.querySelector('.chord-symbol-btn')).toHaveAttribute('title','Ver cifra de C#');
  fireEvent.click(screen.getByRole('button', { name: 'Acordes' }));
  expect(labels()).toEqual(['C#','D#m','G#7']);
});
