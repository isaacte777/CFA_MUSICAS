import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';
import { lyricsMotionDuration } from '@/components/use-lyrics-motion';

const song = { name: 'Prueba de animación', source: 'CFA', lead: '', note: 'E', lyrics: '[Intro]\nE\n[Verso]\nLetra de prueba' };

function rect(x: number, y: number, width: number, height: number): DOMRect {
  return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON() {} };
}

const originalAnimate = Element.prototype.animate;
function setup(reduced = false, width = 940) {
  vi.useFakeTimers();
  const matchMedia = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation(q =>
    q === '(prefers-reduced-motion: reduce)' ? { ...matchMedia(q), matches: reduced } : matchMedia(q));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('.song-lyrics')) return rect(width - 76, 280, 38, 38);
    if (this.matches('.lyrics-modal')) return rect(0, 0, width, 580);
    return rect(0, 0, width, 640);
  });
  const animate = vi.fn(function (this: Element, _frames: Keyframe[], { duration = 0 }: KeyframeAnimationOptions) {
    const start = Date.now();
    let advance!: () => void;
    const finished = new Promise<void>(resolve => { advance = resolve; });
    const timer = setTimeout(advance, Number(duration));
    return { effect: { getComputedTiming: () => ({ progress: Math.min(1, (Date.now() - start) / Number(duration)) }) },
      finished, cancel: () => { clearTimeout(timer); advance(); } };
  });
  Element.prototype.animate = animate as unknown as typeof originalAnimate;
  render(<SongLyricsButton song={song} />);
  const trigger = screen.getByRole('button', { name: 'Ver letra de Prueba de animación' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, animate };
}

afterEach(() => {
  cleanup();
  if (originalAnimate) Element.prototype.animate = originalAnimate;
  else Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Transición compartida de la hojita', () => {
  it.each([320, 390, 1440])('expands the proxy but not the real content at %i px', async width => {
    const { trigger, animate } = setup(false, width);
    const dialog = screen.getByRole('dialog');
    const moving = document.querySelector('.lyrics-motion-shell');
    expect(moving).not.toHaveAttribute("hidden");
    expect(trigger).toHaveAttribute('data-lyrics-source-moving');
    expect(dialog.style.clipPath).toBe('');
    const proxyIndex = animate.mock.contexts.findIndex(el => el === moving);
    const dialogIndex = animate.mock.contexts.findIndex(el => el === dialog);
    const [frames, timing] = animate.mock.calls[proxyIndex]!;
    expect(timing).toMatchObject({ duration: lyricsMotionDuration.enter, fill: 'both' });
    expect(frames[0]?.transform).not.toBe(frames.at(-1)?.transform);
    const [contentFrames] = animate.mock.calls[dialogIndex]!;
    expect(contentFrames.every(f => !f.transform && !f.clipPath)).toBe(true);

    await act(async () => { vi.advanceTimersByTime(lyricsMotionDuration.enter + 20); });
    expect(dialog).not.toHaveAttribute('data-lyrics-transitioning');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialog).toBeInTheDocument();
    expect(dialog.closest('[data-lyrics-motion]')).toHaveAttribute('inert');
    expect(animate.mock.calls.at(-1)?.[1]).toMatchObject({ duration: lyricsMotionDuration.exit });
    await act(async () => { vi.advanceTimersByTime(lyricsMotionDuration.exit + 20); });
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).not.toHaveAttribute('data-lyrics-source-moving');
  });

  it('closes instantly with reduced motion', () => {
    const { trigger, animate } = setup(true);
    const dialog = screen.getByRole('dialog');
    expect(animate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
