// Punto de entrada del módulo de tablaturas.
//
//   import { parseSongsterrJson, getTrack, summarizeScore } from '@/lib/tab';
//
//   const score = parseSongsterrJson(await response.text());
//   const guitar = getTrack(score, 'Lead Guitar');
//   console.log(guitar?.measures[0]?.voices[0]?.beats[1]?.notes[0]?.noteName);

export * from "./types";
export * from "./pitch";
export * from "./rhythm";
export * from "./percussion";
export * from "./normalize";
export * from "./drum-ascii";
