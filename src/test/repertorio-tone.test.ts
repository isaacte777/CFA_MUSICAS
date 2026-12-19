import { describe, expect, it } from 'vitest';
import { repertoireTone } from '@/lib/repertorio-tone';
describe('Tono compacto del repertorio', () => {
  it.each([
    ['F# (Fa sostenido)', { key: 'F♯', note: '' }],
    ['Am (La menor)', { key: 'Am', note: '' }],
    ['A (La) Canto en Español', { key: 'A', note: 'Canto en Español' }],
    ['Eb (Mi bemol) · segunda versión', { key: 'E♭', note: 'segunda versión' }],
    ['D/F# (arreglo acústico)', { key: 'D/F♯', note: '(arreglo acústico)' }],
    ['Canto en Español', { key: '', note: 'Canto en Español' }],
    ['', { key: '', note: '' }],
  ])('conserva las indicaciones de %s sin agrandar el tono', (value, expected) => {
    expect(repertoireTone(value)).toEqual(expected);
  });
});
