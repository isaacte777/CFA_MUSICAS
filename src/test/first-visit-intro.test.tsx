import { StrictMode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FirstVisitIntro } from '@/components/FirstVisitIntro';

const opening = <StrictMode><FirstVisitIntro><p>Avisos</p></FirstVisitIntro></StrictMode>;

describe('Entrada de CFA Artes', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('waits for both images, reveals announcements after the animation and remembers the visit', () => {
    const { container, unmount } = render(opening);
    const images = container.querySelectorAll('image');
    fireEvent.load(images[0]!);
    expect(container.querySelector('.cfa-intro')).toHaveAttribute('data-playing', 'false');
    fireEvent.load(images[1]!);
    expect(container.querySelector('.cfa-intro')).toHaveAttribute('data-playing', 'true');
    act(() => vi.advanceTimersByTime(2699));
    expect(screen.queryByText('Avisos')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText('Avisos')).toBeVisible();
    unmount();
    sessionStorage.clear();
    render(opening);
    expect(screen.getByText('Avisos')).toBeVisible();
  });

  it('plays on visits 1, 3 and 5 across sessions, counting each opening once', () => {
    for (let visit = 1; visit <= 6; visit++) {
      sessionStorage.clear();
      const { container, unmount } = render(opening);
      const intro = container.querySelector('.cfa-intro');
      if (visit % 2 === 1) {
        expect(intro).toBeInTheDocument();
        fireEvent.click(intro!);
      } else {
        expect(intro).toBeNull();
      }
      expect(screen.getByText('Avisos')).toBeVisible();
      unmount();
    }
  });

  it('continues the cycle for visitors who already saw the previous intro', () => {
    localStorage.setItem('cfa-artes:entrada-aa', '1');
    const { unmount } = render(opening);
    expect(screen.getByText('Avisos')).toBeVisible();
    unmount();
    expect(render(opening).container.querySelector('.cfa-intro')).toBeInTheDocument();
  });

  it('alternates within the tab when local storage is blocked', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('Blocked'); });
    for (const expected of [true, false, true]) {
      const { container, unmount } = render(opening);
      expect(Boolean(container.querySelector('.cfa-intro'))).toBe(expected);
      unmount();
    }
  });

  it('lets the visitor skip with Escape even before the images arrive', () => {
    const { unmount } = render(opening);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByText('Avisos')).toBeVisible();
    unmount();
    render(opening);
    expect(screen.getByText('Avisos')).toBeVisible();
  });

  it('does not hold back the page if an image stalls', () => {
    render(opening);
    act(() => vi.advanceTimersByTime(2500));
    expect(screen.getByText('Avisos')).toBeVisible();
  });

  it('skips the intro for reduced motion and direct links', () => {
    window.history.replaceState(null, '', '/invitacion');
    const { unmount } = render(opening);
    expect(screen.getByText('Avisos')).toBeVisible();
    unmount();
    window.history.replaceState(null, '', '/');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    vi.spyOn(window, 'matchMedia').mockReturnValue({ ...media, matches: true });
    render(opening);
    expect(screen.getByText('Avisos')).toBeVisible();
  });
});
