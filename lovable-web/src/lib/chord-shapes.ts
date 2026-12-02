/**
 * Guitar chord shapes for the interactive chord diagram.
 *
 * Each shape describes a chord the way a chord diagram shows it:
 *   - `frets`:  one entry per string, low E → high E (6 strings).
 *              0 = open string, -1 = muted string, n = fret n.
 *   - `fingers`: finger used on each string (1 = index, 2 = middle,
 *              3 = ring, 4 = pinky, "T" = thumb, 0/null = none).
 *   - `barre`:  optional barre info for the diagram caption.
 *   - `baseFret`: first fret shown in the diagram (1 = open position).
 *
 * These are the common open and barre shapes used in worship / pop
 * chord sheets. The diagram renders them and labels the fingers so the
 * user can see exactly how to position each finger.
 */

import { get as getChord } from '@tonaljs/chord';
import { chroma } from '@tonaljs/note';
import guitarCatalog from '@tombatossals/chords-db/lib/guitar.json';

export type ChordBarre = { fret: number; from: number; to: number };

export type ChordShape = {
  name: string;
  /** 6 entries: low E, A, D, G, B, high E. 0 = open, -1 = muted, n = fret. */
  frets: [number, number, number, number, number, number];
  /** 6 entries: finger per string. 0/null = none, 1-4 = finger, "T" = thumb. */
  fingers: [string | number, string | number, string | number, string | number, string | number, string | number];
  barre?: ChordBarre;
  baseFret?: number;
};

/**
 * Map of chord name → shape. Names use the same notation as the chord
 * sheets: root + quality (m, 7, maj7, min7, sus, add, etc.) and slash
 * chords are listed with their bass note.
 */
export const CHORD_SHAPES: Record<string, ChordShape> = {
  D5: { name: 'D5', frets: [-1, -1, 0, 2, 3, -1], fingers: [0, 0, 0, 1, 3, 0] },
  E5: { name: 'E5', frets: [0, 2, 2, -1, -1, -1], fingers: [0, 1, 3, 0, 0, 0] },
  A5: { name: 'A5', frets: [-1, 0, 2, 2, -1, -1], fingers: [0, 0, 1, 3, 0, 0] },
  // ── Major (open + barre) ──────────────────────────────────────────────
  C:  { name: 'C',  frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  G:  { name: 'G',  frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  D:  { name: 'D',  frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  E:  { name: 'E',  frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  A:  { name: 'A',  frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  F:  { name: 'F',  frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 }, baseFret: 1 },

  // ── Minor ──────────────────────────────────────────────────────────────
  Am: { name: 'Am', frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  Em: { name: 'Em', frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  Dm: { name: 'Dm', frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  Fm: { name: 'Fm', frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 }, baseFret: 1 },
  Bm: { name: 'Bm', frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], barre: { fret: 2, from: 1, to: 5 }, baseFret: 2 },
  Cm: { name: 'Cm', frets: [-1, 3, 5, 5, 4, 3], fingers: [0, 1, 3, 4, 2, 1], barre: { fret: 3, from: 1, to: 5 }, baseFret: 3 },
  Gm: { name: 'Gm', frets: [3, 5, 5, 3, 3, 3], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 3, from: 0, to: 5 }, baseFret: 3 },

  // ── 7th chords ───────────────────────────────────────────────────────────
  C7:  { name: 'C7',  frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0] },
  G7:  { name: 'G7',  frets: [3, 2, 0, 0, 0, 1], fingers: [2, 1, 0, 0, 0, 1] },
  D7:  { name: 'D7',  frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  E7:  { name: 'E7',  frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  A7:  { name: 'A7',  frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 1, 0, 2, 0] },
  B7:  { name: 'B7',  frets: [-1, 2, 1, 2, 0, 2], fingers: [0, 2, 1, 3, 0, 4] },

  // ── Maj7 ───────────────────────────────────────────────────────────────
  Cmaj7: { name: 'Cmaj7', frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0] },
  Fmaj7: { name: 'Fmaj7', frets: [-1, 3, 3, 2, 1, 0], fingers: [0, 3, 4, 2, 1, 0] },
  Gmaj7: { name: 'Gmaj7', frets: [3, 2, 0, 0, 0, 2], fingers: [2, 1, 0, 0, 0, 3] },
  Amaj7: { name: 'Amaj7', frets: [-1, 0, 2, 1, 2, 0], fingers: [0, 0, 3, 1, 4, 0] },
  Dmaj7: { name: 'Dmaj7', frets: [-1, -1, 0, 2, 2, 2], fingers: [0, 0, 0, 1, 2, 3] },
  Emaj7: { name: 'Emaj7', frets: [0, 2, 1, 1, 0, 0], fingers: [0, 3, 1, 2, 0, 0] },

  // ── Min7 ───────────────────────────────────────────────────────────────
  Am7:  { name: 'Am7',  frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0] },
  Em7:  { name: 'Em7',  frets: [0, 2, 2, 0, 3, 0], fingers: [0, 2, 3, 0, 4, 0] },
  Dm7:  { name: 'Dm7',  frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], barre: { fret: 1, from: 4, to: 5 } },
  Bm7:  { name: 'Bm7',  frets: [-1, 2, 4, 2, 3, 2], fingers: [0, 1, 3, 1, 2, 1], barre: { fret: 2, from: 1, to: 5 }, baseFret: 2 },
  Fm7:  { name: 'Fm7', frets: [1, 3, 1, 1, 1, 1], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 }, baseFret: 1 },
  Cm7:  { name: 'Cm7', frets: [-1, 3, 5, 3, 4, 3], fingers: [0, 1, 3, 1, 2, 1], barre: { fret: 3, from: 1, to: 5 }, baseFret: 3 },
  Gm7:  { name: 'Gm7', frets: [3, 5, 3, 3, 3, 3], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 3, from: 0, to: 5 }, baseFret: 3 },

  // ── Sus / add variants ─────────────────────────────────────────────────
  Csus4:  { name: 'Csus4',  frets: [-1, 3, 3, 0, 1, 1], fingers: [0, 3, 4, 0, 1, 1], barre: { fret: 1, from: 4, to: 5 } },
  Csus2:  { name: 'Csus2',  frets: [-1, 3, 0, 0, 1, 3], fingers: [0, 3, 0, 0, 1, 4] },
  Dsus4:  { name: 'Dsus4',  frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3] },
  Dsus2:  { name: 'Dsus2',  frets: [-1, -1, 0, 2, 3, 0], fingers: [0, 0, 0, 1, 2, 0] },
  Esus4:  { name: 'Esus4',  frets: [0, 2, 2, 2, 0, 0], fingers: [0, 1, 2, 3, 0, 0] },
  Asus4:  { name: 'Asus4',  frets: [-1, 0, 2, 2, 3, 0], fingers: [0, 0, 1, 2, 3, 0] },
  Asus2:  { name: 'Asus2',  frets: [-1, 0, 2, 2, 0, 0], fingers: [0, 0, 1, 2, 0, 0] },
  Gsus4:  { name: 'Gsus4',  frets: [3, 3, 0, 0, 1, 3], fingers: [2, 3, 0, 0, 1, 4] },
  Gsus2:  { name: 'Gsus2',  frets: [3, 0, 0, 2, 3, 3], fingers: [2, 0, 0, 1, 3, 4] },
  Cadd9:  { name: 'Cadd9',  frets: [-1, 3, 2, 0, 3, 0], fingers: [0, 3, 2, 0, 4, 0] },
  Gadd9:  { name: 'Gadd9',  frets: [3, 0, 0, 2, 0, 3], fingers: [2, 0, 0, 1, 0, 3] },
  Dadd9:  { name: 'Dadd9',  frets: [-1, 5, 4, 2, 3, 0], fingers: [0, 4, 3, 1, 2, 0], baseFret: 2 },
  Aadd9:  { name: 'Aadd9',  frets: [-1, 0, 2, 4, 2, 0], fingers: [0, 0, 1, 3, 2, 0] },

  // ── Slash chords (base shape + bass note) ─────────────────────────────
  'C/G':   { name: 'C/G',  frets: [3, 3, 2, 0, 1, 0], fingers: [3, 4, 2, 0, 1, 0] },
  'D/F#':  { name: 'D/F#', frets: [2, -1, 0, 2, 3, 2], fingers: ['T', 0, 0, 1, 3, 2] },
  'G/B':   { name: 'G/B',  frets: [-1, 2, 0, 0, 0, 3], fingers: [0, 1, 0, 0, 0, 3] },
  'A/C#':  { name: 'A/C#', frets: [-1, 4, 2, 2, 2, 0], fingers: [0, 2, 1, 3, 4, 0], baseFret: 2 },
  'E/G#':  { name: 'E/G#', frets: [4, 2, 2, 1, 0, 0], fingers: [4, 2, 3, 1, 0, 0], baseFret: 1 },
  'F/A':   { name: 'F/A',  frets: [-1, 0, 3, 2, 1, 1], fingers: [0, 0, 3, 2, 1, 1], barre: { fret: 1, from: 4, to: 5 }, baseFret: 1 },
  'Em/G':  { name: 'Em/G', frets: [3, 2, 2, 0, 0, 0], fingers: [3, 1, 2, 0, 0, 0] },
};

/**
 * Movable barre templates keyed by quality. Each template is the shape with
 * the root on the low-E string (string 0) at fret 1. When a transposed chord
 * is not in the explicit library, the matching template is shifted so the
 * root sits at the fret that produces it on the low-E string.
 */
export const BARRE_TEMPLATES: Record<string, { frets: ChordShape['frets']; fingers: ChordShape['fingers']; barre?: ChordBarre }> = {
  '5': { frets: [1, 3, 3, -1, -1, -1], fingers: [1, 3, 4, 0, 0, 0] },
  maj:  { frets: [1, 3, 3, 2, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
  min:  { frets: [1, 3, 3, 1, 1, 1], fingers: [1, 3, 4, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
  '7':  { frets: [1, 3, 1, 2, 1, 1], fingers: [1, 3, 1, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
  maj7: { frets: [1, 3, 2, 2, 1, 1], fingers: [1, 3, 2, 4, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
  min7: { frets: [1, 3, 1, 1, 1, 1], fingers: [1, 3, 1, 1, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
  sus4: { frets: [1, 3, 3, 3, 1, 1], fingers: [1, 3, 4, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
  sus2: { frets: [1, 3, 5, 5, 1, 1], fingers: [1, 2, 4, 4, 1, 1], barre: { fret: 1, from: 0, to: 5 } },
};

/** Chromatic value (0–11) of each note name, C = 0. */
const NOTE_SEMITONE: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

/**
 * Resolve a chord name (e.g. "Am", "F#m7", "C/G") to a chord shape.
 * Returns null when the shape is not available. For transposed chords that
 * have no explicit entry, a movable barre shape is derived from the root.
 */
export function getChordShape(name: string): ChordShape | null {
  const clean = name.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/°/g, 'dim').replace(/Δ/g, 'maj');
  if (CHORD_SHAPES[clean]) return CHORD_SHAPES[clean];

  // Unknown inversions must not silently display the root-position bass.
  if (clean.includes('/')) return catalogShape(clean);
  const root = rootOf(clean);
  if (!root) return null;

  const quality = qualityOf(clean);
  const template = BARRE_TEMPLATES[quality];
  if (template) {
    return applyBarreTemplate(template, root, clean);
  }
  return catalogShape(clean);
}

const tuning = [40, 45, 50, 55, 59, 64];
const catalog = Object.values(guitarCatalog.chords).flat();
const catalogAliases: Record<string, string> = { major: '', minor: 'm', '69': '6add9', m69: 'm6add9', mmaj7: 'mMaj7', mmaj9: 'mMaj9', mmaj11: 'mMaj11' };

/** Only accept published fingerings whose sounding notes match Tonal and the requested bass. */
function catalogShape(name: string): ChordShape | null {
  const [symbol = '', inversion] = name.split('/');
  const chord = getChord(symbol);
  const root = chord.tonic ? chroma(chord.tonic) : undefined;
  const bass = chroma(inversion ?? chord.tonic ?? '');
  if (chord.empty || root === undefined || bass === undefined) return null;
  const pitches = chord.notes.map(note => chroma(note));
  const optionalFifth = chord.intervals.indexOf('5P');
  for (const entry of catalog) {
    const entrySymbol = `${entry.key}${catalogAliases[entry.suffix] ?? entry.suffix}`;
    const [entryBase = ''] = entrySymbol.split('/');
    const reference = getChord(entryBase);
    if (reference.empty || !reference.tonic || chroma(reference.tonic) !== root || reference.chroma !== chord.chroma) continue;
    for (const position of entry.positions) {
      if (position.frets.length !== 6 || position.fingers.length !== 6) continue;
      // The catalog's positive fret numbers are relative to baseFret, not absolute.
      const frets = position.frets.map(fret => fret > 0 ? fret + position.baseFret - 1 : fret) as ChordShape['frets'];
      const sounded = frets.flatMap((fret, index) => {
        const open = tuning[index];
        return fret < 0 || open === undefined ? [] : [open + fret];
      });
      if (!sounded.length || Math.min(...sounded) % 12 !== bass) continue;
      const actual = new Set(sounded.map(note => note % 12));
      if ([...actual].some(pitch => !pitches.includes(pitch) && pitch !== bass)) continue;
      if (pitches.some((pitch, index) => pitch === undefined || (!actual.has(pitch) && index !== optionalFifth))) continue;
      const positive = frets.filter(fret => fret > 0);
      if (Math.max(...positive) - Math.min(...positive) > 4) continue;
      const fingers = position.fingers as ChordShape['fingers'];
      const shape: ChordShape = { name, frets, fingers, baseFret: Math.min(...positive, position.baseFret) };
      const relativeBarre = position.barres[0];
      if (relativeBarre !== undefined) {
        const fret = relativeBarre + position.baseFret - 1;
        const strings = frets.flatMap((value, index) => value === fret && fingers[index] === 1 ? [index] : []);
        if (strings.length > 1) shape.barre = { fret, from: Math.min(...strings), to: Math.max(...strings) };
      }
      return shape;
    }
  }
  return null;
}

/** Extract the root note (letter + accidental) from a chord name. */
export function rootOf(name: string): string | null {
  const match = /^([A-G])(#|b)?/.exec(name);
  if (!match) return null;
  return match[2] ? `${match[1]}${match[2]}` : match[1] ?? null;
}

/** Extract the quality part of a chord name (after the root, before any slash). */
function qualityOf(name: string): string {
  const root = rootOf(name);
  if (!root) return '';
  let quality = name.slice(root.length).replace(/\/.*$/, '');
  // Normalise common short forms to the template keys.
  if (quality === 'm') quality = 'min';
  if (quality === 'm7') quality = 'min7';
  if (quality === '') quality = 'maj';
  return quality;
}

/**
 * Apply a movable barre template to a concrete root note. The template is
 * expressed with the root on the low-E string at fret 1; every fret is
 * shifted so the root sits at the fret that produces it on the low-E string.
 */
function applyBarreTemplate(
  template: { frets: ChordShape['frets']; fingers: ChordShape['fingers']; barre?: ChordBarre },
  root: string,
  displayName: string,
): ChordShape {
  // Low-E string is open E (semitone 4). Fret that produces the root.
  const rootSemitone = NOTE_SEMITONE[root] ?? 0;
  const rootFret = ((rootSemitone - 4 + 12) % 12) || 12;
  const shift = rootFret - 1;
  const frets = template.frets.map((f) => (f <= 0 ? f : f + shift)) as ChordShape['frets'];
  const highest = Math.max(...frets.filter((f) => f > 0));
  const shape: ChordShape = {
    name: displayName,
    frets,
    fingers: template.fingers,
    baseFret: Math.max(1, Math.min(rootFret, highest)),
  };
  if (template.barre) shape.barre = { ...template.barre, fret: template.barre.fret + shift };
  return shape;
}
