// Convierte la pista de batería de un documento Songsterr (el JSON con
// `partsData`) al formato de tablatura ASCII que ya entiende la app:
//
//   4/4
//   HH |x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|
//   SD |----o-------o---|----o-------o---|
//   BD |o-------o-------|o-------o-------|
//
// Ese texto se guarda dentro de `song.lyrics` (bloque `[[BATERIA]]`), se dibuja
// como pentagrama en la vista de Batería y funciona sin conexión.

import { parseSongsterrJson } from "./normalize";
import { drumForMidi } from "./percussion";
import type { NormalizedMeasure, NormalizedScore, NormalizedTrack, Signature } from "./types";

const LANE_ORDER = ["CC", "HH", "RC", "T1", "T2", "SD", "FT", "BD", "HF"] as const;

type DrumLane = (typeof LANE_ORDER)[number];

/** Notas MIDI (GM) -> fila de la tablatura. */
const LANE_BY_MIDI = new Map<number, DrumLane>([
  [35, "BD"],
  [36, "BD"],
  [37, "SD"],
  [38, "SD"],
  [39, "SD"],
  [40, "SD"],
  [41, "T1"],
  [43, "T1"],
  [42, "HH"],
  [44, "HF"],
  [46, "HH"],
  [45, "T2"],
  [47, "T2"],
  [48, "FT"],
  [50, "FT"],
  [49, "CC"],
  [52, "CC"],
  [55, "CC"],
  [57, "CC"],
  [51, "RC"],
  [53, "RC"],
  [59, "RC"],
  [54, "HH"],
  [56, "HH"],
  [58, "HH"],
  // Bongos, congas y timbales se escriben en la línea de caja.
  [60, "SD"],
  [61, "SD"],
  [62, "SD"],
  [63, "SD"],
  [64, "SD"],
  [65, "SD"],
  [66, "SD"],
  // Agogó, cabasa, maracas, silbatos, güiro, claves, caja china, cuica y triángulo.
  [67, "HH"],
  [68, "HH"],
  [69, "HH"],
  [70, "HH"],
  [71, "HH"],
  [72, "HH"],
  [73, "HH"],
  [74, "HH"],
  [75, "HH"],
  [76, "HH"],
  [77, "HH"],
  [78, "HH"],
  [79, "HH"],
  [80, "HH"],
  [81, "HH"],
]);

const CLOSED_HIT = "x";
const DRUM_HIT = "o";

const TIME_SIGNATURES = new Set(["4/4", "3/4", "6/8", "2/4"]);
const BARS_PER_LINE_OPTIONS = [4, 6, 8, 12, 16] as const;
const DEFAULT_MAX_CHARS = 20000;

export type DrumAsciiResult = {
  /** Tablatura lista para guardar en `song.lyrics`. */
  tab: string;
  /** Compases escritos en la tablatura. */
  measureCount: number;
  /** Compases descartados porque no se pueden representar (menos de 2 pasos). */
  omittedMeasures: number;
  /** Notas de batería encontradas en la pista. */
  noteCount: number;
  /** Tempo real de la pista (respeta `automations.tempo`). */
  bpm: number;
  /** Texto corto para mostrar en la interfaz. */
  summary: string;
  track: NormalizedTrack;
};

export type DrumAsciiErrorCode = "metadata-only" | "no-drum-track" | "no-notes" | "too-long";

export class DrumTabImportError extends Error {
  readonly code: DrumAsciiErrorCode;

  constructor(code: DrumAsciiErrorCode, message: string) {
    super(message);
    this.name = "DrumTabImportError";
    this.code = code;
  }
}

type MeasureHits = {
  signature: Signature;
  header: string | null;
  steps: number;
  hits: Map<string, string>;
};

function signatureKey(signature: Signature): string {
  return `${signature[0]}/${signature[1]}`;
}

/** Cantidad de semicorcheas que entran en un compás. */
function measureSteps(signature: Signature): number {
  return Math.max(1, Math.round((signature[0] * 16) / signature[1]));
}

function laneForMidi(midi: number): DrumLane | null {
  const lane = LANE_BY_MIDI.get(midi);
  if (lane) return lane;
  const short = drumForMidi(midi).short;
  switch (short) {
    case "BD":
      return "BD";
    case "SD":
    case "ST":
    case "CP":
      return "SD";
    case "HH":
    case "OH":
      return "HH";
    case "T1":
      return "T1";
    case "T2":
      return "T2";
    case "T3":
      return "FT";
    case "CR":
    case "CH":
    case "SP":
      return "CC";
    case "RD":
    case "RB":
      return "RC";
    case "FT":
      return "FT";
    default:
      return null;
  }
}

function hitChar(lane: DrumLane, midi: number): string {
  // En la fila del charles, "o" significa abierto.
  if (lane === "HH" && midi === 46) return DRUM_HIT;
  if (lane === "HH" || lane === "HF" || lane === "CC" || lane === "RC") return CLOSED_HIT;
  return DRUM_HIT;
}

function collectMeasureHits(measure: NormalizedMeasure): MeasureHits {
  const steps = measureSteps(measure.signature);
  const hits = new Map<string, string>();

  for (const voice of measure.voices) {
    for (const beat of voice.beats) {
      const step = Math.round(beat.startBeats * 4);
      if (step < 0 || step >= steps) continue;
      for (const note of beat.notes) {
        if (note.midi === null) continue;
        const lane = laneForMidi(note.midi);
        if (!lane) continue;
        const key = `${lane}:${step}`;
        const next = hitChar(lane, note.midi);
        const current = hits.get(key);
        if (!current || (current === CLOSED_HIT && next === DRUM_HIT)) hits.set(key, next);
      }
    }
  }

  return {
    signature: measure.signature,
    header: TIME_SIGNATURES.has(signatureKey(measure.signature))
      ? signatureKey(measure.signature)
      : null,
    steps,
    hits,
  };
}

/** Si no hay semicorcheas fuera del pulso se achica la rejilla para leer mejor. */
function gridFor(hits: Map<string, string>, header: string | null): 4 | 8 | 16 {
  // Los compases con compás no estándar (1/8, 5/4…) se escriben en semicorcheas.
  if (!header) return 16;
  let grid: 4 | 8 | 16 = 4;
  for (const key of hits.keys()) {
    const step = Number(key.split(":")[1]);
    if (step % 2 !== 0) return 16;
    if (step % 4 !== 0) grid = 8;
  }
  return grid;
}

function barLength(measure: MeasureHits, grid: number): number {
  return Math.max(1, Math.round((measure.signature[0] * grid) / measure.signature[1]));
}

function barFor(measure: MeasureHits, lane: DrumLane, grid: number): string {
  const length = barLength(measure, grid);
  let bar = "";
  for (let step = 0; step < length; step += 1) {
    const source = Math.round((step * 16) / grid);
    bar += measure.hits.get(`${lane}:${source}`) ?? "-";
  }
  return bar;
}

function buildChunks(measures: readonly MeasureHits[], barsPerLine: number): MeasureHits[][] {
  const chunks: MeasureHits[][] = [];
  let index = 0;
  while (index < measures.length) {
    const first = measures[index];
    if (!first) break;
    const chunk: MeasureHits[] = [first];
    index += 1;
    while (
      index < measures.length &&
      chunk.length < barsPerLine &&
      signatureKey(measures[index]!.signature) === signatureKey(first.signature)
    ) {
      chunk.push(measures[index]!);
      index += 1;
    }
    chunks.push(chunk);
  }
  return chunks;
}

function renderChunk(chunk: readonly MeasureHits[]): string {
  const first = chunk[0]!;
  const grid = Math.max(...chunk.map((measure) => gridFor(measure.hits, measure.header)));
  const lanes = new Set<DrumLane>();
  for (const measure of chunk) {
    for (const key of measure.hits.keys()) lanes.add(key.split(":")[0] as DrumLane);
  }
  const rows = LANE_ORDER.filter((lane) => lanes.has(lane));
  const lines: string[] = [];
  if (first.header) lines.push(first.header);

  if (rows.length === 0) {
    // Compás en silencio: una fila vacía conserva la cantidad de compases.
    const empty = chunk.map((measure) => "-".repeat(barLength(measure, grid))).join("|");
    lines.push(`BD |${empty}|`);
    return lines.join("\n");
  }

  for (const lane of rows) {
    lines.push(`${lane} |${chunk.map((measure) => barFor(measure, lane, grid)).join("|")}|`);
  }
  return lines.join("\n");
}

function renderTab(measures: readonly MeasureHits[], barsPerLine: number): string {
  return buildChunks(measures, barsPerLine).map(renderChunk).join("\n\n");
}

/** Elige la pista de batería con más notas del documento. */
export function selectDrumTrack(score: NormalizedScore): NormalizedTrack | null {
  const drums = score.tracks.filter((track) => track.isPercussion || track.instrumentId === 1024);
  if (drums.length === 0) return null;
  return [...drums].sort((a, b) => b.noteCount - a.noteCount)[0] ?? null;
}

/** Convierte una pista de percusión normalizada a tablatura ASCII. */
export function trackToAsciiDrumTab(
  track: NormalizedTrack,
  barsPerLine: number = BARS_PER_LINE_OPTIONS[0],
): { tab: string; measureCount: number; omittedMeasures: number } {
  const measures: MeasureHits[] = [];
  let omittedMeasures = 0;
  for (const measure of track.measures) {
    const collected = collectMeasureHits(measure);
    if (collected.steps < 2) {
      omittedMeasures += 1;
      continue;
    }
    measures.push(collected);
  }

  return { tab: renderTab(measures, barsPerLine), measureCount: measures.length, omittedMeasures };
}

function formatSummary(
  score: NormalizedScore,
  track: NormalizedTrack,
  measureCount: number,
  omittedMeasures: number,
  bpm: number,
): string {
  const title = score.title.trim() || "Canción sin título";
  const artist = score.artist.trim();
  const parts = [
    artist ? `${title} (${artist})` : title,
    track.name.trim() || "Pista de batería",
    `${measureCount} compases`,
    `${bpm} BPM`,
  ];
  if (omittedMeasures > 0) {
    parts.push(`${omittedMeasures} compás${omittedMeasures === 1 ? "" : "es"} sin notación`);
  }
  return parts.join(" · ");
}

/**
 * Toma un documento Songsterr ya parseado y devuelve la tablatura de batería.
 * Lanza `DrumTabImportError` cuando el archivo no sirve para este campo.
 */
export function scoreToAsciiDrumTab(
  score: NormalizedScore,
  options: { maxLength?: number } = {},
): DrumAsciiResult {
  if (score.metadataOnly) {
    throw new DrumTabImportError(
      "metadata-only",
      'Este JSON solo trae los datos de la canción (título, artista y lista de pistas), no las notas. Descarga el archivo completo de Songsterr que incluye "partsData" y vuelve a cargarlo.',
    );
  }

  const track = selectDrumTrack(score);
  if (!track) {
    const names = score.tracks.map((item) => item.name).filter(Boolean);
    throw new DrumTabImportError(
      "no-drum-track",
      names.length
        ? `El archivo no incluye una pista de batería. Pistas disponibles: ${names.join(", ")}.`
        : "El archivo no incluye una pista de batería.",
    );
  }

  if (track.noteCount === 0) {
    throw new DrumTabImportError(
      "no-notes",
      `La pista "${track.name}" no tiene notas de batería para convertir.`,
    );
  }

  const bpm = Math.round(track.measures[0]?.bpm ?? score.tempoBpm);
  const maxLength = options.maxLength ?? DEFAULT_MAX_CHARS;
  let result: { tab: string; measureCount: number; omittedMeasures: number } | null = null;

  for (const barsPerLine of BARS_PER_LINE_OPTIONS) {
    const candidate = trackToAsciiDrumTab(track, barsPerLine);
    result = candidate;
    if (candidate.tab.length <= maxLength) break;
  }

  if (!result) {
    throw new DrumTabImportError("no-notes", `La pista "${track.name}" no tiene compases.`);
  }
  if (result.tab.length > maxLength) {
    throw new DrumTabImportError(
      "too-long",
      `La tablatura generada ocupa ${result.tab.length} caracteres y el límite del campo es ${maxLength}. Prueba con una canción más corta o sube el JSON al visor de /tablatura.`,
    );
  }

  return {
    tab: result.tab,
    measureCount: result.measureCount,
    omittedMeasures: result.omittedMeasures,
    noteCount: track.noteCount,
    bpm,
    summary: formatSummary(score, track, result.measureCount, result.omittedMeasures, bpm),
    track,
  };
}

/** Atajo: JSON de Songsterr (texto) -> tablatura de batería. */
export function songsterrJsonToDrumTab(
  json: string,
  options: { maxLength?: number } = {},
): DrumAsciiResult {
  return scoreToAsciiDrumTab(parseSongsterrJson(json), options);
}
