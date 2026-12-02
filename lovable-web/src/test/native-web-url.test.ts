import { describe, expect, it } from 'vitest';
// Native packaging tool is intentionally outside the hosted app graph.
import { validateWebUrl } from '../../native-source/configure-web-url.mjs';
describe('Native app shares the permanent web destination', () => {
  it('normalizes a permanent HTTPS root', () => { expect(validateWebUrl('https://musica.example.org')).toBe('https://musica.example.org/'); });
  it('rejects an expiring preview destination', () => { expect(() => validateWebUrl('https://id-preview--c9863672.lovable.app/')).toThrow(); });
  it('rejects insecure and local destinations', () => { expect(() => validateWebUrl('http://musica.example.org/')).toThrow(); expect(() => validateWebUrl('https://localhost/')).toThrow(); });
  it('rejects a page rather than the website root', () => { expect(() => validateWebUrl('https://musica.example.org/playback')).toThrow(); });
});
