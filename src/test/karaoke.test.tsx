import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';
import { estimateTimings, karaokePosition, karaokeSheet, selectTimings } from '@/lib/karaoke';

const lyrics = 'Tono: C\n[Verso]\nC     G\nCielo azul\n\nCoro:\nF    G\nLuz de día\nUn final';
const track = {
  duration: 42,
  syncedLyrics: '[00:03.00]Cielo\n[00:07.00]azul\n[00:11]Luz de dia\n[00:16]Un final\n[00:21]\n[00:24]Luz de dia\n[00:32]Un final',
};

describe('Karaoke con YouTube', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('aligns split phrases, repeated sections and instrumental breaks to the original chords', () => {
    const sheet = karaokeSheet(lyrics);
    expect(sheet.phrases.map(p => p.index)).toEqual([2, 5, 6]);
    const aligned = selectTimings(sheet.phrases, [track], 43)!;
    const at = (time: number) => karaokePosition(sheet.lines, aligned.cues, time, aligned.duration);
    expect(at(1)).toBeNull();
    expect(at(3)).toMatchObject({ line: 2, start: 0, end: 5, chord: 0 });
    expect(at(8)).toMatchObject({ line: 2, start: 6, end: 10, chord: 1 });
    expect(at(19)?.line).toBe(6);
    expect(at(23)).toBeNull();
    expect(at(25)?.line).toBe(5);
    expect(at(5)?.line).toBe(2);
  });

  it('rejects other recordings and estimates only sung lines when no matching timing is available', () => {
    const { phrases } = karaokeSheet(lyrics);
    expect(selectTimings(phrases, [track], 180)).toBeNull();
    expect(selectTimings(phrases, [{ ...track, syncedLyrics: '[00:02]Otra canción' }], 42)).toBeNull();
    expect(estimateTimings(phrases, 0)).toEqual([]);
    expect(estimateTimings(phrases, 30).map(c => c.time)).toEqual([0, 10, 20]);
  });

  it('accepts exact per-chord timestamps without moving the syllables in the sheet', () => {
    const sheet = karaokeSheet('[00:03.20]C     [00:05.80]G\nCielo azul\n[00:12.00]Fin');
    expect(sheet.lines[0]?.verse).toBe('Cielo azul');
    expect(sheet.lines[0]?.chords.map(c => c.column)).toEqual([0, 6]);
    expect(karaokePosition(sheet.lines, sheet.authored, 5.79, 20)?.chord).toBe(0);
    expect(karaokePosition(sheet.lines, sheet.authored, 5.8, 20)?.chord).toBe(1);
    expect(karaokePosition(sheet.lines, sheet.authored, 12, 20)?.line).toBe(1);
  });

  it('uses the player clock, keeps paused seeks in sync, adjusts the offset and resets on song change', async () => {
    let time = 3;
    let change: ((value: { data: number }) => void) | undefined;
    vi.stubGlobal('YT', { Player: class {
      constructor(_frame: HTMLIFrameElement, { events }: { events: { onStateChange: typeof change } }) {
        change = events.onStateChange;
      }
      getCurrentTime() { return time; }
      getDuration() { return 42; }
      destroy() {}
    } });
    const lookup = vi.fn().mockResolvedValue({ ok: true, json: async () => [track] });
    vi.stubGlobal('fetch', lookup);
    const song = { name: 'Prueba', source: 'Grupo ft Invitado', link: 'https://youtu.be/abcdefghijk', lead: '', note: '', lyrics };
    const songs = [song, { ...song, link: '', name: 'Otra' }];
    render(<SongLyricsButton song={song} songs={songs} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Prueba' }));
    await waitFor(() => expect(change).toBeTypeOf('function'));
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(lookup).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar desplazamiento' }));
    expect(await screen.findByText('Dale play a YouTube')).toBeInTheDocument();
    act(() => change?.({ data: 1 }));
    await screen.findByText('LRCLIB');
    expect(lookup.mock.calls[0]?.[0]).toBe('https://lrclib.net/api/search?track_name=Prueba&artist_name=Grupo');
    await waitFor(() => expect(document.querySelector('mark')).toHaveTextContent('Cielo'));
    time = 10.8;
    act(() => change?.({ data: 2 }));
    await screen.findByText('En pausa');
    await waitFor(() => expect(document.querySelector('.karaoke-chord button')).toHaveTextContent('G'));
    fireEvent.click(screen.getByRole('button', { name: 'Adelantar la letra medio segundo' }));
    await waitFor(() => expect(document.querySelector('mark')).toHaveTextContent('Luz'));
    expect(localStorage.getItem('cfa-karaoke-offset:abcdefghijk')).toBe('0.5');
    time = 16;
    await waitFor(() => expect(document.querySelector('mark')).toHaveTextContent('Un'));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente canción' }));
    expect(document.querySelector('mark')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Karaoke' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Herramientas' }));
    expect(screen.getByRole('slider', { name: 'Velocidad de desplazamiento' })).toBeInTheDocument();
  });
});
