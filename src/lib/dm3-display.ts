import {
  field,
  rehearsalParams,
  type Desk,
  type Parameter,
  type Settings,
  type Strip,
} from "./mixer";

export type Band = { hz: number; gain: number; q: number };
export function displayParameters(
  id: number,
  rehearsal: boolean,
  params: Parameter[],
  values: Settings,
) {
  const practice = rehearsal ? rehearsalParams(id) : [];
  const controls = rehearsal ? practice : params.filter((p) => p.key.startsWith("ch." + id + "."));
  const data = rehearsal
    ? { ...Object.fromEntries(practice.map((p) => [p.key, p.start])), ...values }
    : values;
  const section = (name: RegExp) => controls.filter((p) => name.test(p.label.split(" / ")[0]!));
  const read = (list: Parameter[], match: RegExp, units: RegExp) => {
    const p = list.find(
      (p) => match.test(p.label.split(" / ").at(-1)!) && units.test(p.unit ?? ""),
    );
    if (!p) return;
    const v = data[p.key];
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  };
  const eq = section(/^(?:p?eq|equalizer|ecualizador)\b/i);
  const bands: Band[] = [];
  for (const p of eq) {
    if (
      !/\b(freq(?:uency)?|frecuencia|f)\b/i.test(p.label.split(" / ").at(-1)!) ||
      !/^hz$/i.test(p.unit ?? "")
    )
      continue;
    const root = p.key.slice(0, p.key.lastIndexOf("."));
    const prefix = p.label.match(/(?:banda?|band)\s*\d+/i)?.[0];
    const siblings = eq.filter((x) =>
      prefix ? x.label.includes(prefix) : x.key.slice(0, x.key.lastIndexOf(".")) === root,
    );
    const gain = read(siblings, /\b(gain|ganancia|g)\b/i, /^db$/i);
    const q = read(siblings, /\bq\b/i, /^q?$/i);
    const hz = data[p.key];
    if (
      typeof hz === "number" &&
      hz >= 20 &&
      hz <= 20000 &&
      gain !== undefined &&
      q !== undefined &&
      q > 0
    )
      bands.push({ hz, gain, q });
  }
  const gate = section(/^(gate|puerta|dyn(?:amics)?\s*1)\b/i);
  const comp = section(/^(comp(?:resor|ressor)?|dyn(?:amics)?\s*2)\b/i);
  const hpf = section(/^hpf\b/i),
    delay = section(/^delay\b/i);
  const threshold = (list: Parameter[]) => read(list, /umbral|thresh/i, /^db$/i);
  const group = (list: Parameter[]) => list[0]?.label.split(" / ")[0];
  return {
    bands,
    eq: group(eq),
    gate: group(gate),
    comp: group(comp),
    hpf: group(hpf),
    delay: group(delay),
    gateDb: threshold(gate),
    compDb: threshold(comp),
    ratio: read(comp, /ratio/i, /^(:1)?$/),
    cutoff: read(hpf, /frecuencia|freq/i, /^hz$/i),
    time: read(delay, /tiempo|time/i, /^ms$/i),
  };
}

// Magnitude in dB of cascaded peaking filters for the visual preview.
export function eqResponse(hz: number, bands: Band[]) {
  return bands.reduce((db, { hz: center, gain, q }) => {
    const offset = q * (hz / center - center / hz);
    const a = Math.pow(10, gain / 20);
    return db + 10 * Math.log10((offset * offset + a) / (offset * offset + 1 / a));
  }, 0);
}

export function displayLevels(desk: Desk, c: Strip, practice: boolean) {
  if (!practice) return desk.meters[c.id] ?? [];
  const level = desk.values[field(c.id, desk.mix, "lvl")];
  if (typeof level !== "number" || !desk.values[field(c.id, desk.mix, "on")]) return [];
  return [level, level - 2];
}
