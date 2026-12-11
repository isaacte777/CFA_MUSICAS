import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseSongsterrPageUrl, SONGSTERR_EXPORT_SCRIPT } from "@/lib/songsterr-browser-import";
import { importSongsterrTabFromClipboard } from "@/lib/songsterr-tab-storage";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Songsterr browser import", () => {
  it.each([
    "https://www.songsterr.com/a/wsa/christine-dclario-danzando-en-cada-temporada-drum-tab-s892564",
    "https://www.songsterr.com/a/wsa/montesanto-como-david-tab-s3318187t3/r4354312",
  ])("accepts Songsterr song links: %s", (sourceUrl) => {
    expect(parseSongsterrPageUrl(sourceUrl).href).toBe(sourceUrl);
  });

  it("rejects links outside Songsterr", () => {
    expect(() => parseSongsterrPageUrl("https://example.com/a/wsa/song")).toThrow(
      "Pega el enlace de una canción de Songsterr.",
    );
  });

  it("explains that the browser script must run before importing an empty clipboard", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { readText: async () => "" },
    });

    await expect(importSongsterrTabFromClipboard()).rejects.toThrow(
      "Abrir Songsterr no importa las pistas",
    );
  });

  it("explains when the script, rather than its exported JSON, is still on the clipboard", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { readText: async () => SONGSTERR_EXPORT_SCRIPT },
    });

    await expect(importSongsterrTabFromClipboard()).rejects.toThrow(
      "El portapapeles todavía tiene el script",
    );
  });

  it("exports all available parts to the clipboard from the current Songsterr page", async () => {
    const state = {
      meta: {
        current: {
          songId: 3318187,
          revisionId: 4354312,
          image: "ta.tpw1bc.n0000000000.lJUPngLLjWizoh5y9hcsrA.v5-1-0-Ej_6FYlqck0EqbOP",
          title: "Como David",
          artist: "Montesanto",
          tracks: [
            { partId: 0, name: "Bajo", instrument: "bass" },
            { partId: 2, name: "Batería", instrument: "drums" },
          ],
        },
      },
      tempo: 128,
    };
    const clipboardWrite = vi.fn(async (_text: string) => {});
    const requests: string[] = [];
    const alerts: string[] = [];

    const exportPromise = runInNewContext(SONGSTERR_EXPORT_SCRIPT, {
      Blob,
      document: {
        getElementById: () => ({ textContent: JSON.stringify(state) }),
      },
      fetch: async (url: string) => {
        requests.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({ notes: [{ at: 0 }] }),
        };
      },
      navigator: { clipboard: { writeText: clipboardWrite } },
      window: { alert: (message: string) => alerts.push(message) },
    });

    await exportPromise;

    expect(requests).toHaveLength(2);
    expect(clipboardWrite).toHaveBeenCalledOnce();
    expect(JSON.parse(clipboardWrite.mock.calls[0]?.[0] ?? "")).toMatchObject({
      songId: 3318187,
      revisionId: 4354312,
      partsData: [
        { partId: 0, trackName: "Bajo", data: { notes: [{ at: 0 }] } },
        { partId: 2, trackName: "Batería", data: { notes: [{ at: 0 }] } },
      ],
    });
    expect(alerts[0]).toContain("JSON copiado");
  });
});
