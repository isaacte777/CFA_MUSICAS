/** The directory's musical functions are separate from login roles and service assignments. */
export const VOICE_FUNCTION = 'Voces';
export const MAX_ROSTER_FUNCTIONS = 24;
export function rosterFold(value: string) {
  return value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
}

export function rosterFunctionKind(value: string): 'voice' | 'instrument' | 'tech' {
  const name = rosterFold(value);
  if (/^(voz|voces|canto|coros?|vocalista)(\b|$)/.test(name)) return 'voice';
  if (/^(multimedia|sonido|redes|tecnica|proyeccion|luces|iluminacion|transmision|streaming|video|audio)(\b|$)/.test(name)) return 'tech';
  return 'instrument';
}

export function rosterFunctions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const unique = new Map<string, string>();
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const label = item.trim();
    if (!label || label.length > 160 || unique.has(rosterFold(label))) continue;
    unique.set(rosterFold(label), label);
    if (unique.size >= MAX_ROSTER_FUNCTIONS) break;
  }
  return [...unique.values()].sort((a, b) =>
    Number(rosterFunctionKind(b) === 'voice') - Number(rosterFunctionKind(a) === 'voice') ||
    a.localeCompare(b, 'es', { sensitivity: 'base' })
  );
}

const storageKey = (church: string) => `cfa-roster-functions-v1:${church}`;

export function readRosterFunctions(church: string): Map<string, string[]> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey(church)) ?? '[]');
    if (!Array.isArray(value)) return new Map();
    return new Map(value.filter((entry): entry is [string, string[]] =>
      Array.isArray(entry) && typeof entry[0] === 'string' && Array.isArray(entry[1])
    ).map(([id, values]) => [id, rosterFunctions(values)]));
  } catch {
    return new Map();
  }
}

export function writeRosterFunctions(church: string, id: string, functions: string[]) {
  const current = readRosterFunctions(church);
  if (functions.length) current.set(id, rosterFunctions(functions));
  else current.delete(id);
  try { window.localStorage.setItem(storageKey(church), JSON.stringify([...current])); }
  catch { throw new Error('Este navegador no permitió guardar las funciones.'); }
}

export function isMissingRosterFunctionsColumn(error: { code?: string; message?: string } | null) {
  return Boolean(error && ['42703', 'PGRST204'].includes(error.code ?? '') &&
    error.message?.includes('repertoire_functions'));
}
