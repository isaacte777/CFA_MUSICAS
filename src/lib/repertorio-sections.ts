import { type Service } from '@/lib/cfa-data';
import { normalizeSongSearch, songKey } from '@/lib/library-data';

export const repertoireSections = [
  { id: 'praise', label: 'Alabanza' },
  { id: 'interlude', label: 'Intermedio' },
  { id: 'worship', label: 'Adoración' },
] as const;
export type RepertoireSection = (typeof repertoireSections)[number]['id'];
export type RepertoireSectionIndex = ReadonlyMap<string, ReadonlySet<RepertoireSection>>;

function fromHeading(title: string): RepertoireSection | undefined {
  const label = normalizeSongSearch(title.split(/[(:–—-]/, 1)[0] ?? '').replace(/\s+\d+$/, '');
  if (label === 'alabanza' || label === 'alabanzas') return 'praise';
  if (label === 'intermedio' || label === 'intermedios') return 'interlude';
  if (label === 'adoracion' || label === 'adoraciones') return 'worship';
}

/** Read the same authorized, saved lists already used when building the catalog. */
export function indexRepertoireSections(rows: readonly { content: Service; isExample?: boolean }[]): RepertoireSectionIndex {
  const index = new Map<string, Set<RepertoireSection>>();
  for (const row of rows) {
    if (row.isExample) continue;
    for (const section of row.content.sections) {
      const category = fromHeading(section.title);
      if (!category) continue;
      for (const song of section.songs) {
        if (!song.name.trim()) continue;
        const key = songKey(song);
        const prior = index.get(key);
        if (prior) prior.add(category);
        else index.set(key, new Set([category]));
      }
    }
  }
  return index;
}
