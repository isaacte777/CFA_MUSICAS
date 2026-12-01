export const musicianKeys = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function scrollPosition(current: number, maximum: number, speed: number, elapsed: number) {
  return Math.min(Math.max(0, maximum), Math.max(0, current) + Math.max(0, speed) * Math.min(Math.max(0, elapsed), 0.1));
}
