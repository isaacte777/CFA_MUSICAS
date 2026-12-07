import { describe, expect, it } from 'vitest';
import {
  parseLibraryBackup,
  serializeLibraryBackup,
  type LibraryState,
} from '@/lib/library-data';

describe('local library backups', () => {
  const library: LibraryState = {
    songs: [{
      id: 'song-1',
      name: 'Alabaré',
      source: 'CFA',
      lead: 'Ana',
      note: 'Sol',
      link: 'https://example.com/song',
      lyrics: 'Letra y acordes',
      updatedAt: 123,
    }],
    people: [{ id: 'person-1', name: 'Ana', updatedAt: 124 }],
    roles: [{ id: 'role-1', name: 'Voz', updatedAt: 125 }],
  };

  it('round-trips songs, convocados, and roles', () => {
    expect(parseLibraryBackup(serializeLibraryBackup(library))).toEqual(library);
  });

  it('rejects invalid formats and malformed entries', () => {
    expect(() => parseLibraryBackup('{bad json')).toThrow('JSON válido');
    expect(() => parseLibraryBackup(JSON.stringify({ format: 'other', version: 1 }))).toThrow('compatible');
    const invalidSong = {
      id: 'song-invalid',
      name: '',
      source: 'CFA',
      lead: 'Ana',
      note: 'Sol',
      link: 'https://example.com/song',
      lyrics: 'Letra y acordes',
      updatedAt: 123,
    };
    expect(() => parseLibraryBackup(serializeLibraryBackup({ ...library, songs: [invalidSong] }))).toThrow('inválidos');
  });
});
