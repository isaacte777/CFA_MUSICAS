// Canción de demostración para el visor de tablaturas.
// Es un documento Songsterr reducido (3 pistas y 4 compases) que ejercita todo
// lo que dibuja el visor: cambio de compás, cambio de tempo, palm mute, bend,
// ligadura, slide, nota muerta, silencio y batería.
//
// Para cargar una tab real se usa el selector de archivos de /tablatura o
// `?url=/ruta/al.json`; este demo solo evita que la página arranque vacía.

type DemoBend = { tone: number; points: Array<{ position: number; tone: number }> };

type DemoNote = {
  string?: number;
  fret?: number;
  rest?: boolean;
  tie?: boolean;
  dead?: boolean;
  hp?: boolean;
  slide?: string;
  bend?: DemoBend;
};

type DemoBeat = {
  duration: [number, number];
  type: number;
  notes: DemoNote[];
  dots?: number;
  rest?: boolean;
  palmMute?: boolean;
  beamStart?: boolean;
  beamStop?: boolean;
};

type DemoMeasure = {
  signature?: [number, number];
  keySignature?: { accidentalCount: number; mode: string; transposeAs: string };
  voices: Array<{ beats: DemoBeat[] }>;
};

const KEY = { accidentalCount: 2, mode: "minor", transposeAs: "#" };

function beat(
  duration: [number, number],
  notes: DemoNote[],
  extra: Partial<DemoBeat> = {},
): DemoBeat {
  return { duration, type: duration[1], notes, ...extra };
}

function bar(beats: DemoBeat[], signature?: [number, number]): DemoMeasure {
  return signature
    ? { signature, keySignature: KEY, voices: [{ beats }] }
    : { keySignature: KEY, voices: [{ beats }] };
}

const GUITAR_MEASURES: DemoMeasure[] = [
  bar(
    [
      beat([1, 4], [{ string: 5, fret: 0 }]),
      beat([1, 4], [{ string: 5, fret: 0 }]),
      beat([1, 4], [{ string: 4, fret: 2 }]),
      beat([1, 4], [{ string: 3, fret: 4 }]),
    ],
    [4, 4],
  ),
  bar([
    beat([1, 8], [{ string: 5, fret: 0 }], { palmMute: true, beamStart: true }),
    beat([1, 8], [{ string: 5, fret: 0 }], { palmMute: true, beamStop: true }),
    beat(
      [1, 4],
      [
        {
          string: 3,
          fret: 9,
          bend: {
            tone: 100,
            points: [
              { position: 0, tone: 0 },
              { position: 50, tone: 100 },
            ],
          },
        },
      ],
    ),
    beat([1, 4], [{ string: 2, fret: 7, tie: true }]),
    beat([1, 4], [{ rest: true }], { rest: true }),
  ]),
  bar(
    [
      beat([1, 8], [{ string: 2, fret: 7, slide: "upwards" }], { beamStart: true }),
      beat([1, 8], [{ string: 2, fret: 9, slide: "upwards" }], { beamStop: true }),
      beat([1, 4], [{ string: 1, fret: 7, dead: true }]),
      beat([1, 4], [{ string: 0, fret: 5 }]),
    ],
    [3, 4],
  ),
  bar([beat([1, 2], [{ rest: true }], { rest: true })], [2, 4]),
];

const BASS_MEASURES: DemoMeasure[] = [
  bar(
    [
      beat([1, 4], [{ string: 3, fret: 0 }]),
      beat([1, 4], [{ string: 3, fret: 0 }]),
      beat([1, 4], [{ string: 3, fret: 0 }]),
      beat([1, 4], [{ string: 3, fret: 0 }]),
    ],
    [4, 4],
  ),
  bar([beat([1, 2], [{ string: 3, fret: 0 }]), beat([1, 2], [{ string: 2, fret: 2 }])]),
  bar(
    [
      beat([1, 4], [{ string: 3, fret: 0 }]),
      beat([1, 4], [{ string: 3, fret: 0 }]),
      beat([1, 4], [{ string: 2, fret: 2 }]),
    ],
    [3, 4],
  ),
  bar([beat([1, 2], [{ rest: true }], { rest: true })], [2, 4]),
];

function drumHit(midi: number, staff: number): DemoNote {
  return { string: staff, fret: midi };
}

const DRUM_MEASURES: DemoMeasure[] = [
  bar(
    [
      beat([1, 8], [drumHit(36, 3.5)], { beamStart: true }),
      beat([1, 8], [drumHit(42, -1)]),
      beat([1, 8], [drumHit(38, 3)]),
      beat([1, 8], [drumHit(42, -1)]),
      beat([1, 8], [drumHit(36, 3.5)]),
      beat([1, 8], [drumHit(42, -1)]),
      beat([1, 8], [drumHit(38, 3)]),
      beat([1, 8], [drumHit(42, -1)], { beamStop: true }),
    ],
    [4, 4],
  ),
  bar([
    beat([1, 4], [drumHit(36, 3.5)]),
    beat([1, 4], [drumHit(38, 3)]),
    beat([1, 4], [drumHit(36, 3.5)]),
    beat([1, 4], [drumHit(38, 3)]),
  ]),
  bar(
    [
      beat([1, 4], [drumHit(36, 3.5)]),
      beat([1, 4], [drumHit(38, 3)]),
      beat([1, 4], [drumHit(42, -1)]),
    ],
    [3, 4],
  ),
  bar([beat([1, 2], [{ rest: true }], { rest: true })], [2, 4]),
];

const TEMPO = {
  tempo: [
    { bpm: 96, measure: 0, position: 0, type: 4, linear: false, visible: true },
    { bpm: 104, measure: 2, position: 0, type: 4, linear: false, visible: true },
  ],
};

export const DEMO_SONGSTERR = {
  songId: 0,
  revisionId: 1,
  title: "Demo de tablatura",
  artist: "CFA Músicas",
  tempo: { tempo: { bpm: 96, type: 4, position: 0 } },
  tracksMeta: [
    {
      partId: 0,
      name: "Guitarra principal",
      instrument: "Distortion Guitar",
      instrumentId: 30,
      tuning: [64, 59, 55, 50, 45, 40],
      isDrums: false,
      isBassGuitar: false,
      isGuitar: true,
      isPiano: false,
      isVocalTrack: false,
    },
    {
      partId: 1,
      name: "Bajo",
      instrument: "Electric Bass (finger)",
      instrumentId: 33,
      tuning: [43, 38, 33, 28],
      isDrums: false,
      isBassGuitar: true,
      isGuitar: false,
      isPiano: false,
      isVocalTrack: false,
    },
    {
      partId: 2,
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
      trackName: "Guitarra principal",
      instrument: "Distortion Guitar",
      ok: true,
      data: {
        partId: 0,
        instrumentId: 30,
        tuning: [64, 59, 55, 50, 45, 40],
        strings: 6,
        frets: 24,
        automations: TEMPO,
        measures: GUITAR_MEASURES,
      },
    },
    {
      partId: 1,
      trackName: "Bajo",
      instrument: "Electric Bass (finger)",
      ok: true,
      data: {
        partId: 1,
        instrumentId: 33,
        tuning: [43, 38, 33, 28],
        strings: 4,
        frets: 24,
        automations: TEMPO,
        measures: BASS_MEASURES,
      },
    },
    {
      partId: 2,
      trackName: "Batería",
      instrument: "Drums",
      ok: true,
      data: {
        partId: 2,
        instrumentId: 1024,
        strings: 6,
        frets: 0,
        automations: TEMPO,
        measures: DRUM_MEASURES,
      },
    },
  ],
};
