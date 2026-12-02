import { describe, expect, it } from 'vitest';
import { get } from '@tonaljs/chord';
import { chroma } from '@tonaljs/note';
import { CHORD_SHAPES, getChordShape } from '@/lib/chord-shapes';

const openStrings = [4, 9, 2, 7, 11, 4];
describe('Guitar chord fingerings', () => {
  it('shows D with index on G2, ring on B3 and middle on e2', () => {
    expect(getChordShape('D')?.frets).toEqual([-1, -1, 0, 2, 3, 2]);
    expect(getChordShape('D')?.fingers).toEqual([0, 0, 0, 1, 3, 2]);
  });
  it('positions Bbm, Db, Gb and Ab at their actual frets', () => {
    expect(getChordShape('Bbm')?.frets).toEqual([6, 8, 8, 6, 6, 6]);
    expect(getChordShape('Db')?.frets).toEqual([9, 11, 11, 10, 9, 9]);
    expect(getChordShape('Gb')?.frets).toEqual([2, 4, 4, 3, 2, 2]);
    expect(getChordShape('Ab')?.frets).toEqual([4, 6, 6, 5, 4, 4]);
  });
  it('supports catalog inversions without substituting a different bass', () => {
    const inversion = getChordShape('C/E');
    expect(inversion).not.toBeNull();
    const sounded = inversion?.frets.flatMap((fret, i) => fret < 0 ? [] : [(openStrings[i] ?? 0) + fret]) ?? [];
    expect(Math.min(...sounded) % 12).toBe(4);
    expect(getChordShape('Db/F')).toBeNull();
    expect(getChordShape('D/F#')?.frets).toEqual([2, -1, 0, 2, 3, 2]);
  });
  it('shows the requested D5 power chord without a major or minor third', () => {
    expect(getChordShape('D5')?.frets).toEqual([-1, -1, 0, 2, 3, -1]);
    expect(getChordShape('D5')?.fingers).toEqual([0, 0, 0, 1, 3, 0]);
  });
  for (const root of ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']) {
    for (const quality of ['5', 'dim', 'dim7', 'aug', '6', '7b5', '9', '7b9', '7#9', 'maj9', 'm6', 'm7b5', 'm9', 'm11', 'add9']) {
      const name = `${root}${quality}`;
      it(`provides a verified fingering for ${name}`, () => {
        const shape = getChordShape(name);
        expect(shape, name).not.toBeNull();
        if (!shape) throw new Error(`Missing ${name}`);
        const chord = get(name);
        const pitches = chord.notes.map(note => chroma(note));
        const actual = new Set(shape.frets.flatMap((fret, i) => fret < 0 ? [] : [((openStrings[i] ?? 0) + fret) % 12]));
        expect([...actual].every(pitch => pitches.includes(pitch))).toBe(true);
        chord.intervals.forEach((interval, index) => { if (interval !== '5P') expect(actual.has(pitches[index] ?? -1)).toBe(true); });
      });
    }
  }
  it('rejects invalid names and does not invent an impossible bass', () => {
    expect(getChordShape('invalid')).toBeNull();
    expect(getChordShape('C/invalid')).toBeNull();
  });
  for (const name of [...Object.keys(CHORD_SHAPES), 'Bbm', 'Db', 'Gb', 'Ab', 'F#7', 'Abm7', 'Bbsus2']) {
    it(`plays only chord tones and all required notes for ${name}`, () => {
      const shape = getChordShape(name);
      if (!shape) throw new Error(`Missing shape for ${name}`);
      const rootName = name.split('/')[0] ?? name;
      const notes = get(rootName).notes.map(note => chroma(note));
      const sounded = shape.frets.flatMap((fret, i) => {
        const open = openStrings[i];
        return fret < 0 || open === undefined ? [] : [(open + fret) % 12];
      });
      // The standard open C7 omits its optional fifth (G), not its third or seventh.
      const required = name === 'C7' ? notes.filter(n => n !== 7) : notes;
      expect([...new Set(sounded)].sort()).toEqual([...new Set(required)].sort());
      const bass = name.split('/')[1];
      if (bass) expect(sounded[0]).toBe(chroma(bass));
      expect(shape.frets.filter(f => f > 0).every(f => f >= (shape.baseFret ?? 1) && f < (shape.baseFret ?? 1) + 5)).toBe(true);
    });
  }
});
