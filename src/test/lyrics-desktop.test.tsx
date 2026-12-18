import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';

const fixture = {
  name: 'Canción de escritorio',
  source: 'CFA',
  lead: 'Voz de prueba',
  note: 'E',
  link: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
  lyrics: 'Tono: E\n\n[Intro]\nE\n\n[Verso]\nE  B\nEsta letra es una prueba\nC#m A\nOtra línea de prueba',
};
function open(song = fixture) {
  render(<SongLyricsButton song={song} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Canción de escritorio' }));
}
beforeEach(() => {
  localStorage.clear();
  const media = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation(query =>
    query === '(min-width: 960px)' ? { ...media(query), matches: true } : media(query));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe('Visor de escritorio', () => {
  it('offers all reading controls without a dropdown, together with a single player', () => {
    open();
    const rail = screen.getByRole('complementary', { name: 'Video y herramientas' });
    expect(within(rail).getByRole('region', { name: 'Reproductor de la canción' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Herramientas' })).not.toBeInTheDocument();
    expect(within(rail).getByRole('combobox', { name: 'Instrumento' })).toBeVisible();
    const pitch = within(rail).getByRole('combobox', { name: 'Elegir tonalidad' });
    fireEvent.click(within(rail).getByRole('button', { name: 'Subir medio tono' }));
    expect(pitch).toHaveValue('1');
    fireEvent.change(within(rail).getByRole('combobox', { name: 'Posición del capo' }), { target: { value: '2' } });
    expect(rail).toHaveTextContent('Capo 2');
    const karaoke = within(rail).getByRole('checkbox', { name: /Karaoke con YouTube/ });
    fireEvent.click(karaoke);
    expect(within(rail).getByRole('slider', { name: 'Velocidad de desplazamiento' })).toBeVisible();
    expect(within(screen.getByRole('navigation', { name: 'Secciones de la canción' })).getByRole('button', { name: 'Verso' })).toBeVisible();
  });

  it('preserves video and instrument settings when entering and leaving rehearsal', () => {
    open();
    const player = document.querySelector('iframe');
    expect(player).not.toBeNull();
    const capo = screen.getByRole('combobox', { name: 'Posición del capo' });
    fireEvent.change(capo, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Modo ensayo' }));
    expect(screen.getByRole('button', { name: 'Salir de ensayo' })).toHaveAttribute('aria-pressed', 'true');
    expect(player).not.toBeVisible();
    expect(document.querySelector('iframe')).toBe(player);
    expect(screen.getByRole('button', { name: 'Volver al inicio' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Salir de ensayo' }));
    expect(player).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Posición del capo' })).toHaveValue('1');
  });

  it('keeps controls available for songs without video', () => {
    open({ ...fixture, link: '' });
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Elegir tonalidad' })).toBeVisible();
    expect(screen.getByRole('slider', { name: 'Velocidad de desplazamiento' })).toBeVisible();
  });
});
