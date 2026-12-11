import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "../../functions/api/songsterr/import";

const SONG_URL = "https://www.songsterr.com/a/wsa/montesanto-como-david-tab-s3318187t3";
const SONG_URL_WITH_REVISION = `${SONG_URL}/r4354312`;

function createRequest(url: string) {
  return new Request("https://cfa-musicas.pages.dev/api/songsterr/import", {
    method: "POST",
    headers: {
      Origin: "https://cfa-musicas.pages.dev",
      Authorization: "Bearer user-token",
      apikey: "public-key",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url }),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Songsterr Pages import function", () => {
  it.each([SONG_URL, SONG_URL_WITH_REVISION])(
    "fetches all tracks from the Songsterr page and returns a multipista bundle: %s",
    async (songUrl) => {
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
      const calls: string[] = [];
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url.endsWith("/auth/v1/user")) return Response.json({ id: "user-id" });
        if (url.endsWith("/rpc/claim_admin_access")) return Response.json(true);
        if (url.endsWith("/rpc/claim_super_admin_access")) return Response.json(false);
        if (url === songUrl) {
          return new Response(
            `<script id="state" type="application/json">${JSON.stringify(state)}</script>`,
          );
        }
        if (url.endsWith("/0.json")) return Response.json({ notes: [{ at: 0, value: 3 }] });
        if (url.endsWith("/2.json")) return Response.json({ notes: [{ at: 0, value: 1 }] });
        throw new Error(`Unexpected request: ${url}`);
      });
      vi.stubGlobal("fetch", fetchMock);

      const response = await onRequest({ request: createRequest(songUrl) });
      const bundle = await response.json();

      expect(response.status).toBe(200);
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
        "https://cfa-musicas.pages.dev",
      );
      expect(bundle).toMatchObject({
        songId: 3318187,
        revisionId: 4354312,
        title: "Como David",
        artist: "Montesanto",
        tempo: 128,
        partsData: [
          { partId: 0, trackName: "Bajo", data: { notes: [{ at: 0, value: 3 }] } },
          { partId: 2, trackName: "Batería", data: { notes: [{ at: 0, value: 1 }] } },
        ],
      });
      expect(calls).toContain(
        "https://dqsljvtekg760.cloudfront.net/3318187/4354312/ta.tpw1bc.n0000000000.lJUPngLLjWizoh5y9hcsrA.v5-1-0-Ej_6FYlqck0EqbOP/0.json",
      );
      expect(calls).toContain(
        "https://dqsljvtekg760.cloudfront.net/3318187/4354312/ta.tpw1bc.n0000000000.lJUPngLLjWizoh5y9hcsrA.v5-1-0-Ej_6FYlqck0EqbOP/2.json",
      );
    },
  );

  it("rejects non-Songsterr links without making upstream requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await onRequest({ request: createRequest("https://example.com/song") });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: expect.stringContaining("Songsterr"),
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
