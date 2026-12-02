import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';

afterEach(cleanup);
describe('Song tools disclosure', () => {
  it('starts collapsed and preserves settings and the video while toggling', () => {
    render(<SongLyricsButton song={{ name: 'Herramientas de prueba', source: '', lead: '', note: '', link: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', lyrics: 'Tono: Db\nBbm Db\nFue por amor' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Herramientas de prueba' }));
    const toggle = screen.getByRole('button', { name: 'Herramientas' });
    const player = document.querySelector('iframe');
    expect(player).not.toBeNull();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Subir medio tono' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Posición del capo' }), { target: { value: '2' } });
    fireEvent.click(toggle);
    expect(document.querySelector('iframe')).toBe(player);
    expect(screen.queryByRole('button', { name: 'Iniciar desplazamiento' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByRole('combobox', { name: 'Elegir tonalidad' })).toHaveValue('1');
    expect(screen.getByRole('combobox', { name: 'Posición del capo' })).toHaveValue('2');
    expect(document.querySelector('iframe')).toBe(player);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Herramientas de prueba' }));
    expect(screen.getByRole('button', { name: 'Herramientas' })).toHaveAttribute('aria-expanded', 'false');
  });
});
