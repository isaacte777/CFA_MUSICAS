import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); });
describe('Mobile song tools drawer', () => {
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
    fireEvent.click(screen.getByLabelText('Posición del capo'));
    fireEvent.click(screen.getByRole('button', { name: '2.º traste' }));
    const visualControls = document.querySelector('.lyrics-tool-card');
    expect(visualControls).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    expect(document.querySelector('.lyrics-tool-card')).toBe(visualControls);
    expect(visualControls?.closest('aside')).toHaveAttribute('inert');
    expect(visualControls?.closest('aside')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('iframe')).toBe(player);
    expect(screen.queryByRole('button', { name: 'Iniciar desplazamiento' })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByLabelText('Elegir tonalidad')).toHaveTextContent('D');
    expect(screen.getByLabelText('Posición del capo')).toHaveTextContent('2.º traste');
    expect(document.querySelector('iframe')).toBe(player);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Herramientas de prueba' }));
    expect(screen.getByRole('button', { name: 'Herramientas' })).toHaveAttribute('aria-expanded', 'false');
  });
  it('navigates the supplied song list and restores each song settings', () => {
    const songs = [
      { name: 'Primera de navegación', source: 'Prueba', lead: '', note: '', lyrics: 'Tono: Db\nBbm Db\nPrimera letra' },
      { name: 'Segunda de navegación', source: 'Prueba', lead: '', note: '', lyrics: 'Tono: G\nG D\nSegunda letra' },
    ];
    render(<SongLyricsButton song={songs[0]!} songs={songs} songIndex={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Primera de navegación' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Subir medio tono' }));
    fireEvent.click(screen.getByLabelText('Posición del capo'));
    fireEvent.click(screen.getByRole('button', { name: '2.º traste' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar letra' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Velocidad de desplazamiento' }), { target: { value: '30' } });

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente canción' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(screen.getByRole('heading', { name: 'Segunda de navegación' })).toBeInTheDocument();
    expect(screen.getByLabelText('Elegir tonalidad')).toHaveTextContent('G');
    expect(screen.getByLabelText('Posición del capo')).toHaveTextContent('Sin capo');
    expect(screen.getByRole('slider', { name: 'Velocidad de desplazamiento' })).toHaveValue('24');
    expect(screen.getByRole('button', { name: 'Siguiente canción' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Canción anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(screen.getByRole('heading', { name: 'Primera de navegación' })).toBeInTheDocument();
    expect(screen.getByLabelText('Elegir tonalidad')).toHaveTextContent('D');
    expect(screen.getByLabelText('Posición del capo')).toHaveTextContent('2.º traste');
    expect(screen.getByRole('slider', { name: 'Velocidad de desplazamiento' })).toHaveValue('30');
    expect(document.querySelector('.lyrics-text-wrap')).toHaveAttribute('data-font-size', '3');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar herramientas' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Primera de navegación' }));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(screen.getByLabelText('Elegir tonalidad')).toHaveTextContent('D');
    expect(screen.getByLabelText('Posición del capo')).toHaveTextContent('2.º traste');
    expect(screen.getByRole('slider', { name: 'Velocidad de desplazamiento' })).toHaveValue('30');
  });
  it('changes songs with horizontal swipes but leaves vertical scrolling alone', () => {
    const songs = [
      { name: 'Deslizar primera', source: 'Prueba', lead: '', note: '', lyrics: 'Tono: D\nD A\nPrimera letra' },
      { name: 'Deslizar segunda', source: 'Prueba', lead: '', note: '', lyrics: 'Tono: G\nG D\nSegunda letra' },
    ];
    render(<SongLyricsButton song={songs[0]!} songs={songs} songIndex={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Deslizar primera' }));
    const body = document.querySelector('.lyrics-body');
    if (!(body instanceof HTMLElement)) throw new Error('Missing lyrics body');

    fireEvent.touchStart(body, { touches: [{ identifier: 1, target: body, clientX: 220, clientY: 100 }] });
    fireEvent.touchEnd(body, { changedTouches: [{ identifier: 1, target: body, clientX: 120, clientY: 106 }] });
    expect(screen.getByRole('heading', { name: 'Deslizar segunda' })).toBeInTheDocument();

    fireEvent.touchStart(body, { touches: [{ identifier: 1, target: body, clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(body, { changedTouches: [{ identifier: 1, target: body, clientX: 205, clientY: 105 }] });
    expect(screen.getByRole('heading', { name: 'Deslizar primera' })).toBeInTheDocument();

    fireEvent.touchStart(body, { touches: [{ identifier: 1, target: body, clientX: 100, clientY: 100 }] });
    fireEvent.touchEnd(body, { changedTouches: [{ identifier: 1, target: body, clientX: 125, clientY: 180 }] });
    expect(screen.getByRole('heading', { name: 'Deslizar primera' })).toBeInTheDocument();
  });
});
