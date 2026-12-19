const rootSolfege: Record<string, string> = { A: 'la', B: 'si', C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol' };

/** Keep the original note in the viewer; separate only unambiguous short tones for mobile. */
export function repertoireTone(value: string): { key: string; note: string } {
  const raw = value.trim();
  const match = raw.match(/^([A-G])([#♯b♭]?)(?:(?:maj|min|dim|aug|sus|add|m)?\d{0,2})?(?:\/[A-G][#♯b♭]?)?(?=$|[\s(])/);
  if (!match) return { key: '', note: raw };
  let note = raw.slice(match[0].length).trim();
  const gloss = note.match(/^\(([^)]*)\)/);
  if (gloss) {
    const normalized = gloss[1]!.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    const expected = rootSolfege[match[1]!];
    if (expected && new RegExp(`^${expected}(?:\\s+(?:mayor|menor|sostenido|bemol))*$`).test(normalized)) {
      note = note.slice(gloss[0].length).replace(/^[\s:·–—-]+/, '');
    }
  }
  return { key: match[0].replaceAll('#', '♯').replace(/([A-G])b/g, '$1♭'), note };
}
