// Tipos del parser de tablaturas Songsterr.
// Todo lo que sale de `parseSongsterr` usa estos tipos ya normalizados: sin
// campos crudos opcionales y sin depender del orden en que vengan en el JSON.

export type TrackKind = "guitar" | "bass" | "drums" | "piano" | "vocal" | "other";
export type AccidentalPreference = "sharp" | "flat";
export type KeyMode = "major" | "minor";

/** Compás como [numerador, denominador]. Ej: [4, 4], [1, 8]. */
export type Signature = [number, number];

export interface NormalizedKeySignature {
  /** Positivo = sostenidos, negativo = bemoles. */
  accidentalCount: number;
  mode: KeyMode;
  /** Texto listo para mostrar, ej. "B minor". */
  display: string;
  /** Ortografía preferida para las notas de esta tonalidad. */
  prefer: AccidentalPreference;
}

export interface NormalizedBendPoint {
  /** Posición dentro del pulso, en porcentaje (0-100). */
  position: number;
  /** Altura del bend en centésimas de semitono (formato Songsterr). */
  tone: number;
}

export interface NormalizedBend {
  tone: number;
  /** `tone / 100`, es decir semitonos. */
  semitones: number;
  linear: boolean;
  points: NormalizedBendPoint[];
}

export interface NormalizedDrum {
  midi: number;
  name: string;
  /** Abreviatura para la rejilla, ej. "BD", "SD", "HH". */
  short: string;
}

export type NoteSlide = "legato" | "downwards" | "upwards" | "shift" | "other";

export interface NormalizedNote {
  kind: "pitched" | "percussion";
  /** Índice de cuerda tal cual viene: 0 = más aguda. En batería es la línea del pentagrama. */
  string: number | null;
  fret: number | null;
  midi: number | null;
  /** Nombre científico, ej. "E2", "C#4". En percusión queda null. */
  noteName: string | null;
  frequency: number | null;
  tie: boolean;
  dead: boolean;
  /** `hp`: hammer-on / pull-off. */
  legato: boolean;
  slide: NoteSlide | null;
  bend: NormalizedBend | null;
  drum: NormalizedDrum | null;
  startSeconds: number;
  durationSeconds: number;
}

export type BeatBeam = "start" | "stop" | "continue";

export interface NormalizedBeat {
  index: number;
  /** 1 redonda, 2 blanca, 4 negra, 8 corchea, 16 semicorchea... */
  type: number;
  /** Fracción de redonda tal cual viene en el JSON, ej. [3, 16]. */
  duration: [number, number] | null;
  /** Duración en negras. [1,4] -> 1, [1,8] -> 0.5, [3,16] -> 0.75. */
  durationBeats: number;
  /** Puntillos: solo informativo; `duration` ya los incluye. */
  dots: number;
  isRest: boolean;
  beam: BeatBeam | null;
  palmMute: boolean;
  velocity: string | null;
  /** Inicio del pulso respecto al compás, en negras. */
  startBeats: number;
  startSeconds: number;
  durationSeconds: number;
  notes: NormalizedNote[];
}

export interface NormalizedVoice {
  index: number;
  isRest: boolean;
  beats: NormalizedBeat[];
}

export interface NormalizedMeasure {
  /** Índice 0-based. */
  index: number;
  /** Número visible 1-based. */
  number: number;
  signature: Signature;
  keySignature: NormalizedKeySignature;
  clef: string | null;
  isRest: boolean;
  /** Inicio respecto al comienzo de la canción, en negras. */
  startBeats: number;
  startSeconds: number;
  durationSeconds: number;
  bpm: number;
  voices: NormalizedVoice[];
}

export interface NormalizedTrack {
  partId: number;
  name: string;
  instrument: string;
  instrumentId: number;
  kind: TrackKind;
  isPercussion: boolean;
  tuningMidi: number[];
  /** Afinación escrita de aguda a grave, ej. ["E4","B3","G3","D3","A2","E2"]. */
  tuningNames: string[];
  stringCount: number;
  fretCount: number | null;
  sourceUrl: string | null;
  measureCount: number;
  noteCount: number;
  measures: NormalizedMeasure[];
}

export interface TempoEvent {
  measureIndex: number;
  /** Desplazamiento dentro del compás, en negras. */
  positionBeats: number;
  /** Posición absoluta desde el inicio, en negras. */
  startBeats: number;
  startSeconds: number;
  bpm: number;
  source: "automation" | "default";
}

export interface TempoSegment {
  startBeats: number;
  startSeconds: number;
  bpm: number;
}

export type ParseWarningCode =
  | "metadata-only"
  | "part-unavailable"
  | "missing-measure"
  | "missing-tuning"
  | "missing-signature"
  | "duration-mismatch"
  | "note-without-position";

export interface ParseWarning {
  code: ParseWarningCode;
  message: string;
  partId: number | null;
  measureIndex: number | null;
}

export interface TrackSummary {
  partId: number;
  name: string;
  instrument: string;
  kind: TrackKind;
  noteCount: number;
  measureCount: number;
  stringCount: number;
  tuning: string[];
}

export interface NormalizedScore {
  format: "songsterr";
  songId: number;
  revisionId: number;
  title: string;
  artist: string;
  author: string | null;
  description: string | null;
  /** BPM nominal de la cabecera (puede diferir del primer cambio de tempo). */
  tempoBpm: number;
  tempoBeatType: number;
  tempoMap: TempoSegment[];
  durationSeconds: number;
  measureCount: number;
  keySignature: NormalizedKeySignature | null;
  tracks: NormalizedTrack[];
  trackSummaries: TrackSummary[];
  warnings: ParseWarning[];
  /** true cuando el JSON solo traía metadatos (sin `partsData`). */
  metadataOnly: boolean;
}

export interface ParseOptions {
  /** BPM a usar si el documento no lo declara. Por defecto 120. */
  defaultBpm?: number;
}
