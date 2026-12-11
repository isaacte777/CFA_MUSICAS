// Parser / normalizador de tablaturas Songsterr.
//
// Acepta dos formatos que conviven en el proyecto:
//   1. Documento completo: { songId, revisionId, title, artist, tempo, tracksMeta, partsData }
//   2. Documento de metadatos: { song: { songId, revisionId, ... }, tracks: [...] }
// El segundo no trae compases; se devuelve con `metadataOnly: true` para que la
// interfaz pueda mostrar la cabecera sin romperse.

import { drumForMidi } from "./percussion";
import { keySignatureInfo, midiToFrequency, midiToNoteName, spnToNoteName } from "./pitch";
import {
  DEFAULT_SIGNATURE,
  TempoTimeline,
  formatClock,
  fractionToBeats,
  measureLengthBeats,
} from "./rhythm";
import type {
  AccidentalPreference,
  BeatBeam,
  KeyMode,
  NormalizedBeat,
  NormalizedBend,
  NormalizedBendPoint,
  NormalizedKeySignature,
  NormalizedMeasure,
  NormalizedNote,
  NormalizedScore,
  NormalizedTrack,
  NormalizedVoice,
  NoteSlide,
  ParseOptions,
  ParseWarning,
  ParseWarningCode,
  Signature,
  TempoEvent,
  TempoSegment,
  TrackKind,
  TrackSummary,
} from "./types";

export const TAB_PARSER_VERSION = "1.0.0";

export class TabParseError extends Error {
  readonly code: string;
  readonly path: string;

  constructor(code: string, message: string, path = "") {
    super(path ? `${message} (en ${path})` : message);
    this.name = "TabParseError";
    this.code = code;
    this.path = path;
  }
}

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRecord(value: unknown): UnknownRecord | null {
  return isRecord(value) ? value : null;
}

function readArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function readString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function readNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readInteger(value: unknown, fallback: number): number {
  const number = readNumber(value);
  return number === null ? fallback : Math.trunc(number);
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

class WarningCollector {
  readonly items: ParseWarning[] = [];

  add(
    code: ParseWarningCode,
    message: string,
    partId: number | null = null,
    measureIndex: number | null = null,
  ): void {
    this.items.push({ code, message, partId, measureIndex });
  }
}

interface RawPart {
  partId: number;
  name: string;
  instrument: string;
  instrumentId: number;
  tuning: number[];
  url: string | null;
  loaded: boolean;
  data: UnknownRecord | null;
  meta: UnknownRecord | null;
}

interface RawSource {
  songId: number;
  revisionId: number;
  title: string;
  artist: string;
  author: string | null;
  description: string | null;
  tempoBpm: number;
  tempoBeatType: number;
  parts: RawPart[];
  metadataOnly: boolean;
}

interface GridEntry {
  index: number;
  signature: Signature;
  startBeats: number;
  lengthBeats: number;
}

function readSignature(value: unknown, fallback: Signature): Signature {
  if (Array.isArray(value) && value.length >= 2) {
    const numerator = readNumber(value[0]);
    const denominator = readNumber(value[1]);
    if (numerator !== null && denominator !== null && numerator > 0 && denominator > 0) {
      return [Math.trunc(numerator), Math.trunc(denominator)];
    }
  }
  return fallback;
}

function defaultKeySignature(): NormalizedKeySignature {
  const info = keySignatureInfo(0, "major");
  return { accidentalCount: 0, mode: "major", display: info.display, prefer: info.prefer };
}

function readKeySignature(
  value: unknown,
  fallback: NormalizedKeySignature,
): NormalizedKeySignature {
  const record = readRecord(value);
  if (!record) return fallback;
  const accidentalCount = readInteger(record["accidentalCount"], fallback.accidentalCount);
  const mode: KeyMode =
    record["mode"] === "minor" ? "minor" : record["mode"] === "major" ? "major" : fallback.mode;
  const info = keySignatureInfo(accidentalCount, mode);
  return { accidentalCount, mode, display: info.display, prefer: info.prefer };
}

function readDuration(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const numerator = readNumber(value[0]);
  const denominator = readNumber(value[1]);
  if (numerator === null || denominator === null || denominator <= 0) return null;
  return [numerator, denominator];
}

function readTuning(value: unknown): number[] {
  return readArray(value).flatMap((item) => {
    const midi = readNumber(item);
    return midi === null ? [] : [Math.trunc(midi)];
  });
}

function readTempoBpm(value: unknown): number | null {
  const record = readRecord(value);
  if (!record) return null;
  const inner = readRecord(record["tempo"]) ?? record;
  return readNumber(inner["bpm"]);
}

function readSource(input: unknown, options: ParseOptions): RawSource {
  const root = readRecord(input);
  if (!root) throw new TabParseError("invalid-input", "La entrada debe ser un objeto JSON.");

  const defaultBpm = options.defaultBpm ?? 120;
  if (Array.isArray(root["partsData"])) return readFullSource(root, defaultBpm);
  const song = readRecord(root["song"]);
  if (song) return readMetadataSource(root, song, defaultBpm);
  throw new TabParseError("unknown-shape", 'No se reconoce el JSON: falta "partsData" o "song".');
}

function readFullSource(root: UnknownRecord, defaultBpm: number): RawSource {
  const songId = readNumber(root["songId"]);
  if (songId === null) throw new TabParseError("missing-song-id", "Falta el songId.", "songId");

  const tempoBpm = readTempoBpm(root["tempo"]) ?? defaultBpm;
  const tempoRecord = readRecord(root["tempo"]);
  const tempoInner = tempoRecord ? readRecord(tempoRecord["tempo"]) : null;
  const tempoBeatType = readInteger(tempoInner?.["type"], 4);

  const metaById = new Map<number, UnknownRecord>();
  for (const entry of readArray(root["tracksMeta"])) {
    const record = readRecord(entry);
    if (!record) continue;
    const partId = readNumber(record["partId"]);
    if (partId !== null) metaById.set(Math.trunc(partId), record);
  }

  const parts: RawPart[] = [];
  readArray(root["partsData"]).forEach((entry, position) => {
    const record = readRecord(entry);
    if (!record) return;
    const partId = readInteger(record["partId"], position);
    const data = readRecord(record["data"]);
    const meta = metaById.get(partId) ?? null;
    const tuning = readTuning(data ? data["tuning"] : meta?.["tuning"]);
    parts.push({
      partId,
      name: readString(record["trackName"]) ?? readString(meta?.["name"]) ?? `Pista ${partId}`,
      instrument: readString(record["instrument"]) ?? readString(meta?.["instrument"]) ?? "",
      instrumentId: readInteger(data?.["instrumentId"] ?? meta?.["instrumentId"], 0),
      tuning,
      url: readString(record["url"]),
      loaded: record["ok"] !== false && data !== null,
      data,
      meta,
    });
  });

  return {
    songId: Math.trunc(songId),
    revisionId: readInteger(root["revisionId"], 0),
    title: readString(root["title"]) ?? "",
    artist: readString(root["artist"]) ?? "",
    author: null,
    description: null,
    tempoBpm,
    tempoBeatType,
    parts,
    metadataOnly: false,
  };
}

function readMetadataSource(
  root: UnknownRecord,
  song: UnknownRecord,
  defaultBpm: number,
): RawSource {
  const songId = readNumber(song["songId"]);
  if (songId === null)
    throw new TabParseError("missing-song-id", "Falta el songId.", "song.songId");

  const tempoBpm =
    readTempoBpm(song["tempo"]) ?? readTempoBpm(readRecord(root["tempo"])) ?? defaultBpm;
  const tempoInner =
    readRecord(readRecord(song["tempo"])?.["tempo"]) ??
    readRecord(readRecord(root["tempo"])?.["tempo"]);
  const tempoBeatType = readInteger(tempoInner?.["type"], 4);

  const parts = readArray(root["tracks"]).map((entry, position): RawPart => {
    const record = readRecord(entry) ?? {};
    const partId = readInteger(record["partId"], position);
    return {
      partId,
      name: readString(record["name"]) ?? `Pista ${partId}`,
      instrument: readString(record["instrument"]) ?? "",
      instrumentId: readInteger(record["instrumentId"], 0),
      tuning: readTuning(record["tuning"]),
      url: null,
      loaded: false,
      data: null,
      meta: record,
    };
  });

  return {
    songId: Math.trunc(songId),
    revisionId: readInteger(song["revisionId"], 0),
    title: readString(song["title"]) ?? "",
    artist: readString(song["artist"]) ?? "",
    author: readString(song["author"]),
    description: readString(song["description"]),
    tempoBpm,
    tempoBeatType,
    parts,
    metadataOnly: true,
  };
}

function trackKind(meta: UnknownRecord | null, instrumentId: number, name: string): TrackKind {
  if (meta) {
    if (readBoolean(meta["isDrums"])) return "drums";
    if (readBoolean(meta["isBassGuitar"])) return "bass";
    if (readBoolean(meta["isGuitar"])) return "guitar";
    if (readBoolean(meta["isPiano"])) return "piano";
    if (readBoolean(meta["isVocalTrack"])) return "vocal";
  }
  if (instrumentId === 1024) return "drums";
  if (instrumentId >= 0 && instrumentId <= 7) return "piano";
  if (instrumentId >= 24 && instrumentId <= 31) return "guitar";
  if (instrumentId >= 32 && instrumentId <= 39) return "bass";
  if (/voz|vocal|voice|coro|choir|sax|soprano|tenor|alto/i.test(name)) return "vocal";
  return "other";
}

function pickCanonicalMeasures(parts: readonly RawPart[]): unknown[] {
  let best: unknown[] = [];
  for (const part of parts) {
    const measures = part.data ? readArray(part.data["measures"]) : [];
    if (measures.length > best.length) best = measures;
  }
  return best;
}

function buildGrid(measures: readonly unknown[]): GridEntry[] {
  const grid: GridEntry[] = [];
  let signature: Signature = DEFAULT_SIGNATURE;
  let beats = 0;
  measures.forEach((raw, index) => {
    const record = readRecord(raw);
    signature = readSignature(record?.["signature"], signature);
    const lengthBeats = measureLengthBeats(signature);
    grid.push({ index, signature, startBeats: beats, lengthBeats });
    beats += lengthBeats;
  });
  return grid;
}

function beatsForPosition(
  grid: readonly GridEntry[],
  measureIndex: number,
  positionBeats: number,
): number {
  const clampedIndex = Math.min(Math.max(measureIndex, 0), Math.max(grid.length - 1, 0));
  const entry = grid[clampedIndex];
  if (!entry) return 0;
  return entry.startBeats + Math.min(Math.max(positionBeats, 0), entry.lengthBeats);
}

function collectTempoEvents(
  parts: readonly RawPart[],
  grid: readonly GridEntry[],
  defaultBpm: number,
): TempoEvent[] {
  const byStart = new Map<string, TempoEvent>();
  for (const part of parts) {
    if (!part.data) continue;
    const automations = readRecord(part.data["automations"]);
    for (const item of readArray(automations?.["tempo"])) {
      const record = readRecord(item);
      if (!record) continue;
      const bpm = readNumber(record["bpm"]);
      if (bpm === null || bpm <= 0) continue;
      const measureIndex = Math.max(0, readInteger(record["measure"], 0));
      const positionBeats = Math.max(0, readNumber(record["position"]) ?? 0);
      const startBeats = beatsForPosition(grid, measureIndex, positionBeats);
      const key = startBeats.toFixed(4);
      if (byStart.has(key)) continue;
      byStart.set(key, {
        measureIndex,
        positionBeats,
        startBeats,
        startSeconds: 0,
        bpm,
        source: "automation",
      });
    }
  }

  const events = [...byStart.values()].sort((a, b) => a.startBeats - b.startBeats);
  const first = events[0];
  if (!first || first.startBeats > 0) {
    events.unshift({
      measureIndex: 0,
      positionBeats: 0,
      startBeats: 0,
      startSeconds: 0,
      bpm: defaultBpm,
      source: "default",
    });
  }
  return events;
}

function buildTempoSegments(events: readonly TempoEvent[], defaultBpm: number): TempoSegment[] {
  const first = events[0];
  const segments: TempoSegment[] = [
    { startBeats: first?.startBeats ?? 0, startSeconds: 0, bpm: first?.bpm ?? defaultBpm },
  ];
  for (const event of events.slice(1)) {
    const previous = segments[segments.length - 1];
    if (!previous) break;
    const startSeconds =
      previous.startSeconds + ((event.startBeats - previous.startBeats) * 60) / previous.bpm;
    segments.push({ startBeats: event.startBeats, startSeconds, bpm: event.bpm });
  }
  return segments;
}

function readSlide(value: unknown): NoteSlide | null {
  if (typeof value !== "string") return null;
  switch (value) {
    case "legato":
    case "downwards":
    case "upwards":
    case "shift":
      return value;
    default:
      return "other";
  }
}

function readBend(value: unknown): NormalizedBend | null {
  const record = readRecord(value);
  if (!record) return null;
  const tone = readNumber(record["tone"]) ?? 0;
  const points: NormalizedBendPoint[] = readArray(record["points"]).flatMap((point) => {
    const pointRecord = readRecord(point);
    if (!pointRecord) return [];
    return [
      {
        position: readNumber(pointRecord["position"]) ?? 0,
        tone: readNumber(pointRecord["tone"]) ?? 0,
      },
    ];
  });
  return { tone, semitones: tone / 100, linear: readBoolean(record["linear"]), points };
}

function beatBeam(record: UnknownRecord): BeatBeam | null {
  if (readBoolean(record["beamStart"])) return "start";
  if (readBoolean(record["beamStop"])) return "stop";
  return null;
}

function beatDurationBeats(record: UnknownRecord): number {
  const duration = readDuration(record["duration"]);
  if (duration) {
    const beats = fractionToBeats(duration);
    if (beats > 0) return beats;
  }
  const type = readNumber(record["type"]);
  if (type !== null && type > 0) return 4 / type;
  return 0;
}

interface MeasureInput {
  grid: GridEntry;
  record: UnknownRecord;
  signature: Signature;
  keySignature: NormalizedKeySignature;
  timeline: TempoTimeline;
  isPercussion: boolean;
  tuningMidi: number[];
  prefer: AccidentalPreference;
  partId: number;
  partName: string;
  warnings: WarningCollector;
}

interface NoteInput {
  raw: unknown;
  isPercussion: boolean;
  tuningMidi: number[];
  prefer: AccidentalPreference;
  startSeconds: number;
  durationSeconds: number;
  partId: number;
  partName: string;
  measureIndex: number;
  warnings: WarningCollector;
}

function normalizeNote(input: NoteInput): NormalizedNote | null {
  const record = readRecord(input.raw);
  if (!record) return null;
  if (readBoolean(record["rest"])) return null;

  const stringIndex = readNumber(record["string"]);
  const fret = readNumber(record["fret"]);
  const base = {
    tie: readBoolean(record["tie"]),
    dead: readBoolean(record["dead"]),
    legato: readBoolean(record["hp"]),
    slide: readSlide(record["slide"]),
    bend: readBend(record["bend"]),
    startSeconds: input.startSeconds,
    durationSeconds: input.durationSeconds,
  };

  if (input.isPercussion) {
    if (fret === null) return null;
    const midi = Math.trunc(fret);
    return {
      ...base,
      kind: "percussion",
      string: stringIndex,
      fret,
      midi,
      noteName: null,
      frequency: midiToFrequency(midi),
      drum: drumForMidi(midi),
    };
  }

  if (fret === null || stringIndex === null) {
    input.warnings.add(
      "note-without-position",
      `Nota sin cuerda o traste en "${input.partName}".`,
      input.partId,
      input.measureIndex,
    );
    return null;
  }

  const openString = input.tuningMidi[Math.trunc(stringIndex)];
  if (openString === undefined) {
    input.warnings.add(
      "missing-tuning",
      `No hay afinación para la cuerda ${stringIndex} en "${input.partName}".`,
      input.partId,
      input.measureIndex,
    );
    return {
      ...base,
      kind: "pitched",
      string: stringIndex,
      fret,
      midi: null,
      noteName: null,
      frequency: null,
      drum: null,
    };
  }

  const midi = openString + Math.trunc(fret);
  return {
    ...base,
    kind: "pitched",
    string: stringIndex,
    fret,
    midi,
    noteName: spnToNoteName(record["spn"]) ?? midiToNoteName(midi, input.prefer),
    frequency: midiToFrequency(midi),
    drum: null,
  };
}

function createEmptyMeasure(
  grid: GridEntry,
  signature: Signature,
  keySignature: NormalizedKeySignature,
  timeline: TempoTimeline,
): NormalizedMeasure {
  const startSeconds = timeline.secondsAt(grid.startBeats);
  return {
    index: grid.index,
    number: grid.index + 1,
    signature,
    keySignature,
    clef: null,
    isRest: true,
    startBeats: grid.startBeats,
    startSeconds,
    durationSeconds: timeline.secondsAt(grid.startBeats + grid.lengthBeats) - startSeconds,
    bpm: timeline.bpmAt(grid.startBeats),
    voices: [],
  };
}

function normalizeMeasure(input: MeasureInput): NormalizedMeasure {
  const { grid, timeline, warnings } = input;
  const startSeconds = timeline.secondsAt(grid.startBeats);
  const voices: NormalizedVoice[] = [];
  let firstVoiceBeats = 0;

  const rawVoices = readArray(input.record["voices"]);
  rawVoices.forEach((rawVoice, voiceIndex) => {
    const voiceRecord = readRecord(rawVoice);
    const beats: NormalizedBeat[] = [];
    let cursorBeats = 0;

    for (const rawBeat of readArray(voiceRecord?.["beats"])) {
      const beatRecord = readRecord(rawBeat);
      if (!beatRecord) continue;

      const durationBeats = beatDurationBeats(beatRecord);
      const noteStartSeconds = timeline.secondsAt(grid.startBeats + cursorBeats);
      const endSeconds = timeline.secondsAt(grid.startBeats + cursorBeats + durationBeats);
      const noteDurationSeconds = Math.max(0, endSeconds - noteStartSeconds);

      const notes: NormalizedNote[] = [];
      for (const rawNote of readArray(beatRecord["notes"])) {
        const note = normalizeNote({
          raw: rawNote,
          isPercussion: input.isPercussion,
          tuningMidi: input.tuningMidi,
          prefer: input.prefer,
          startSeconds: noteStartSeconds,
          durationSeconds: noteDurationSeconds,
          partId: input.partId,
          partName: input.partName,
          measureIndex: grid.index,
          warnings,
        });
        if (note) notes.push(note);
      }

      beats.push({
        index: beats.length,
        type: readInteger(beatRecord["type"], 0),
        duration: readDuration(beatRecord["duration"]),
        durationBeats,
        dots: readInteger(beatRecord["dots"], 0),
        isRest: readBoolean(beatRecord["rest"]) || notes.length === 0,
        beam: beatBeam(beatRecord),
        palmMute: readBoolean(beatRecord["palmMute"]),
        velocity: readString(beatRecord["velocity"]),
        startBeats: cursorBeats,
        startSeconds: noteStartSeconds,
        durationSeconds: noteDurationSeconds,
        notes,
      });
      cursorBeats += durationBeats;
    }

    if (voiceIndex === 0) firstVoiceBeats = cursorBeats;
    voices.push({
      index: voiceIndex,
      isRest: readBoolean(voiceRecord?.["rest"]) || beats.length === 0,
      beats,
    });
  });

  if (voices.length > 0 && Math.abs(firstVoiceBeats - grid.lengthBeats) > 1e-6) {
    warnings.add(
      "duration-mismatch",
      `El compás ${grid.index + 1} de "${input.partName}" suma ${round(firstVoiceBeats)} negras y se esperaban ${round(grid.lengthBeats)}.`,
      input.partId,
      grid.index,
    );
  }

  const clefRecord = input.record["clef"];
  return {
    index: grid.index,
    number: grid.index + 1,
    signature: input.signature,
    keySignature: input.keySignature,
    clef: typeof clefRecord === "string" ? clefRecord : null,
    isRest: readBoolean(input.record["rest"]) || voices.every((voice) => voice.isRest),
    startBeats: grid.startBeats,
    startSeconds,
    durationSeconds: timeline.secondsAt(grid.startBeats + grid.lengthBeats) - startSeconds,
    bpm: timeline.bpmAt(grid.startBeats),
    voices,
  };
}

interface TrackInput {
  part: RawPart;
  grid: GridEntry[];
  timeline: TempoTimeline;
  prefer: AccidentalPreference;
  warnings: WarningCollector;
}

function normalizeTrack(input: TrackInput): NormalizedTrack {
  const { part, grid, timeline, prefer, warnings } = input;
  const kind = trackKind(part.meta, part.instrumentId, part.name);
  const isPercussion = kind === "drums";

  if (!part.loaded) {
    warnings.add(
      "part-unavailable",
      `La pista "${part.name}" no tiene datos de compases.`,
      part.partId,
    );
  }
  if (!isPercussion && part.tuning.length === 0) {
    warnings.add("missing-tuning", `La pista "${part.name}" no declara afinación.`, part.partId);
  }

  const tuningNames = part.tuning.map((midi) => midiToNoteName(midi, prefer));
  const rawMeasures = part.data ? readArray(part.data["measures"]) : [];
  const measures: NormalizedMeasure[] = [];
  let signature: Signature = DEFAULT_SIGNATURE;
  let keySignature = defaultKeySignature();
  let noteCount = 0;

  for (const entry of grid) {
    const record = readRecord(rawMeasures[entry.index]);
    if (!record) {
      if (part.loaded) {
        warnings.add(
          "missing-measure",
          `Falta el compás ${entry.index + 1} en "${part.name}".`,
          part.partId,
          entry.index,
        );
      }
      measures.push(createEmptyMeasure(entry, signature, keySignature, timeline));
      continue;
    }

    signature = readSignature(record["signature"], signature);
    keySignature = readKeySignature(record["keySignature"], keySignature);

    const measure = normalizeMeasure({
      grid: entry,
      record,
      signature,
      keySignature,
      timeline,
      isPercussion,
      tuningMidi: part.tuning,
      prefer,
      partId: part.partId,
      partName: part.name,
      warnings,
    });

    noteCount += measure.voices.reduce(
      (total, voice) =>
        total + voice.beats.reduce((beatTotal, beat) => beatTotal + beat.notes.length, 0),
      0,
    );
    measures.push(measure);
  }

  return {
    partId: part.partId,
    name: part.name,
    instrument: part.instrument,
    instrumentId: part.instrumentId,
    kind,
    isPercussion,
    tuningMidi: [...part.tuning],
    tuningNames,
    stringCount: readInteger(part.data?.["strings"], part.tuning.length),
    fretCount: part.data ? readNumber(part.data["frets"]) : null,
    sourceUrl: part.url,
    measureCount: measures.length,
    noteCount,
    measures,
  };
}

function scorePreference(parts: readonly RawPart[]): AccidentalPreference {
  for (const part of parts) {
    for (const rawMeasure of readArray(part.data?.["measures"])) {
      const record = readRecord(rawMeasure);
      const keyRecord = readRecord(record?.["keySignature"]);
      if (!keyRecord) continue;
      const accidentalCount = readInteger(keyRecord["accidentalCount"], 0);
      const mode: KeyMode = keyRecord["mode"] === "minor" ? "minor" : "major";
      return keySignatureInfo(accidentalCount, mode).prefer;
    }
  }
  return "sharp";
}

function toSummary(track: NormalizedTrack): TrackSummary {
  return {
    partId: track.partId,
    name: track.name,
    instrument: track.instrument,
    kind: track.kind,
    noteCount: track.noteCount,
    measureCount: track.measureCount,
    stringCount: track.stringCount,
    tuning: [...track.tuningNames],
  };
}

export function parseSongsterr(input: unknown, options: ParseOptions = {}): NormalizedScore {
  const warnings = new WarningCollector();
  const source = readSource(input, options);

  if (source.metadataOnly) {
    warnings.add("metadata-only", "El JSON solo contiene metadatos: no hay compases para dibujar.");
  }

  const grid = buildGrid(pickCanonicalMeasures(source.parts));
  const events = collectTempoEvents(source.parts, grid, source.tempoBpm);
  const segments = buildTempoSegments(events, source.tempoBpm);
  const timeline = new TempoTimeline(segments);
  for (const event of events) event.startSeconds = timeline.secondsAt(event.startBeats);

  const prefer = scorePreference(source.parts);
  const tracks = source.parts
    .map((part) => normalizeTrack({ part, grid, timeline, prefer, warnings }))
    .sort((a, b) => a.partId - b.partId);

  const last = grid[grid.length - 1];
  const durationSeconds = last ? timeline.secondsAt(last.startBeats + last.lengthBeats) : 0;
  const firstTrack = tracks[0];
  const keySignature = firstTrack?.measures[0]?.keySignature ?? null;

  return {
    format: "songsterr",
    songId: source.songId,
    revisionId: source.revisionId,
    title: source.title,
    artist: source.artist,
    author: source.author,
    description: source.description,
    tempoBpm: source.tempoBpm,
    tempoBeatType: source.tempoBeatType,
    tempoMap: segments.map((segment) => ({ ...segment })),
    durationSeconds,
    measureCount: grid.length,
    keySignature,
    tracks,
    trackSummaries: tracks.map(toSummary),
    warnings: warnings.items,
    metadataOnly: source.metadataOnly,
  };
}

export function parseSongsterrJson(json: string, options: ParseOptions = {}): NormalizedScore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "error desconocido";
    throw new TabParseError("invalid-json", `JSON inválido: ${detail}`);
  }
  return parseSongsterr(parsed, options);
}

export function getTrack(
  score: NormalizedScore,
  reference: number | string,
): NormalizedTrack | null {
  if (typeof reference === "number") {
    return score.tracks.find((track) => track.partId === reference) ?? null;
  }
  const needle = reference.trim().toLowerCase();
  if (!needle) return null;
  return (
    score.tracks.find((track) => track.name.toLowerCase() === needle) ??
    score.tracks.find((track) => track.name.toLowerCase().includes(needle)) ??
    null
  );
}

export function summarizeScore(score: NormalizedScore): string {
  const key = score.keySignature ? ` · ${score.keySignature.display}` : "";
  const lines = [
    `${score.title} — ${score.artist} (${score.songId} rev ${score.revisionId})`,
    `${score.tempoBpm} BPM · ${score.measureCount} compases · ${formatClock(score.durationSeconds)}${key}`,
  ];
  for (const track of score.trackSummaries) {
    const tuning = track.tuning.length > 0 ? ` · ${track.tuning.join(" ")}` : "";
    lines.push(`${track.partId} ${track.name} · ${track.kind} · ${track.noteCount} notas${tuning}`);
  }
  return lines.join("\n");
}
