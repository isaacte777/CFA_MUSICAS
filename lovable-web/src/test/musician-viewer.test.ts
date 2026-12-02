import { describe, expect, it } from 'vitest';
import { capoFrets, capoLabel, capoTransposition, musicianKeys, scrollPosition } from '@/lib/musician-viewer';
import { transposeChord } from '@/lib/song-transposition';

describe('Musician capo', () => {
  it('offers no capo and every fret from one through eleven', () => {
    expect(capoFrets).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(capoLabel(0)).toBe('Sin capo');
    expect(capoLabel(1)).toBe('1.er traste');
    expect(capoLabel(2)).toBe('2.º traste');
    expect(capoLabel(3)).toBe('3.er traste');
    expect(capoLabel(11)).toBe('11.º traste');
  });

  it('moves C shapes down to Bb with a capo on fret two', () => {
    expect(capoTransposition(0, 2)).toBe(-2);
    expect(transposeChord('C', capoTransposition(0, 2), true)).toBe('Bb');
  });

  it('keeps C shapes when the tone and capo both rise two semitones', () => {
    expect(capoTransposition(2, 2)).toBe(0);
    expect(transposeChord('C', capoTransposition(2, 2), false)).toBe('C');
  });

  it('moves Bbm shapes down to Gm with a capo on fret three', () => {
    expect(transposeChord('Bbm', capoTransposition(0, 3), true)).toBe('Gm');
  });
});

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
