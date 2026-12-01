import { describe, expect, it } from 'vitest';
import { musicianKeys, scrollPosition } from '@/lib/musician-viewer';
describe('Musician scrolling', () => {
  it('moves at the selected speed using elapsed time', () => {
    expect(scrollPosition(10, 500, 24, 0.05)).toBeCloseTo(11.2);
    expect(scrollPosition(10, 500, 60, 0.05)).toBe(13);
  });
  it('stops exactly at the end and ignores long background pauses', () => {
    expect(scrollPosition(499, 500, 24, 0.1)).toBe(500);
    expect(scrollPosition(10, 500, 24, 30)).toBeCloseTo(12.4);
    expect(scrollPosition(0, -10, 24, 0.1)).toBe(0);
  });
  it('offers all twelve pitch classes', () => {
    expect(musicianKeys).toEqual(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']);
  });
});
