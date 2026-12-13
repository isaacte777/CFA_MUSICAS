export type Strip = { id: number; group: string; number: number; input: boolean };
export type Mix = { id: number; name: string; channel?: number };
export type Value = number | boolean | string;
export type Settings = Record<string, Value>;
export type Parameter = {
  key: string;
  label: string;
  type: string;
  min: number;
  max: number;
  unit?: string;
  delta?: number;
  enums?: { id: number; name: string }[];
};
export type Desk = {
  channels: Strip[];
  mixes: Mix[];
  mix: number;
  admin: boolean;
  values: Settings;
  meters: Record<number, number[]>;
  params: Parameter[];
  armed: boolean;
};
export function field(channel: number, mix: number, control: "lvl" | "pan" | "on") {
  return "ch." + channel + ".levelData." + mix + "." + control;
}
export function stripName(c: Strip, values: Settings) {
  return String(values["ch." + c.id + ".cfg.name"] || c.group + " " + c.number);
}
export const db = (v: number) => (v <= -90 ? "−∞" : (v > 0 ? "+" : "") + v.toFixed(1));
export function dbPosition(v: number) {
  return v <= -60
    ? Math.max(0, (v + 90) / 5)
    : v <= -20
      ? 6 + (v + 60) * 0.75
      : 36 + ((v + 20) * 64) / 30;
}
export function positionDb(v: number) {
  if (v <= 0) return -90;
  return (
    Math.round(
      (v <= 6 ? v * 5 - 90 : v < 36 ? (v - 6) / 0.75 - 60 : ((v - 36) * 30) / 64 - 20) * 10,
    ) / 10 || 0
  );
}

export function rehearsal(admin: boolean): Desk {
  const channels: Strip[] = Array.from({ length: 16 }, (_, id) => ({
    id,
    group: "CH",
    number: id + 1,
    input: true,
  }));
  channels.push(
    { id: 16, group: "ST IN", number: 1, input: true },
    { id: 17, group: "FX RTN", number: 1, input: true },
    { id: 18, group: "FX RTN", number: 2, input: true },
  );
  const mixes: Mix[] = Array.from({ length: admin ? 6 : 1 }, (_, idx) => ({
    id: idx,
    name: "MIX " + (idx + 1),
    channel: 19 + idx,
  }));
  if (admin) {
    mixes.unshift({ id: -1, name: "Principal LR" });
    for (let i = 0; i < 6; i++)
      channels.push({ id: 19 + i, group: "MIX", number: i + 1, input: false });
    for (const group of ["FX", "MTX"]) {
      for (let n = 1; n <= 2; n++) {
        mixes.push({ id: mixes.length - 1, name: group + " " + n, channel: channels.length });
        channels.push({ id: channels.length, group, number: n, input: false });
      }
    }
    channels.push({ id: 29, group: "ST", number: 1, input: false });
  }
  const values: Settings = {};
  const names = [
    "Bombo",
    "Caja",
    "Hi-hat",
    "Toms",
    "Bajo",
    "Guitarra",
    "Teclado L",
    "Teclado R",
    "Voz 1",
    "Voz 2",
    "Voz 3",
    "Voz 4",
    "Pistas L",
    "Pistas R",
    "Click",
    "Guía",
    "Estéreo",
    "Retorno 1",
    "Retorno 2",
  ];
  for (const c of channels) {
    values["ch." + c.id + ".cfg.name"] =
      names[c.id] ?? (c.group === "ST" ? "Máster LR" : c.group + " " + c.number);
    for (const m of mixes) {
      values[field(c.id, m.id, "lvl")] = m.id === -1 ? -6 - ((c.id * 7) % 19) : -30;
      values[field(c.id, m.id, "on")] = c.id < 14 || c.id >= 16;
      values[field(c.id, m.id, "pan")] = 0.5;
    }
  }
  return {
    channels,
    mixes,
    mix: admin ? -1 : 0,
    admin,
    values,
    meters: {},
    params: [],
    armed: true,
  };
}
export function rehearsalParams(id: number) {
  const params: (Parameter & { start: number })[] = [];
  function add(label: string, min: number, max: number, unit: string, start: number, delta = 1) {
    params.push({
      key: "ch." + id + ".practice." + params.length,
      label,
      min,
      max,
      unit,
      type: "float",
      delta,
      start,
    });
  }
  for (const [i, hz] of [100, 450, 2500, 8000].entries()) {
    const prefix = "EQ / Banda " + (i + 1) + " · ";
    add(prefix + "Frecuencia", 20, 20000, "Hz", hz);
    add(prefix + "Ganancia", -15, 15, "dB", 0, 0.5);
    add(prefix + "Q", 0.3, 10, "", 1, 0.1);
  }
  add("HPF / Frecuencia", 20, 600, "Hz", 80);
  for (const group of ["Gate", "Compresor"]) {
    add(group + " / Umbral", -60, 0, "dB", -20);
    add(group + " / Ataque", 0, 120, "ms", 10);
    add(group + " / Liberación", 10, 1000, "ms", 200);
  }
  add("Compresor / Ratio", 1, 20, ":1", 2, 0.5);
  add("Delay / Tiempo", 0, 500, "ms", 0);
  return params;
}
