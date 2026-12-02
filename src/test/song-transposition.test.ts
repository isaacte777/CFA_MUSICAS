import { describe, expect, it } from 'vitest';
import { chordSegments, isChord, originalKey, parseLyrics, transposeChord, transposeKeyLine } from '@/lib/song-transposition';

describe('Song transposition', () => {
  it('reads the screenshot arrangement with INTRO, repeat marks and dotted chords', () => {
    const lines = parseLyrics('INTRO E F#m C#m A //\n\nESTROFA\nE.          F#m.     C#m.       A\nEres fiel, por siempre lo declararé\nPUENTE\nF#m.       E/G#    A\nSi cuidas de las aves, lo harás de mí');
    expect(lines[0]?.chords.map(chord => chord.text)).toEqual(['E', 'F#m', 'C#m', 'A']);
    expect(lines[0]?.chords[3]?.suffix).toBe(' //');
    expect(lines[2]?.text).toBe('ESTROFA');
    expect(lines[3]?.chords.map(chord => chord.text)).toEqual(['E', 'F#m', 'C#m', 'A']);
    expect(lines[3]?.verse).toBe('Eres fiel, por siempre lo declararé');
    expect(lines[3]?.chords.map(chord => transposeChord(chord.text, 1))).toEqual(['F', 'Gm', 'Dm', 'A#']);
    expect(lines[5]?.chords.map(chord => chord.text)).toEqual(['F#m', 'E/G#', 'A']);
  });
  it('reads bars, comma-separated chords and repetitions without shifting columns', () => {
    const line = parseLyrics('|: C,Am | F;G :| x2')[0];
    expect(line?.chords.map(chord => chord.text)).toEqual(['C', 'Am', 'F', 'G']);
    expect(line?.chords.map(chord => chord.column)).toEqual([3, 5, 10, 12]);
    expect(line?.chords[3]?.suffix).toBe(' :| x2');
  });
  it('anchors ChordPro inline chords to the actual lyric syllables', () => {
    const source = '[C]Eres [G/B]fiel, [Am7]Señor';
    const line = parseLyrics(source)[0];
    expect(line?.verse).toBe('Eres fiel, Señor');
    expect(line?.chords.map(chord => chord.column)).toEqual([0, 5, 11]);
    expect(line?.chords.map(chord => transposeChord(chord.text, 2))).toEqual(['D', 'A/C#', 'Bm7']);
    if (!line) throw new Error('Missing inline line');
    expect(chordSegments(line).map(segment => segment.verse)).toEqual(['Eres ', 'fiel, ', 'Señor']);
    expect(source).toBe('[C]Eres [G/B]fiel, [Am7]Señor');
  });
  it('supports parenthesized inline chords without treating other annotations as chords', () => {
    const line = parseLyrics('Hoy (F#m7)te canto (B7)Señor (bis)')[0];
    expect(line?.verse).toBe('Hoy te canto Señor (bis)');
    expect(line?.chords.map(chord => chord.text)).toEqual(['F#m7', 'B7']);
  });
  it('reads unmarked chords alongside lyrics only with clear musical cues', () => {
    const line = parseLyrics('C Eres fiel G para siempre')[0];
    expect(line?.verse).toBe('Eres fiel para siempre');
    expect(line?.chords).toEqual([{ text: 'C', column: 0 }, { text: 'G', column: 10 }]);
    expect(parseLyrics('Am Hoy te canto')[0]?.verse).toBe('Hoy te canto');
    expect(parseLyrics('A Dios sea la gloria')[0]?.chords).toEqual([]);
    expect(parseLyrics('Somos fieles a Dios')[0]?.chords).toEqual([]);
  });
  it('recognizes extended and altered chords without stripping their parentheses', () => {
    expect(parseLyrics('C7(b9) Dsus2 Eadd9 Fmaj7 G13 Am7b5 Bdim7')[0]?.chords.map(chord => chord.text)).toEqual(['C7(b9)', 'Dsus2', 'Eadd9', 'Fmaj7', 'G13', 'Am7b5', 'Bdim7']);
    expect(transposeChord('C7(b9)/E', 2)).toBe('D7(b9)/F#');
  });
  it('normalizes musical accidentals and pasted spaces only in the display copy', () => {
    const source = 'Key= B♭m\r\nB♭m\tD♭\u00a0F♯\r\nTexto';
    const line = parseLyrics(source)[1];
    expect(originalKey(source)).toBe('Bbm');
    expect(line?.chords.map(chord => chord.text)).toEqual(['Bbm', 'Db', 'F#']);
    expect(line?.chords.map(chord => chord.column)).toEqual([0, 4, 7]);
    expect(transposeKeyLine('Key= B♭m', 2, true)).toBe('Key= Cm');
    expect(source).toContain('\u00a0');
  });
  it('does not swallow section headings or the following inline chord line', () => {
    const lines = parseLyrics('C G\n(CORO)\nF Am\n[C]Cantamos [G]hoy\nA Dios sea la gloria');
    expect(lines[0]?.verse).toBeNull();
    expect(lines[1]?.text).toBe('(CORO)');
    expect(lines[2]?.verse).toBeNull();
    expect(lines[3]?.verse).toBe('Cantamos hoy');
    expect(lines[4]?.chords).toEqual([]);
    expect(parseLyrics('Intro: C G\nESTROFA 2')[0]?.verse).toBeNull();
  });
  it('recognizes every chord after Intro without changing its column', () => {
    const line = parseLyrics('Intro: Bbm  Gb')[0];
    expect(line?.chords).toEqual([{ text: 'Bbm', column: 7 }, { text: 'Gb', column: 12 }]);
    expect(line?.chords.map(c => transposeChord(c.text, 2, true))).toEqual(['Cm', 'Ab']);
  });
  it('recognizes the invisible characters in the published Fue por amor lyrics without moving syllables', () => {
    const lyrics = '\u200BTono:  Db\n\n\u200BBbm       Db\n\u200BFue por amor';
    const line = parseLyrics(lyrics)[2];
    expect(line?.chords.map(c => c.text)).toEqual(['Bbm', 'Db']);
    expect(line?.chords.map(c => c.column)).toEqual([0, 10]);
    expect(line?.verse).toBe('Fue por amor');
    expect(originalKey(lyrics)).toBe('Db');
    expect(transposeKeyLine('\u200BTono:  Db', 2, true)).toBe('Tono:  Eb');
    expect(line?.chords.map(c => transposeChord(c.text, 2, true))).toEqual(['Cm', 'Eb']);
    expect(lyrics).toBe('\u200BTono:  Db\n\n\u200BBbm       Db\n\u200BFue por amor');
  });
  it('moves Db to Eb and Bbm to Cm in two semitones', () => {
    expect(transposeChord('Db', 2)).toBe('Eb');
    expect(transposeChord('Bbm', 2)).toBe('Cm');
  });
  it('transposes slash basses and preserves chord extensions', () => {
    expect(transposeChord('Dbmaj7/Ab', 2, true)).toBe('Ebmaj7/Bb');
    expect(transposeChord('F#m7', -1, false)).toBe('Fm7');
    expect(transposeChord('Gsus4', 1, true)).toBe('Absus4');
  });
  it('returns exactly to the original spelling after a complete octave', () => {
    expect(transposeChord('Db/F', 12)).toBe('Db/F');
    expect(transposeChord('Bbm', 0)).toBe('Bbm');
  });
  it('retains syllable anchors when chord names change length', () => {
    const line = parseLyrics('Bbm      Db\nFue por amor')[0];
    if (!line) throw new Error('Missing chord line');
    expect(line.chords.map(c => c.column)).toEqual([0, 9]);
    expect(chordSegments(line).map(c => c.verse)).toEqual(['Fue por a', 'mor']);
    expect(chordSegments(line)[0]?.width).toBe(9);
  });
  it('recognizes and transposes the declared key', () => {
    expect(originalKey('Tono: Db\nBbm Db\nFue por amor')).toBe('Db');
    expect(transposeKeyLine('Tono: Db', 2, true)).toBe('Tono: Eb');
  });
  it('does not interpret prose or section headings as chords', () => {
    expect(isChord('Amor')).toBe(false);
    expect(parseLyrics('Fue por amor\n[Coro]').every(l => l.chords.length === 0)).toBe(true);
    expect(parseLyrics('  Bbm   Db\n  Fue por amor')[0]?.chords[0]?.column).toBe(2);
  });
});
