// Ritmo y línea de tiempo: fracciones de redonda a negras, compases y mapa de tempo.

import type { Signature, TempoSegment } from "./types";

/** Firma por defecto cuando el compás no declara `signature`. */
export const DEFAULT_SIGNATURE: Signature = [4, 4];

/**
 * Convierte `duration` de Songsterr (fracción de redonda) a negras.
 * [1,4] -> 1 negra; [1,8] -> 0.5; [3,16] -> 0.75 (corchea con puntillo).
 * Ojo: `dots` es solo notación, la fracción ya incluye el puntillo.
 */
export function fractionToBeats(duration: readonly [number, number] | null): number {
  if (!duration) return 0;
  const [numerator, denominator] = duration;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return (numerator / denominator) * 4;
}

/** Duración del compás en negras. [4,4] -> 4; [1,8] -> 0.5; [6,8] -> 3. */
export function measureLengthBeats(signature: Signature): number {
  const [numerator, denominator] = signature;
  if (denominator <= 0) return 4;
  return (numerator * 4) / denominator;
}

export function beatsToSeconds(beats: number, bpm: number): number {
  if (bpm <= 0) return 0;
  return (beats * 60) / bpm;
}

export function secondsToBeats(seconds: number, bpm: number): number {
  return (seconds * bpm) / 60;
}

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

/**
 * Línea de tiempo con cambios de tempo. Todas las posiciones (`beats`) son
 * absolutas desde el inicio de la canción y están en negras.
 */
export class TempoTimeline {
  private readonly list: TempoSegment[];

  constructor(segments: readonly TempoSegment[]) {
    const sorted = [...segments].sort((a, b) => a.startBeats - b.startBeats);
    this.list = sorted.length > 0 ? sorted : [{ startBeats: 0, startSeconds: 0, bpm: 120 }];
  }

  get segments(): TempoSegment[] {
    return this.list.map((segment) => ({ ...segment }));
  }

  bpmAt(beats: number): number {
    return this.segmentAt(beats).bpm;
  }

  secondsAt(beats: number): number {
    const segment = this.segmentAt(beats);
    return segment.startSeconds + ((beats - segment.startBeats) * 60) / segment.bpm;
  }

  beatsAt(seconds: number): number {
    let current = this.list[0];
    for (const segment of this.list) {
      if (segment.startSeconds <= seconds) current = segment;
      else break;
    }
    if (!current) return 0;
    return current.startBeats + ((seconds - current.startSeconds) * current.bpm) / 60;
  }

  private segmentAt(beats: number): TempoSegment {
    let current = this.list[0];
    for (const segment of this.list) {
      if (segment.startBeats <= beats) current = segment;
      else break;
    }
    return current ?? { startBeats: 0, startSeconds: 0, bpm: 120 };
  }
}
