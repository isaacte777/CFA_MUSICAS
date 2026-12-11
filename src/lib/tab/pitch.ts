// Conversión entre MIDI, nombres de nota y frecuencia.
// Criterio: MIDI 60 = C4, MIDI 69 = A4 = 440 Hz (notación científica).

import type { AccidentalPreference, KeyMode } from "./types";

const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] as const;
const STEP_NAMES = ["C", "D", "E", "F", "G", "A", "B"] as const;

export const A4_MIDI = 69;
export const A4_FREQUENCY = 440;

export function midiToFrequency(midi: number): number {
  return A4_FREQUENCY * 2 ** ((midi - A4_MIDI) / 12);
}

export function midiToPitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

function pitchClassName(pitchClass: number, prefer: AccidentalPreference): string {
  const names = prefer === "flat" ? FLAT_NAMES : SHARP_NAMES;
  return names[pitchClass] ?? "C";
}

export function midiToNoteName(midi: number, prefer: AccidentalPreference = "sharp"): string {
  const pitchClass = midiToPitchClass(midi);
  const octave = Math.floor(midi / 12) - 1;
  return `${pitchClassName(pitchClass, prefer)}${octave}`;
}

/**
 * Songsterr manda `spn` como [paso, alteración, octava] con C=0 ... B=6.
 * Sirve para conservar la ortografía original (F# en tonalidad de sostenidos,
 * Gb en tonalidad de bemoles). Devuelve null si el valor no es válido.
 */
export function spnToNoteName(value: unknown): string | null {
  if (!Array.isArray(value) || value.length < 3) return null;
  const step = value[0];
  const alteration = value[1];
  const octave = value[2];
  if (typeof step !== "number" || typeof alteration !== "number" || typeof octave !== "number")
    return null;
  const stepIndex = Math.trunc(step);
  const name = STEP_NAMES[stepIndex];
  if (!name || alteration < -2 || alteration > 2) return null;
  const accidental = alteration > 0 ? "#".repeat(alteration) : "b".repeat(-alteration);
  return `${name}${accidental}${Math.trunc(octave)}`;
}

export interface KeySignatureInfo {
  display: string;
  prefer: AccidentalPreference;
}

/** Círculo de quintas: +2 => "B minor" con sostenidos, -3 => "C minor" con bemoles. */
export function keySignatureInfo(accidentalCount: number, mode: KeyMode): KeySignatureInfo {
  const prefer: AccidentalPreference = accidentalCount < 0 ? "flat" : "sharp";
  const majorSemitone = (((accidentalCount * 7) % 12) + 12) % 12;
  const tonicSemitone = mode === "major" ? majorSemitone : (majorSemitone + 9) % 12;
  return { display: `${pitchClassName(tonicSemitone, prefer)} ${mode}`, prefer };
}

/** MIDI de una nota escrita (cuerda + traste). 0 = cuerda más aguda. */
export function midiFromStringAndFret(
  tuningMidi: readonly number[],
  stringIndex: number,
  fret: number,
): number | null {
  const openString = tuningMidi[Math.trunc(stringIndex)];
  if (typeof openString !== "number" || !Number.isFinite(openString)) return null;
  return openString + Math.trunc(fret);
}

export function noteFromStringAndFret(
  tuningMidi: readonly number[],
  stringIndex: number,
  fret: number,
  prefer: AccidentalPreference = "sharp",
): { midi: number; noteName: string; frequency: number } | null {
  const midi = midiFromStringAndFret(tuningMidi, stringIndex, fret);
  if (midi === null) return null;
  return { midi, noteName: midiToNoteName(midi, prefer), frequency: midiToFrequency(midi) };
}
