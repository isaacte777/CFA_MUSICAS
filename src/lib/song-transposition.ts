import { get as getChord } from '@tonaljs/chord';
import { fromSemitones } from '@tonaljs/interval';
import { chroma, simplify, transpose } from '@tonaljs/note';

export type ChordToken = { text: string; column: number; suffix?: string };
export type LyricsLine = { text: string; chords: ChordToken[]; verse: string | null };
const shape = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/;
const flats = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const sharps = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
// Pasted chord sheets can contain zero-width formatting characters. They have
// no visible column, so remove them only from the display/parser copy.
function visibleText(text: string): string {
  return text.replace(/[\u200B\u200C\u200D\u2060\uFEFF]/g, '').replace(/[\u00a0\u202f]/g, ' ');
}

// Normalize only the parser copy. Tonal remains the authority for chord quality.
function normalizedChord(text: string): string {
  return text.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/−/g, '-').replace(/°/g, 'dim').replace(/Δ/g, 'maj');
}

const sectionPrefix = /^(\s*(?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus)(?:\s+\d+)?\s*(?::|[-–—])?\s+)/i;
const keyPrefix = /^(\s*(?:Tono|Tonalidad|Key)\s*[:=]\s*)/i;
function isHeading(text: string): boolean {
  return /^\s*(?:[\[({]\s*)?(?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus)(?:\s+\d+)?\s*[:\])}]*\s*$/i.test(text) || keyPrefix.test(text);
}

function readChord(raw: string): string | null {
  const normalized = normalizedChord(raw);
  if (isChord(normalized)) return normalized;
  const unpunctuated = normalized.replace(/[.,:]+$/, '');
  if (isChord(unpunctuated)) return unpunctuated;
  if (/^[\[({].*[\])}]$/.test(unpunctuated)) return readChord(unpunctuated.slice(1, -1));
  return null;
}

export function isChord(text: string): boolean {
  const match = shape.exec(normalizedChord(text));
  return Boolean(match && !getChord(`${match[1] ?? ''}${match[2] ?? ''}`).empty);
}

export function transposeChord(text: string, semitones: number, preferFlats = /(?:^[A-G]|\/[A-G])(?:b|♭)/.test(text)): string {
  text = normalizedChord(text);
  const match = shape.exec(text);
  if (!match || !isChord(text) || semitones % 12 === 0) return text;
  const shift = (note: string) => {
    const moved = simplify(transpose(note, fromSemitones(semitones)));
    const pitch = chroma(moved);
    return pitch === undefined ? note : (preferFlats ? flats : sharps)[pitch] ?? note;
  };
  return `${shift(match[1] ?? '')}${match[2] ?? ''}${match[3] ? `/${shift(match[3])}` : ''}`;
}

export function chordTokens(line: string): ChordToken[] {
  // Bar and comma separators have no pitch; keep their original columns.
  let depth = 0;
  const textLine = visibleText(line).replace(sectionPrefix, prefix => ' '.repeat(prefix.length)).split('').map(char => {
    if (char === '(') depth++;
    if (char === ')') depth = Math.max(0, depth - 1);
    return depth === 0 && /[|;,]/.test(char) ? ' ' : char;
  }).join('');
  const tokens = [...textLine.matchAll(/\[[^\]]+\]|[^\s]+/g)];
  const chords: ChordToken[] = [];
  const ends: number[] = [];
  for (const token of tokens) {
    if (/^(?:[|:/()[\]{}]+|[x×]\d+|\d+[x×])$/i.test(token[0])) continue;
    const raw = token[0].replace(/^:+|:+$/g, '');
    const text = readChord(raw);
    if (!text) return [];
    const offset = /^[\[({]/.test(raw) ? 1 : 0;
    chords.push({ text, column: (token.index ?? 0) + token[0].indexOf(raw) + offset });
    ends.push((token.index ?? 0) + token[0].length);
  }
  // Retain rhythm marks, punctuation and repetitions in the displayed chord row.
  chords.forEach((chord, index) => {
    const end = ends[index];
    if (end === undefined) return;
    const next = chords[index + 1]?.column;
    const suffix = visibleText(line).slice(end, next).trimEnd().replace(/[\[({]$/, '').trimEnd();
    if (suffix.trim()) chord.suffix = suffix;
  });
  return chords;
}

/** Explicit inline markers anchor chords to syllables, never to source markup. */
function inlineLyrics(text: string): LyricsLine | null {
  if (isHeading(text)) return null;
  const explicit = [...text.matchAll(/\[([^\]\n]+)\]|\(([^()\n]+)\)/g)].flatMap(marker => {
    const chord = readChord(marker[1] ?? marker[2] ?? '');
    return chord ? [{ index: marker.index ?? 0, length: marker[0].length, chord }] : [];
  });
  // Bare inline chords need a clear musical cue, not Spanish words such as A or E.
  const bare = explicit.length ? [] : [...text.matchAll(/\S+/g)].flatMap(token => {
    const chord = readChord(token[0]);
    const index = token.index ?? 0;
    return chord ? [{ index, length: token[0].length + (text[index + token[0].length] === ' ' ? 1 : 0), chord }] : [];
  });
  const first = bare[0];
  const clearlyInline = bare.some(marker => marker.chord !== 'A' && marker.chord !== 'E') && (first?.index === text.search(/\S/) || bare.some(marker => / {2}$/.test(text.slice(0, marker.index))));
  const markers = explicit.length ? explicit : clearlyInline ? bare : [];
  if (!markers.length) return null;
  let verse = '', cursor = 0;
  const chords: ChordToken[] = [];
  for (const marker of markers) {
    const index = marker.index;
    verse += text.slice(cursor, index);
    chords.push({ text: marker.chord, column: verse.length });
    cursor = index + marker.length;
  }
  verse += text.slice(cursor);
  return { text: '', chords, verse };
}

export function parseLyrics(lyrics: string): LyricsLine[] {
  const lines = visibleText(lyrics).replace(/\r\n?/g, '\n').split('\n').map(line => {
    let expanded = '';
    for (const char of line) expanded += char === '\t' ? ' '.repeat(4 - expanded.length % 4) : char;
    return expanded;
  });
  const result: LyricsLine[] = [];
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i] ?? '';
    const chords = chordTokens(text);
    if (!chords.length) {
      const inline = inlineLyrics(text);
      if (inline) { result.push(inline); continue; }
    }
    const next = lines[i + 1];
    const verse = chords.length && !sectionPrefix.test(text) && next !== undefined && next.trim() && !chordTokens(next).length && !inlineLyrics(next) && !isHeading(next) ? next : null;
    result.push({ text, chords, verse });
    if (verse !== null) i++;
  }
  return result;
}

export function originalKey(lyrics: string, catalogNote = ''): string | null {
  const declared = /^\s*(?:Tono|Tonalidad|Key)\s*[:=]\s*([A-G](?:#|b|♯|♭)?(?:m|maj|min)?)(?=\s|$)/im.exec(visibleText(lyrics))?.[1];
  if (declared && isChord(declared)) return normalizedChord(declared);
  // Use an explicitly recorded catalog tone before the first-chord heuristic.
  const catalog = /^\s*([A-G](?:#|b|♯|♭)?(?:m|maj|min)?)(?=\s*\(|\s*$)/.exec(catalogNote)?.[1];
  if (catalog && isChord(catalog)) return normalizedChord(catalog);
  const first = parseLyrics(lyrics).flatMap(line => line.chords)[0]?.text;
  return first?.match(/^[A-G](?:#|b)?/)?.[0] ?? null;
}

export function transposeKeyLine(line: string, semitones: number, preferFlats: boolean): string {
  return visibleText(line).replace(/^(\s*(?:Tono|Tonalidad|Key)\s*[:=]\s*)([A-G](?:#|b|♯|♭)?(?:m|maj|min)?)(?=\s|$)/i,
    (_, prefix: string, key: string) => `${prefix}${transposeChord(key, semitones, preferFlats)}`);
}

export function chordSegments(line: LyricsLine) {
  return line.chords.map((chord, i) => {
    const end = line.chords[i + 1]?.column;
    const text = (line.verse ?? '').slice(chord.column, end);
    const longest = Math.max(...Array.from({ length: 12 }, (_, n) => transposeChord(chord.text, n).length));
    return { ...chord, verse: text, width: Math.max(text.length, longest + (chord.suffix?.length ?? 0) + 1, end === undefined ? 0 : end - chord.column) };
  });
}
