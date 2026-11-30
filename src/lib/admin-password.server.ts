import { createHash, timingSafeEqual } from 'node:crypto';

export function passwordMatches(input: string, expected: string): boolean {
  return timingSafeEqual(createHash('sha256').update(input).digest(), createHash('sha256').update(expected).digest());
}
