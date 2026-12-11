// Batería: en las pistas de percusión el campo `fret` es la nota MIDI GM y
// `string` es la línea del pentagrama. Este mapa traduce esos números a algo
// legible para la rejilla.

import type { NormalizedDrum } from "./types";

const DRUM_TABLE: readonly NormalizedDrum[] = [
  { midi: 35, name: "Bombo acústico", short: "BD" },
  { midi: 36, name: "Bombo", short: "BD" },
  { midi: 37, name: "Golpe de borde", short: "ST" },
  { midi: 38, name: "Caja", short: "SD" },
  { midi: 39, name: "Palmas", short: "CP" },
  { midi: 40, name: "Caja eléctrica", short: "SD" },
  { midi: 41, name: "Tom de piso grave", short: "T1" },
  { midi: 42, name: "Charles cerrado", short: "HH" },
  { midi: 43, name: "Tom de piso agudo", short: "T1" },
  { midi: 44, name: "Charles con pedal", short: "HH" },
  { midi: 45, name: "Tom grave", short: "T2" },
  { midi: 46, name: "Charles abierto", short: "OH" },
  { midi: 47, name: "Tom medio-grave", short: "T2" },
  { midi: 48, name: "Tom medio-agudo", short: "T3" },
  { midi: 49, name: "Crash 1", short: "CR" },
  { midi: 50, name: "Tom agudo", short: "T3" },
  { midi: 51, name: "Ride 1", short: "RD" },
  { midi: 52, name: "Cymbal china", short: "CH" },
  { midi: 53, name: "Campana del ride", short: "RB" },
  { midi: 54, name: "Pandereta", short: "TA" },
  { midi: 55, name: "Splash", short: "SP" },
  { midi: 56, name: "Cowbell", short: "CB" },
  { midi: 57, name: "Crash 2", short: "CR" },
  { midi: 58, name: "Vibraslap", short: "VS" },
  { midi: 59, name: "Ride 2", short: "RD" },
  { midi: 60, name: "Bongo agudo", short: "BO" },
  { midi: 61, name: "Bongo grave", short: "BO" },
  { midi: 62, name: "Conga aguda apagada", short: "CG" },
  { midi: 63, name: "Conga aguda abierta", short: "CG" },
  { midi: 64, name: "Conga grave", short: "CG" },
  { midi: 65, name: "Timbale agudo", short: "TI" },
  { midi: 66, name: "Timbale grave", short: "TI" },
  { midi: 67, name: "Agogó agudo", short: "AG" },
  { midi: 68, name: "Agogó grave", short: "AG" },
  { midi: 69, name: "Cabasa", short: "CA" },
  { midi: 70, name: "Maracas", short: "MA" },
  { midi: 71, name: "Silbato corto", short: "WH" },
  { midi: 72, name: "Silbato largo", short: "WH" },
  { midi: 73, name: "Güiro corto", short: "GU" },
  { midi: 74, name: "Güiro largo", short: "GU" },
  { midi: 75, name: "Claves", short: "CL" },
  { midi: 76, name: "Caja china aguda", short: "WB" },
  { midi: 77, name: "Caja china grave", short: "WB" },
  { midi: 78, name: "Cuica apagada", short: "CU" },
  { midi: 79, name: "Cuica abierta", short: "CU" },
  { midi: 80, name: "Triángulo apagado", short: "TR" },
  { midi: 81, name: "Triángulo abierto", short: "TR" },
];

const BY_MIDI = new Map<number, NormalizedDrum>(DRUM_TABLE.map((drum) => [drum.midi, drum]));

export function drumForMidi(midi: number): NormalizedDrum {
  const known = BY_MIDI.get(midi);
  if (known) return { ...known };
  return { midi, name: `Percusión ${midi}`, short: "??" };
}

export function isKnownDrum(midi: number): boolean {
  return BY_MIDI.has(midi);
}

export function drumShortNames(): NormalizedDrum[] {
  return DRUM_TABLE.map((drum) => ({ ...drum }));
}
