import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';
import { songChangeFrames, visualSongCopy } from '@/components/use-song-change-motion';

const makeSong = (name: string) => ({ name, source: 'CFA', lead: '', note: 'E', lyrics: 'Tono: E\n\n[Verso]\nE B\nPartitura de '+name });
const songs = ['Primera', 'Segunda', 'Tercera'].map(makeSong);
const existingAnimate = Element.prototype.animate;
const rect = { x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 500, width: 400, height: 500, toJSON() {} } as DOMRect;
async function open(width: number, reduced = false) {
  vi.useFakeTimers();
  const media = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({
    ...media(query), matches: query.includes('prefers-reduced-motion') ? reduced : width >= 960,
  }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(rect);
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue({ length: 1, item: () => rect, 0: rect } as DOMRectList);
  const animate = vi.fn(function (_frames: Keyframe[], options: KeyframeAnimationOptions) {
    let end!: () => void;
    const finished = new Promise<void>(resolve => { end = resolve; });
    const id = window.setTimeout(end, Number(options.duration));
    return { finished, cancel: () => { window.clearTimeout(id); end(); }, effect: { getComputedTiming: () => ({ progress: 1 }) } };
  });
  Element.prototype.animate = animate as unknown as typeof existingAnimate;
  render(<SongLyricsButton song={songs[0]!} songs={songs} />);
  fireEvent.click(screen.getByRole('button', { name: 'Ver letra de Primera' }));
  await act(async () => { vi.advanceTimersByTime(520); });
  animate.mockClear();
  return animate;
}
afterEach(() => {
  cleanup();
  if (existingAnimate) Element.prototype.animate = existingAnimate;
  else Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Cambio de canción en el visor', () => {
  it.each([390,1440])('keeps stable controls and cancels snapshots on fast input (%i)', async width => {
    const animate = await open(width);
    const next = screen.getByRole('button',{ name: 'Siguiente canción' });
    const close = screen.getByRole('button',{ name: 'Cerrar letra' });
    fireEvent.click(next);
    expect(screen.getByRole('heading', { name: 'Segunda', exact: true })).toBeVisible();
    expect(screen.getByRole('button',{ name: 'Siguiente canción' })).toBe(next);
    expect(document.querySelectorAll('#lyrics-title')).toHaveLength(1);
    expect(document.querySelectorAll('.song-change-score-clip')).toHaveLength(1);
    expect(animate.mock.calls.some(([frames]) => frames[0]?.transform === 'translate3d(18px,0,0)')).toBe(true);
    fireEvent.click(next);
    expect(screen.getByRole('heading', { name: 'Tercera', exact: true })).toBeVisible();
    expect(document.querySelectorAll('.song-change-score-clip')).toHaveLength(1);
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(animate.mock.calls.some(([frames]) => frames[0]?.transform === 'translate3d(-18px,0,0)')).toBe(true);
    expect(screen.getByRole('button',{ name: 'Cerrar letra' })).toBe(close);
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(document.querySelector('.song-change-score-clip')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Segunda', exact: true })).toBeVisible();
  });

  it('does not animate in reduced motion and removes visual copies when closed', async () => {
    const animate = await open(390, true);
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente canción' }));
    expect(animate).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Segunda', exact: true })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
    expect(document.querySelector('.song-change-overlays')).toBeNull();
  });

  it('makes nonscannable snapshots without duplicate IDs or nested players', () => {
    const source = document.createElement('div');
    source.innerHTML = '<span id="demo">title</span><iframe title="live player"></iframe>';
    const snapshot = visualSongCopy(source);
    expect(snapshot).toHaveAttribute('aria-hidden','true');
    expect(snapshot.querySelector('iframe, [id]')).toBeNull();
    expect(source.querySelector('iframe')).not.toBeNull();
    expect(songChangeFrames(-1,14,true).at(-1)?.transform).toMatch(/9\.52/);
  });
});
