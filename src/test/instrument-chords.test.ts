import { describe, expect, it } from 'vitest';
import { bassPositions, chordNotes, instruments, isInstrument } from '@/lib/instrument-chords';
import { getChordShape } from '@/lib/chord-shapes';

describe('Instrument chord notes', () => {
  it('offers guitar, bass, piano and drums, but not electric guitar', () => {
    expect(instruments.map(item => item.value)).toEqual(['guitar', 'bass', 'piano', 'drums']);
    expect(isInstrument('electric')).toBe(false);
  });
  it('preserves standard guitar and electric guitar tuning fingerings', () => {
    expect(getChordShape('C')?.frets).toEqual([-1, 3, 2, 0, 1, 0]);
  });
  it('provides C major piano notes and B flat minor accidentals', () => {
    expect(chordNotes('C')?.notes).toEqual([{ name: 'C', pitch: 0 }, { name: 'E', pitch: 4 }, { name: 'G', pitch: 7 }]);
    expect(chordNotes('Bbm')?.notes.map(note => note.name)).toEqual(['Bb', 'Db', 'F']);
  });
  it('maps bass notes to standard E A D G strings and keeps slash bass', () => {
    expect(bassPositions('C')?.find(position => position.string === 1 && position.fret === 3)).toMatchObject({ note: 'C', pitch: 0, bass: true });
    expect(chordNotes('D/F#')?.bass).toBe(6);
    expect(bassPositions('D/F#')?.find(position => position.string === 0 && position.fret === 2)).toMatchObject({ note: 'F#', bass: true });
  });
  it('does not invent notes for invalid chords', () => {
    expect(chordNotes('invalid')).toBeNull();
    expect(bassPositions('invalid')).toBeNull();
  });
});
