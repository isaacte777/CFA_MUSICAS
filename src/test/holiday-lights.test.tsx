import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HolidayLights } from '@/components/HolidayLights';

let width: number;
let height: number;
let resize: ResizeObserverCallback;
const stop = vi.fn();

beforeEach(() => {
  width = 320;
  height = 25;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => height);
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: ResizeObserverCallback) { resize = callback; }
    observe() {}
    disconnect() { stop(); }
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  stop.mockClear();
});

describe('HolidayLights', () => {
  it.each([[320, 25, 5], [375, 25, 6], [390, 25, 7], [430, 25, 7], [768, 30, 9], [1440, 30, 17]])(
    'fits a %ipx-wide header with %ipx of space',
    (w, h, count) => {
      width = w;
      height = h;
      const { container } = render(<HolidayLights />);
      expect(container.querySelector('.cfa-holiday-lights')).toHaveAttribute('aria-hidden', 'true');
      expect(container.querySelector('svg')).toHaveAttribute('viewBox', `0 8 ${w} ${h}`);
      expect(container.querySelector('svg')).toHaveAttribute('focusable', 'false');
      expect(container.querySelector('svg')).toHaveAttribute('overflow', 'hidden');
      expect(container.querySelector('.cfa-holiday-anchor > .cfa-holiday-lights')).not.toBeNull();
      expect(container.querySelectorAll('.cfa-holiday-bulb')).toHaveLength(count);
      const positions = [...container.querySelectorAll('.cfa-holiday-bulb g[transform]')]
        .map(b => b.getAttribute('transform')!.match(/translate\(([^ ]+) ([^)]+)/)!.slice(1).map(Number));
      const vertical = positions.map(([, y]) => y);
      expect(Math.max(...vertical) - Math.min(...vertical)).toBeGreaterThan(8);
      expect(Math.min(...vertical)).toBeLessThan(8);
      expect(Math.max(...vertical)).toBeLessThan(h);
      const gaps = positions.slice(1).map(([x], i) => x - positions[i][0]);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(10);
      const shines = [...container.querySelectorAll<SVGGElement>('.cfa-holiday-shine')];
      const phases = shines.map(el => -parseFloat(el.style.getPropertyValue('--bulb-delay')) / parseFloat(el.style.getPropertyValue('--bulb-period')));
      expect(phases.some(phase => phase >= .8)).toBe(true);
      expect(phases.some(phase => phase >= .24 && phase < .42)).toBe(true);
    },
  );

  it('reflows on rotation and stops observing on unmount', () => {
    const { container, unmount } = render(<HolidayLights />);
    width = 844;
    height = 30;
    act(() => resize([], {} as ResizeObserver));
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 8 844 30');
    expect(container.querySelectorAll('.cfa-holiday-bulb')).toHaveLength(10);
    unmount();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('also responds to window resize without ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const { container } = render(<HolidayLights />);
    width = 412;
    act(() => window.dispatchEvent(new Event('resize')));
    expect(container.querySelectorAll('.cfa-holiday-bulb')).toHaveLength(7);
  });
});
