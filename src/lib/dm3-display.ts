import {
  field,
  rehearsalParams,
  type Desk,
  type Parameter,
  type Settings,
  type Strip,
} from "./mixer";

export type Band = { hz: number; gain: number; q: number };
export type PointControl = Pick<Parameter, "key" | "min" | "max" | "delta"> & { value: number };
export type BandControls = {
  number: number;
  frequency: PointControl;
  gain: PointControl;
  q: PointControl;
};

export function controlValue(control: PointControl, value: number) {
  const { min, max, delta } = control;
  const snapped = delta && delta > 0 ? min + Math.round((value - min) / delta) * delta : value;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(6))));
}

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
  // Bind only complete, unambiguous controls advertised for the selected channel.
  const numeric = (p: Parameter): PointControl | undefined => {
    const value = data[p.key];
    if (
      p.type === "boolean" ||
      p.enums ||
      !Number.isFinite(p.min) ||
      !Number.isFinite(p.max) ||
      p.max <= p.min ||
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < p.min ||
      value > p.max
    )
      return;
    return { ...p, value };
  };
  const matches = (p: Parameter, match: RegExp, units: RegExp) =>
    units.test((p.unit ?? "").trim()) &&
    (match.test(p.label.split(" / ").at(-1)!) || match.test(p.key.split(".").at(-1)!));
  function read(list: Parameter[], match: RegExp, units: RegExp) {
    const found = list.filter((p) => matches(p, match, units));
    return found.length === 1 ? numeric(found[0]!) : undefined;
  }
  const eq = section(/^(?:p?eq|equalizer|ecualizador)\b/i);
  const bands: Band[] = [];
  const bandControls: BandControls[] = [];
  const group = (list: Parameter[]) => list[0]?.label.split(" / ")[0];
  const bandNumber = (p: Parameter) => p.label.match(/\bband(?:a)?\s*(\d+)\b/i)?.[1];
  const parent = (p: Parameter) => p.key.slice(0, p.key.lastIndexOf("."));
  const frequencies = eq
    .filter((p) => matches(p, /\b(freq(?:uency)?|frecuencia|f)\b/i, /^hz$/i))
    .sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true }));
  for (const [index, p] of frequencies.entries()) {
    const number = bandNumber(p);
    const sameBand = (x: Parameter) => parent(x) === parent(p) && number === bandNumber(x);
    if (frequencies.filter(sameBand).length !== 1) continue;
    const siblings = eq.filter(sameBand);
    const frequency = numeric(p);
    const gain = read(siblings, /\b(gain|ganancia|g)\b/i, /^db$/i);
    const q = read(siblings, /\bq\b/i, /^q?$/i);
    if (
      !frequency ||
      frequency.value < 20 ||
      frequency.value > 20000 ||
      !gain ||
      !q ||
      q.value <= 0
    )
      continue;
    bands.push({ hz: frequency.value, gain: gain.value, q: q.value });
    bandControls.push({
      number: number === undefined ? index + 1 : Number(number),
      frequency,
      gain,
      q,
    });
  }
  const gate = section(/^(gate|puerta|dyn(?:amics)?\s*1)\b/i);
  const comp = section(/^(comp(?:resor|ressor)?|dyn(?:amics)?\s*2)\b/i);
  const hpf = section(/^hpf\b/i),
    delay = section(/^delay\b/i);
  return {
    bands,
    bandControls,
    eq: group(eq),
    gate: group(gate),
    comp: group(comp),
    hpf: group(hpf),
    delay: group(delay),
    gateDb: read(gate, /umbral|thresh/i, /^db$/i),
    compDb: read(comp, /umbral|thresh/i, /^db$/i),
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
