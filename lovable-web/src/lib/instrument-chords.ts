import { get as getChord } from '@tonaljs/chord';
import { chroma } from '@tonaljs/note';

export const instruments = [
  { value: 'guitar', label: 'Guitarra' },
  { value: 'bass', label: 'Bajo' },
  { value: 'electric', label: 'Guitarra eléctrica' },
  { value: 'piano', label: 'Piano' },
] as const;
export type Instrument = typeof instruments[number]['value'];
export function isInstrument(value: string): value is Instrument {
  return instruments.some(instrument => instrument.value === value);
}
export function instrumentLabel(instrument: Instrument) {
  return instruments.find(item => item.value === instrument)?.label ?? 'Guitarra';
}
export function chordNotes(name: string) {
  const [symbol = '', inversion] = name.trim().split('/');
  const chord = getChord(symbol);
  if (chord.empty || !chord.tonic) return null;
  const root = chroma(chord.tonic);
  const bass = chroma(inversion ?? chord.tonic);
  if (root === undefined || bass === undefined) return null;
  const notes = chord.notes.map(note => ({ name: note, pitch: chroma(note) })).filter((note): note is { name: string; pitch: number } => note.pitch !== undefined);
  return { notes, root, bass, bassName: inversion ?? chord.tonic };
}
// Standard four-string bass, low E to G. Every marker is an individual arpeggio note, not a simultaneous fingering.
export function bassPositions(name: string) {
  const chord = chordNotes(name);
  if (!chord) return null;
  return [4, 9, 2, 7].flatMap((openPitch, string) => Array.from({ length: 13 }, (_, fret) => {
    const pitch = (openPitch + fret) % 12;
    const note = chord.notes.find(item => item.pitch === pitch);
    if (!note && pitch !== chord.bass) return null;
    return { string, fret, pitch, note: note?.name ?? chord.bassName, bass: pitch === chord.bass };
  }).filter((position): position is NonNullable<typeof position> => position !== null));
}
