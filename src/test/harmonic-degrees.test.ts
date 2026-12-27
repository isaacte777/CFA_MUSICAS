import { describe, expect, it } from 'vitest';
import { originalKey } from '@/lib/song-transposition';
import { harmonicDegrees } from '@/lib/harmonic-degrees';

describe('Diatonic harmonic degrees', () => {
  const chords = (key: string) => harmonicDegrees(key).map(degree => degree.chord);
  it('returns the seven major triads', () => {
    expect(chords('C')).toEqual(['C','Dm','Em','F','G','Am','Bdim']);
    expect(chords('G')).toEqual(['G','Am','Bm','C','D','Em','F#dim']);
    expect(harmonicDegrees('C').map(d => d.roman)).toEqual(['I','ii','iii','IV','V','vi','vii°']);
  });
  it('keeps correct diatonic spellings in flat and sharp keys', () => {
    expect(chords('Db')).toEqual(['Db','Ebm','Fm','Gb','Ab','Bbm','Cdim']);
    expect(chords('F#')).toEqual(['F#','G#m','A#m','B','C#','D#m','E#dim']);
    expect(chords('B♭')).toEqual(['Bb','Cm','Dm','Eb','F','Gm','Adim']);
  });
  it('calculates natural minor independently', () => {
    expect(chords('Am')).toEqual(['Am','Bdim','C','Dm','Em','F','G']);
    expect(chords('F#m')).toEqual(['F#m','G#dim','A','Bm','C#m','D','E']);
    expect(harmonicDegrees('Am').map(d => d.roman)).toEqual(['i','ii°','III','iv','v','VI','VII']);
  });
  it('uses the catalog tone when the sheet does not declare one', () => {
    expect(originalKey('C G Am', 'Am')).toBe('Am');
    expect(originalKey('Tono: F\nC G Am', 'Am')).toBe('F');
    expect(originalKey('C G Am', 'Bb (Si bemol)')).toBe('Bb');
  });
  it('does not invent a key for missing or invalid input', () => {
    expect(chords('')).toEqual([]);
    expect(chords('A/C#')).toEqual([]);
  });
});
