import { describe, expect, it } from 'vitest';
import { originalKey } from '@/lib/song-transposition';
import { harmonicDegrees, romanChord } from '@/lib/harmonic-degrees';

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

describe('Roman notation for existing chord symbols', () => {
  it('uses uppercase and lowercase for actual qualities and keeps extensions', () => {
    expect(['C','Dm','Em7','Fmaj7','G7','Am','Bdim'].map(c=>romanChord(c,'C'))).toEqual(['I','ii','iii7','IVmaj7','V7','vi','vii°']);
    expect(['Am','Bdim','C','Dm','E7','F','G'].map(c=>romanChord(c,'Am'))).toEqual(['i','ii°','III','iv','V7','VI','VII']);
  });
  it('keeps alterations, inversions and enharmonic spellings', () => {
    expect(romanChord('Db','C')).toBe('bII');
    expect(romanChord('E/G#','C')).toBe('III/#5');
    expect(romanChord('F','C#')).toBe('III');
    expect(romanChord('Bm7b5','Am')).toBe('iiø7');
  });
});
