import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DrumTabImportError,
  parseSongsterr,
  parseSongsterrJson,
  scoreToAsciiDrumTab,
  songsterrJsonToDrumTab,
} from "@/lib/tab";
import { DEMO_SONGSTERR } from "@/lib/tab/demo";
import { combineSongLyricsAndDrumTab, splitSongDrumDetails } from "@/lib/drum-tablature";
import { parseDrumTabToMeasures } from "@/lib/drum-notation";

const METADATA_ONLY = {
  song: {
    songId: 585250,
    revisionId: 9719153,
    title: "Hossana",
    artist: "Marco Barrientos",
    tempo: { tempo: { bpm: 72, type: 4 } },
  },
  tracks: [
    { partId: 0, name: "Lead Guitar", instrumentId: 30, isGuitar: true },
    { partId: 3, name: "Drums (retranscribed)", instrumentId: 1024, isDrums: true },
  ],
};

function tabBlocks(tab: string): string[][] {
  return tab
    .split(/\n{2,}/)
    .map((block) => block.split("\n"))
    .filter((lines) => lines.length > 0);
}

describe("tab drum import: Songsterr JSON -> ASCII tab", () => {
  it("convierte la pista de batería del demo en tablatura válida", () => {
    const result = scoreToAsciiDrumTab(parseSongsterr(DEMO_SONGSTERR));

    expect(result.track.name).toBe("Batería");
    expect(result.measureCount).toBe(4);
    expect(result.bpm).toBe(96);
    expect(result.tab).toContain("4/4");
    expect(result.tab).toContain("HH |-x-x-x-x|");
    expect(result.tab).toContain("3/4");
    expect(result.tab).toContain("2/4");

    for (const lines of tabBlocks(result.tab)) {
      const measures = parseDrumTabToMeasures(lines);
      expect(measures).not.toBeNull();
      expect(measures?.[0]?.timeSignature).toBe(
        lines[0] === "3/4" ? "3/4" : lines[0] === "2/4" ? "2/4" : "4/4",
      );
    }
  });

  it("sobrevive el viaje de ida y vuelta por song.lyrics", () => {
    const result = scoreToAsciiDrumTab(parseSongsterr(DEMO_SONGSTERR));
    const packed = combineSongLyricsAndDrumTab("Tono: D\nCuán grande es Dios", result.tab, "", "", result.bpm);

    expect(splitSongDrumDetails(packed)).toEqual({
      chordLyrics: "Tono: D\nCuán grande es Dios",
      drumTab: result.tab,
      drumPdf: "",
      songsterrTabUrl: "",
      drumBpm: result.bpm,
    });
  });

  it("explica que un JSON de metadatos no trae notas", () => {
    const score = parseSongsterr(METADATA_ONLY);
    expect(score.metadataOnly).toBe(true);

    let error: unknown;
    try {
      scoreToAsciiDrumTab(score);
    } catch (cause) {
      error = cause;
    }
    expect(error).toBeInstanceOf(DrumTabImportError);
    expect((error as DrumTabImportError).code).toBe("metadata-only");
    expect((error as Error).message).toMatch(/partsData/);
  });

  it("avisa cuando el archivo no tiene pista de batería", () => {
    const guitarOnly = {
      ...DEMO_SONGSTERR,
      tracksMeta: DEMO_SONGSTERR.tracksMeta.slice(0, 1),
      partsData: DEMO_SONGSTERR.partsData.slice(0, 1),
    };
    const score = parseSongsterr(guitarOnly);

    expect(() => scoreToAsciiDrumTab(score)).toThrowError(/no incluye una pista de batería/);
    try {
      scoreToAsciiDrumTab(score);
    } catch (cause) {
      expect((cause as DrumTabImportError).code).toBe("no-drum-track");
      expect((cause as Error).message).toContain("Guitarra principal");
    }
  });

  it("rechaza JSON inválido con un mensaje claro", () => {
    expect(() => songsterrJsonToDrumTab("{no es json")).toThrowError(/JSON inválido/);
    expect(() => parseSongsterrJson("{}")).toThrowError(/falta "partsData" o "song"/);
  });
});

const REAL_PATH = path.resolve(process.cwd(), "hossana_project/songsterr_585250_all_parts.json");

describe.skipIf(!existsSync(REAL_PATH))("tab drum import: Hossana real", () => {
  const result = songsterrJsonToDrumTab(readFileSync(REAL_PATH, "utf8"));

  it("genera la tablatura de los 200 compases dentro del límite de letras", () => {
    expect(result.measureCount).toBe(200);
    expect(result.noteCount).toBe(1900);
    expect(result.bpm).toBe(146);
    expect(result.tab.length).toBeLessThanOrEqual(20000);
    expect(result.tab).toContain("HH |x-x-x-x-x-x-x-x-|");
    expect(result.summary).toContain("Hossana (Marco Barrientos)");
    expect(result.summary).toContain("Drums");
  });

  it("cada bloque generado se dibuja como pentagrama de batería", () => {
    for (const lines of tabBlocks(result.tab)) {
      expect(parseDrumTabToMeasures(lines)).not.toBeNull();
    }
  });

  it("conserva el compás inicial de 1/8 antes del 4/4", () => {
    const score = parseSongsterrJson(readFileSync(REAL_PATH, "utf8"));
    const drums = score.tracks.find((track) => track.kind === "drums");
    expect(drums?.measures[0]?.signature).toEqual([1, 8]);
    expect(result.omittedMeasures).toBe(0);
    expect(tabBlocks(result.tab)[0]).toEqual(["BD |o-|"]);
    expect(tabBlocks(result.tab)[1]?.[0]).toBe("4/4");
  });
});
