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
  it('never substitutes a different bass for an unsupported inversion', () => {
    expect(getChordShape('Db/F')).toBeNull();
    expect(getChordShape('D/F#')?.frets).toEqual([2, -1, 0, 2, 3, 2]);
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