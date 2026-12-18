import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SongLyricsButton } from '@/components/SongLyrics';

const song = { name: 'Prueba de animación', source: 'CFA', lead: '', note: 'E', lyrics: '[Intro]\nE\n[Verso]\nLetra de prueba' };

function rect(x: number, y: number, width: number, height: number): DOMRect {
  return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height, toJSON() {} };
}
function setup(reduced = false, compact = false) {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  const matchMedia = window.matchMedia;
  vi.spyOn(window, 'matchMedia').mockImplementation(q =>
    q === '(prefers-reduced-motion: reduce)' ? { ...matchMedia(q), matches: reduced }
      : q.startsWith('(max-width: 959px)') ? { ...matchMedia(q), matches: compact } : matchMedia(q));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('.song-lyrics')) return rect(430, 280, 38, 38);
    if (this.matches('.lyrics-modal')) return rect(40, 20, 850, 580);
    return rect(0, 0, 940, 640);
  });
  const result = render(<SongLyricsButton song={song} />);
  const trigger = screen.getByRole('button', { name: 'Ver letra de Prueba de animación' });
  trigger.focus();
  fireEvent.click(trigger);
  return { trigger, ...result };
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('Transición de la hojita', () => {
  it('keeps the viewer mounted while it returns, and restores focus to the source', () => {
    const { trigger } = setup();
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('data-lyrics-transitioning');
    expect(trigger).toHaveAttribute('data-lyrics-source-moving');
    act(() => vi.advanceTimersByTime(510));
    expect(dialog).not.toHaveAttribute('data-lyrics-transitioning');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialog).toBeInTheDocument();
    expect(dialog.closest('[data-lyrics-motion]')).toHaveAttribute('inert');
    act(() => vi.advanceTimersByTime(370));
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(trigger).not.toHaveAttribute('data-lyrics-source-moving');
  });

  it('uses opacity only on touch screens, without moving the source or clipping the sheet', async () => {
    const animate = vi.fn(() => ({
      effect: { getComputedTiming: () => ({ progress: 1 }) },
      finished: Promise.resolve(),
      cancel: vi.fn(),
    }));
    const original = Element.prototype.animate;
    Element.prototype.animate = animate as unknown as typeof original;
    try {
      const { trigger } = setup(false, true);
      const panel = screen.getByRole('dialog');
      expect(panel.closest('[data-lyrics-motion-fade]')).not.toBeNull();
      expect(panel.style.clipPath).toBe('');
      expect(trigger).not.toHaveAttribute('data-lyrics-source-moving');
      expect(animate).toHaveBeenCalledTimes(2);
      expect(animate.mock.calls[0]).toEqual([[{ opacity: 0 }, { opacity: 1 }], { duration: 170, easing: 'ease-out', fill: 'both' }]);
      await act(async () => {});
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
      await act(async () => {});
      expect(panel).not.toBeInTheDocument();
    } finally {
      if (original) Element.prototype.animate = original;
      else Reflect.deleteProperty(Element.prototype, 'animate');
    }
  });

  it('does not wait for a transition with reduced motion', () => {
    const { trigger } = setup(true);
    const dialog = screen.getByRole('dialog');
    expect(dialog).not.toHaveAttribute('data-lyrics-transitioning');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar letra' }));
    expect(dialog).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
