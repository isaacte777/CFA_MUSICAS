export const musicianKeys = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const capoFrets = Array.from({ length: 12 }, (_, fret) => fret);

export function capoLabel(fret: number): string {
  if (fret === 0) return 'Sin capo';
  return `${fret}.${fret === 1 || fret === 3 ? 'er' : 'º'} traste`;
}

/** A capo raises the sounding pitch, so written chord shapes move down by the same interval. */
export function capoTransposition(semitones: number, capo: number): number {
  return semitones - capo;
}

export function scrollPosition(current: number, maximum: number, speed: number, elapsed: number) {
  return Math.min(Math.max(0, maximum), Math.max(0, current) + Math.max(0, speed) * Math.min(Math.max(0, elapsed), 0.1));
}
