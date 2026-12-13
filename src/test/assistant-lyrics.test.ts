import { afterEach, describe, expect, it, vi } from "vitest";
import { findLyrics, lyricQuery } from "@/lib/assistant-lyrics";

const query = { title: "Libre Soy", artist: "Barak" };
const song = { name: "Libre Soy", source: "Barak", lead: "", note: "", lyrics: "Letra local" };
const external = {
  id: 12,
  trackName: "Libre Soy",
  artistName: "Barak",
  plainLyrics: "Letra externa",
  albumName: "Prueba",
};
afterEach(() => vi.unstubAllGlobals());

describe("búsqueda de letras", () => {
  it.each([
    "puedes darme la letras de la musica de libre soy de barak",
    "¿Me das la letra de la canción Libre Soy de Barak?",
    "Letra de Libre Soy - Barak",
  ])("interpreta %s", (message) => {
    const parsed = lyricQuery(message);
    expect(parsed?.title.toLowerCase()).toBe("libre soy");
    expect(parsed?.artist.toLowerCase()).toBe("barak");
  });
  it("deja la composición y el análisis a la IA", () => {
    expect(lyricQuery("Escribe una letra de alabanza")).toBeUndefined();
    expect(lyricQuery("¿Qué significa la letra de Libre Soy?")).toBeUndefined();
  });
  it("usa la copia local sin consultar a terceros", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await findLyrics(query, [song]);
    expect(result.versions[0]?.text).toBe("Letra local");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("busca al faltar la letra, filtra homónimos y distingue álbumes", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json([
        { ...external, artistName: "Otro" },
        external,
        { ...external, id: 14, albumName: "Otro disco", plainLyrics: "Otra versión" },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await findLyrics(query, [{ ...song, lyrics: "" }]);
    expect(result.versions.map((item) => item.recordId)).toEqual([12, 14]);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://lrclib.net/api/search?track_name=Libre+Soy&artist_name=Barak",
      expect.anything(),
    );
  });
  it("usa el artista registrado para evitar letras de canciones homónimas", async () => {
    vi.stubGlobal("fetch", async () => Response.json([{ ...external, artistName: "Otro" }]));
    const result = await findLyrics({ ...query, artist: "" }, [{ ...song, lyrics: "" }]);
    expect(result.status).toBe("missing");
  });
  it("pide artista ante títulos ambiguos", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json([external, { ...external, artistName: "Otro" }]),
    );
    expect((await findLyrics({ ...query, artist: "" }, [])).status).toBe("clarify");
  });
  it("distingue un fallo del proveedor de una búsqueda sin resultados", async () => {
    vi.stubGlobal("fetch", async () => Response.json([]));
    expect((await findLyrics(query, [])).status).toBe("missing");
    vi.stubGlobal("fetch", async () => Response.error());
    expect((await findLyrics(query, [])).status).toBe("unavailable");
  });
});
