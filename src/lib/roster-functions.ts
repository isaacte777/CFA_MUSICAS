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
  try {
    window.localStorage.setItem(storageKey(church), JSON.stringify([...current]));
    const copied = readCopiedRosterIds(church);
    if (copied.delete(id)) window.localStorage.setItem(copiedStorageKey(church), JSON.stringify([...copied]));
  }
  catch { throw new Error('Este navegador no permitió guardar las funciones.'); }
}

export function isMissingRosterFunctionsColumn(error: { code?: string; message?: string } | null) {
  return Boolean(error && ['42703', 'PGRST204'].includes(error.code ?? '') &&
    error.message?.includes('repertoire_functions'));
}

export function planRosterFunctionCopy(
  people: readonly { id: string; name: string; functions?: string[] }[],
  local: ReadonlyMap<string, string[]>,
) {
  const ready: { id: string; name: string; functions: string[] }[] = [];
  const matches: string[] = [];
  let conflicts = 0;
  for (const person of people) {
    const functions = rosterFunctions(local.get(person.id));
    if (!functions.length) continue;
    const shared = rosterFunctions(person.functions);
    if (!shared.length) ready.push({ id: person.id, name: person.name, functions });
    else if (JSON.stringify(shared.map(rosterFold)) === JSON.stringify(functions.map(rosterFold))) matches.push(person.id);
    else conflicts += 1;
  }
  return { ready, matches, conflicts };
}

const copiedStorageKey = (church: string) => `cfa-roster-functions-copied-v1:${church}`;

function readCopiedRosterIds(church: string): Set<string> {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(copiedStorageKey(church)) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}

export function readPendingRosterFunctions(church: string) {
  const copied = readCopiedRosterIds(church);
  return new Map([...readRosterFunctions(church)].filter(([id]) => !copied.has(id)));
}

export function markRosterFunctionsCopied(church: string, ids: string[]) {
  if (!ids.length) return;
  const copied = readCopiedRosterIds(church);
  for (const id of ids) copied.add(id);
  try { window.localStorage.setItem(copiedStorageKey(church), JSON.stringify([...copied])); }
  catch { /* The cloud copy is already confirmed; keeping the original on this device is safe. */ }
}
