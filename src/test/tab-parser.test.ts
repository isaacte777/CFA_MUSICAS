import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  TabParseError,
  getTrack,
  midiToFrequency,
  midiToNoteName,
  parseSongsterr,
  parseSongsterrJson,
  spnToNoteName,
  summarizeScore,
} from "@/lib/tab";

const GUITAR_TUNING = [64, 59, 55, 50, 45, 40];

interface FixtureNote {
  string?: number;
  fret?: number;
  rest?: boolean;
  tie?: boolean;
  bend?: { tone: number; points: Array<{ position: number; tone: number }> };
}

interface FixtureBeat {
  duration: [number, number];
  type: number;
  dots?: number;
  rest?: boolean;
  beamStart?: boolean;
  beamStop?: boolean;
  palmMute?: boolean;
  notes: FixtureNote[];
}

interface FixtureMeasure {
  signature: [number, number];
  keySignature: { accidentalCount: number; mode: string; transposeAs: string };
  voices: Array<{ rest?: boolean; beats: FixtureBeat[] }>;
}

interface FixturePartData {
  partId: number;
  instrumentId: number;
  tuning?: number[];
  strings: number;
  frets: number;
  automations?: { tempo: Array<{ bpm: number; measure: number; position: number }> };
  measures: FixtureMeasure[];
}

interface FixturePart {
  partId: number;
  trackName: string;
  instrument: string;
  ok: boolean;
  data: FixturePartData;
}

interface FixtureTrackMeta {
  partId: number;
  name: string;
  instrument: string;
  instrumentId: number;
  tuning: number[] | null;
  isDrums: boolean;
  isBassGuitar: boolean;
  isGuitar: boolean;
  isPiano: boolean;
  isVocalTrack: boolean;
}

interface FixtureDocument {
  songId: number;
  revisionId: number;
  title: string;
  artist: string;
  tempo: { tempo: { bpm: number; type: number; position: number } };
  tracksMeta: FixtureTrackMeta[];
  partsData: FixturePart[];
}

function guitarMeasure(): FixtureMeasure {
  return {
    signature: [4, 4],
    keySignature: { accidentalCount: 2, mode: "minor", transposeAs: "#" },
    voices: [
      {
        beats: [
          { duration: [1, 4], type: 4, notes: [{ string: 1, fret: 0 }] },
          { duration: [1, 4], type: 4, notes: [{ string: 0, fret: 2 }] },
          {
            duration: [3, 16],
            type: 8,
            dots: 1,
            notes: [
              {
                string: 0,
                fret: 14,
                bend: {
                  tone: 50,
                  points: [
                    { position: 0, tone: 0 },
                    { position: 60, tone: 50 },
                  ],
                },
              },
            ],
          },
          { duration: [3, 16], type: 8, dots: 1, notes: [{ string: 2, fret: 2, tie: true }] },
          {
            duration: [1, 8],
            type: 8,
            beamStart: true,
            beamStop: true,
            palmMute: true,
            notes: [{ string: 0, fret: 3 }],
          },
        ],
      },
    ],
  };
}

function drumMeasure(): FixtureMeasure {
  return {
    signature: [4, 4],
    keySignature: { accidentalCount: 2, mode: "minor", transposeAs: "#" },
    voices: [
      {
        beats: [
          { duration: [1, 4], type: 4, notes: [{ fret: 36, string: 3.5 }] },
          { duration: [1, 4], type: 4, notes: [{ fret: 38, string: 3 }] },
          { duration: [1, 2], type: 2, notes: [{ fret: 42, string: -1 }] },
        ],
      },
    ],
  };
}

function buildFixture(): FixtureDocument {
  return {
    songId: 100,
    revisionId: 200,
    title: "Canción",
    artist: "Artista",
    tempo: { tempo: { bpm: 120, type: 4, position: 0 } },
    tracksMeta: [
      {
        partId: 0,
        name: "Guitarra",
        instrument: "Distortion Guitar",
        instrumentId: 30,
        tuning: GUITAR_TUNING,
        isDrums: false,
        isBassGuitar: false,
        isGuitar: true,
        isPiano: false,
        isVocalTrack: false,
      },
      {
        partId: 1,
        name: "Batería",
        instrument: "Drums",
        instrumentId: 1024,
        tuning: null,
        isDrums: true,
        isBassGuitar: false,
        isGuitar: false,
        isPiano: false,
        isVocalTrack: false,
      },
    ],
    partsData: [
      {
        partId: 0,
        trackName: "Guitarra",
        instrument: "Distortion Guitar",
        ok: true,
        data: {
          partId: 0,
          instrumentId: 30,
          tuning: GUITAR_TUNING,
          strings: 6,
          frets: 24,
          automations: { tempo: [{ bpm: 60, measure: 0, position: 0 }] },
          measures: [guitarMeasure()],
        },
      },
      {
        partId: 1,
        trackName: "Batería",
        instrument: "Drums",
        ok: true,
        data: {
          partId: 1,
          instrumentId: 1024,
          strings: 6,
          frets: 0,
          measures: [drumMeasure()],
        },
      },
    ],
  };
}

describe("tab parser: pitch helpers", () => {
  it("convierte MIDI a nombre y frecuencia con A4 = 440 Hz", () => {
    expect(midiToNoteName(60)).toBe("C4");
    expect(midiToNoteName(66, "sharp")).toBe("F#4");
    expect(midiToNoteName(66, "flat")).toBe("Gb4");
    expect(midiToNoteName(40)).toBe("E2");
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(59)).toBeCloseTo(246.9417, 3);
  });

  it("respeta la ortografía que trae el campo spn", () => {
    expect(spnToNoteName([6, 0, 3])).toBe("B3");
    expect(spnToNoteName([3, 1, 4])).toBe("F#4");
    expect(spnToNoteName([0, -1, 4])).toBe("Cb4");
    expect(spnToNoteName("nope")).toBeNull();
  });
});

describe("tab parser: documento completo", () => {
  const score = parseSongsterr(buildFixture());

  it("lee la cabecera y el mapa de tempo", () => {
    expect(score.title).toBe("Canción");
    expect(score.artist).toBe("Artista");
    expect(score.songId).toBe(100);
    expect(score.revisionId).toBe(200);
    expect(score.tempoBpm).toBe(120);
    expect(score.tempoMap).toEqual([{ startBeats: 0, startSeconds: 0, bpm: 60 }]);
    expect(score.durationSeconds).toBeCloseTo(4, 6);
    expect(score.measureCount).toBe(1);
    expect(score.metadataOnly).toBe(false);
  });

  it("lista las pistas con tipo, afinación y conteo de notas", () => {
    expect(score.trackSummaries.map((track) => track.kind)).toEqual(["guitar", "drums"]);
    const guitar = getTrack(score, "guitarra");
    expect(guitar?.tuningNames).toEqual(["E4", "B3", "G3", "D3", "A2", "E2"]);
    expect(guitar?.fretCount).toBe(24);
    expect(guitar?.noteCount).toBe(5);
    expect(guitar?.isPercussion).toBe(false);
  });

  it("traduce (tuning, cuerda, traste) a nota y frecuencia", () => {
    const guitar = getTrack(score, "Guitarra");
    const beat = guitar?.measures[0]?.voices[0]?.beats[1];
    const note = beat?.notes[0];
    expect(note?.string).toBe(0);
    expect(note?.fret).toBe(2);
    expect(note?.midi).toBe(66);
    expect(note?.noteName).toBe("F#4");
    expect(note?.frequency).toBeCloseTo(369.9944, 3);
  });

  it("calcula segundos por pulso respetando el BPM del compás", () => {
    const beats = getTrack(score, "Guitarra")?.measures[0]?.voices[0]?.beats ?? [];
    expect(beats.map((beat) => Number(beat.startSeconds.toFixed(3)))).toEqual([0, 1, 2, 2.75, 3.5]);
    expect(beats.map((beat) => beat.durationBeats)).toEqual([1, 1, 0.75, 0.75, 0.5]);
    expect(beats[4]?.durationSeconds).toBeCloseTo(0.5, 6);
    const measure = getTrack(score, "Guitarra")?.measures[0];
    expect(measure?.bpm).toBe(60);
    expect(measure?.durationSeconds).toBeCloseTo(4, 6);
  });

  it("conserva técnicas y figuras del compás", () => {
    const beats = getTrack(score, "Guitarra")?.measures[0]?.voices[0]?.beats ?? [];
    const bend = beats[2]?.notes[0]?.bend;
    expect(bend?.semitones).toBe(0.5);
    expect(bend?.points.map((point) => point.tone)).toEqual([0, 50]);
    expect(beats[3]?.notes[0]?.tie).toBe(true);
    expect(beats[4]?.palmMute).toBe(true);
    expect(beats[4]?.beam).toBe("start");
    expect(beats[2]?.dots).toBe(1);
    expect(beats[2]?.duration).toEqual([3, 16]);
  });

  it("marca el compás, la métrica y la tonalidad", () => {
    const measure = getTrack(score, "Guitarra")?.measures[0];
    expect(measure?.number).toBe(1);
    expect(measure?.signature).toEqual([4, 4]);
    expect(measure?.keySignature.display).toBe("B minor");
    expect(measure?.isRest).toBe(false);
  });

  it("resuelve la batería con el mapa GM y su línea de pentagrama", () => {
    const drums = getTrack(score, "Batería");
    expect(drums?.kind).toBe("drums");
    expect(drums?.isPercussion).toBe(true);
    const notes = drums?.measures[0]?.voices[0]?.beats.flatMap((beat) => beat.notes) ?? [];
    expect(notes.map((note) => note.drum?.short)).toEqual(["BD", "SD", "HH"]);
    expect(notes.map((note) => note.midi)).toEqual([36, 38, 42]);
    expect(notes[0]?.noteName).toBeNull();
    expect(notes[0]?.string).toBe(3.5);
  });

  it("ignora las notas de silencio y marca los pulsos vacíos como silencio", () => {
    const fixture = buildFixture();
    const part = fixture.partsData[0]!;
    part.data.measures[0]!.voices[0]!.beats.push({
      duration: [1, 4],
      type: 4,
      rest: true,
      notes: [{ rest: true }],
    });
    const parsed = parseSongsterr(fixture);
    const beats = getTrack(parsed, "Guitarra")?.measures[0]?.voices[0]?.beats ?? [];
    expect(beats).toHaveLength(6);
    expect(beats[5]?.isRest).toBe(true);
    expect(beats[5]?.notes).toEqual([]);
  });

  it("genera un resumen legible", () => {
    const summary = summarizeScore(score);
    expect(summary).toContain("Canción — Artista");
    expect(summary).toContain("B minor");
    expect(summary).toContain("0 Guitarra · guitar · 5 notas");
  });
});

describe("tab parser: avisos y errores", () => {
  it("avisa cuando el compás no suma la métrica esperada", () => {
    const fixture = buildFixture();
    const part = fixture.partsData[0]!;
    part.data.measures[0]!.voices[0]!.beats.splice(1);
    const parsed = parseSongsterr(fixture);
    expect(parsed.warnings.some((warning) => warning.code === "duration-mismatch")).toBe(true);
  });

  it("devuelve solo metadatos cuando el JSON no trae partsData", () => {
    const parsed = parseSongsterr({
      extractedAt: "2026-12-10T17:31:52.848Z",
      pageUrl: "https://www.songsterr.com/a/wsa/x",
      song: {
        songId: 585250,
        revisionId: 9719153,
        artist: "Marco Barrientos",
        title: "Hossana",
        author: "Jeyson Rodriguez Ortiz",
        description: "Con piano",
        tempo: { tempo: { bpm: 72, type: 4, position: 0 } },
      },
      tracks: [
        {
          partId: 0,
          name: "Lead Guitar",
          instrument: "Distortion Guitar",
          instrumentId: 30,
          tuning: GUITAR_TUNING,
          isGuitar: true,
        },
      ],
    });
    expect(parsed.metadataOnly).toBe(true);
    expect(parsed.measureCount).toBe(0);
    expect(parsed.tempoBpm).toBe(72);
    expect(parsed.author).toBe("Jeyson Rodriguez Ortiz");
    expect(parsed.tracks).toHaveLength(1);
    expect(parsed.tracks[0]?.measures).toEqual([]);
    expect(parsed.warnings.map((warning) => warning.code)).toContain("metadata-only");
  });

  it("rechaza entradas que no son Songsterr", () => {
    expect(() => parseSongsterr({ hola: 1 })).toThrow(TabParseError);
    try {
      parseSongsterr({ hola: 1 });
    } catch (error) {
      expect((error as TabParseError).code).toBe("unknown-shape");
    }
    expect(() => parseSongsterrJson("{ roto")).toThrow(/JSON inválido/);
  });

  it("marca las pistas sin datos cargados", () => {
    const fixture = buildFixture();
    fixture.partsData[0]!.ok = false;
    const parsed = parseSongsterr(fixture);
    expect(parsed.warnings.some((warning) => warning.code === "part-unavailable")).toBe(true);
  });
});

const REAL_PATH = path.resolve(process.cwd(), "hossana_project/songsterr_585250_all_parts.json");

describe.skipIf(!existsSync(REAL_PATH))("tab parser: Hossana real", () => {
  const score = parseSongsterrJson(readFileSync(REAL_PATH, "utf8"));

  it("lee las 7 pistas y los 200 compases", () => {
    expect(score.title).toBe("Hossana");
    expect(score.artist).toBe("Marco Barrientos");
    expect(score.measureCount).toBe(200);
    expect(score.tracks).toHaveLength(7);
    expect(score.keySignature?.display).toBe("B minor");
    expect(score.tempoMap[0]?.bpm).toBe(146);
  });

  it("respeta los cambios de compás a mitad de la canción", () => {
    const lead = getTrack(score, "Lead Guitar");
    expect(lead?.measures[0]?.signature).toEqual([1, 8]);
    expect(lead?.measures[1]?.signature).toEqual([4, 4]);
    expect(lead?.measures[0]?.durationSeconds).toBeCloseTo(0.2055, 3);
  });

  it("no reporta desajustes rítmicos en un archivo bien formado", () => {
    const mismatches = score.warnings.filter((warning) => warning.code === "duration-mismatch");
    expect(mismatches).toEqual([]);
  });

  it("traduce notas reales con afinación estándar", () => {
    const lead = getTrack(score, "Lead Guitar");
    const notes =
      lead?.measures.flatMap((measure) =>
        measure.voices.flatMap((voice) => voice.beats.flatMap((beat) => beat.notes)),
      ) ?? [];
    expect(notes.length).toBeGreaterThan(500);
    const first = notes[0];
    expect(first?.noteName).toBe("B3");
    expect(first?.midi).toBe(59);
    expect(first?.frequency).toBeCloseTo(246.9417, 3);
  });

  it("clasifica batería, voz y piano", () => {
    const kinds = score.tracks.map((track) => track.kind);
    expect(kinds).toEqual(["guitar", "guitar", "bass", "drums", "vocal", "piano", "piano"]);
    expect(getTrack(score, "Drums")?.measures[0]?.voices[0]?.beats[0]?.notes[0]?.drum?.short).toBe(
      "BD",
    );
    expect(getTrack(score, "Vocals")?.tuningNames[0]).toBe("E4");
  });
});
