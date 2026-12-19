export const songCategories = ['praise', 'interlude', 'worship'] as const;
export type SongCategory = (typeof songCategories)[number];

export const songCategoryLabels: Record<SongCategory, string> = {
  praise: 'Alabanza',
  interlude: 'Intermedio',
  worship: 'Adoración',
};

export function songCategory(value: unknown): SongCategory | undefined {
  return songCategories.find(category => category === value);
}

// The existing global catalog has no metadata column. Keep this versioned suffix
// at the persistence boundary, separate from lyrics in the app and in new backups.
const suffix = /\n\[\[CFA_CATEGORY_V1:(praise|interlude|worship)\]\]$/;

export function readCatalogLyrics(stored: string): { lyrics: string; category?: SongCategory } {
  const match = suffix.exec(stored);
  const category = songCategory(match?.[1]);
  return match && category ? { lyrics: stored.slice(0, match.index), category } : { lyrics: stored };
}

export function writeCatalogLyrics(lyrics: string, category?: SongCategory): string {
  const clean = readCatalogLyrics(lyrics).lyrics;
  const stored = category ? `${clean}\n[[CFA_CATEGORY_V1:${category}]]` : clean;
  if (Array.from(stored).length > 20000) {
    throw new Error('La letra y la tablatura son demasiado largas para guardar con esa categoría.');
  }
  return stored;
}

export function ownerCatalogError(message: string): string {
  return message.replace(/\bSuper Admin\b/gi, 'Owner');
}
