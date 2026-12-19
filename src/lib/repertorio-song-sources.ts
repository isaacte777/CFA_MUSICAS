import type { Service, Song } from '@/lib/cfa-data';
import { songKey } from '@/lib/library-data';

export type SongOccurrence = {
  date: string;
  version: string;
  sectionIndex: number;
  songIndex: number;
  section: string;
  song: Song;
};

type ServiceRow = { date: string; updatedAt: string; content: Service; isExample?: boolean };

export function indexSongOccurrences(rows: readonly ServiceRow[]) {
  const index = new Map<string, SongOccurrence[]>();
  for (const row of [...rows].sort((a, b) => b.date.localeCompare(a.date))) {
    if (row.isExample || !row.updatedAt || !row.date) continue;
    row.content.sections.forEach((section, sectionIndex) => {
      section.songs.forEach((song, songIndex) => {
        if (!song.name.trim()) return;
        const item = { date: row.date, version: row.updatedAt, sectionIndex, songIndex, section: section.title, song };
        const key = songKey(song);
        const occurrences = index.get(key);
        if (occurrences) occurrences.push(item);
        else index.set(key, [item]);
      });
    });
  }
  return index;
}

export function updateSongOccurrence(row: ServiceRow | undefined, occurrence: SongOccurrence, replacement: Song | null): Service {
  const target = row?.content.sections[occurrence.sectionIndex]?.songs[occurrence.songIndex];
  if (!row || row.isExample || row.date !== occurrence.date || row.updatedAt !== occurrence.version || !target || songKey(target) !== songKey(occurrence.song)) {
    throw new Error('Esta lista cambió. Volvé a abrirla para ver la versión actual.');
  }
  return {
    ...row.content,
    sections: row.content.sections.map((section, index) => index !== occurrence.sectionIndex ? section : {
      ...section,
      songs: replacement ? section.songs.map((song, i) => i === occurrence.songIndex ? replacement : song)
        : section.songs.filter((_, i) => i !== occurrence.songIndex),
    }),
  };
}
