import type { Song } from "@/lib/cfa-data";
import { splitSongLyricsAndDrumTab } from "@/lib/drum-tablature";
import { normalizeText } from "@/lib/music-assistant-scope";

export type LyricVersion = {
  title: string;
  artist: string;
  text: string;
  album?: string;
  recordId?: number;
};

type LyricQuery = { title: string; artist: string };
export type LyricResult = {
  versions: LyricVersion[];
  status: "local" | "external" | "missing" | "unavailable" | "clarify";
};

function key(value: string) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function lyricQuery(message: string): LyricQuery | undefined {
  const text = message
    .trim()
    .replace(/[¿¡?!]+/g, "")
    .replace(/[, ]+por favor$/i, "");
  const match = text.match(
    /\bletras?\s+(?:de\s+|del\s+)(?:(?:la |el )?(?:m[uú]sica|canci[oó]n|tema)\s+(?:de\s+)?)?(.+)$/i,
  );
  if (
    !match ||
    /\b(?:escrib\w*|crea\w*|compon\w*|invent\w*|significa\w*|traduc\w*|analiz\w*|explica\w*)\b/.test(
      normalizeText(text.slice(0, match.index)),
    )
  )
    return;
  const query = match[1]!.replace(/["“”«»]/g, "").trim();
  if (!query || query.length > 140 || /https?:|@|[;\n]/i.test(query)) return;
  const parts = query.match(/^(.+) (?:de|por|[-–—]) (.+)$/i);
  return { title: parts?.[1]?.trim() ?? query, artist: parts?.[2]?.trim() ?? "" };
}

function matches(query: LyricQuery, title: string, artist: string) {
  if (key(query.title) !== key(title)) return false;
  return (
    !query.artist ||
    key(query.artist) === key(artist) ||
    artist.split(/[,;&]/).some((name) => key(name) === key(query.artist))
  );
}

function collect(
  versions: LyricVersion[],
  status: "local" | "external",
  query: LyricQuery,
): LyricResult {
  const exact = versions.filter((version) => key(version.artist) === key(query.artist));
  const candidates = query.artist && exact.length ? exact : versions;
  if (!query.artist && new Set(candidates.map((version) => key(version.artist))).size > 1)
    return { status: "clarify", versions: [] };
  const distinct = candidates.filter(
    (version, index) => candidates.findIndex((other) => other.text === version.text) === index,
  );
  return { status, versions: distinct.slice(0, 5) };
}

export async function findLyrics(query: LyricQuery, songs: Song[]): Promise<LyricResult> {
  // A title can itself contain "de", e.g. "Color de esperanza".
  const fullTitle = query.artist ? query.title + " de " + query.artist : query.title;
  const localQuery = songs.some((song) => matches(query, song.name, song.source))
    ? query
    : songs.some((song) => key(song.name) === key(fullTitle))
      ? { title: fullTitle, artist: "" }
      : query;
  const local: LyricVersion[] = [];
  const artists = new Map<string, string>();
  for (const song of songs) {
    if (!matches(localQuery, song.name, song.source)) continue;
    if (song.source.trim()) artists.set(key(song.source), song.source.trim());
    const text = splitSongLyricsAndDrumTab(song.lyrics ?? "").chordLyrics.trim();
    if (text) local.push({ title: song.name, artist: song.source, text });
  }
  if (!localQuery.artist && artists.size > 1) return { status: "clarify", versions: [] };
  if (local.length) return collect(local, "local", localQuery);

  const attempts = [{ ...localQuery, artist: localQuery.artist || [...artists.values()][0] || "" }];
  if (localQuery.artist) attempts.push({ title: fullTitle, artist: "" });
  try {
    const signal = AbortSignal.timeout(9000);
    for (const attempt of attempts) {
      const params = new URLSearchParams({ track_name: attempt.title });
      if (attempt.artist) params.set("artist_name", attempt.artist);
      const response = await fetch("https://lrclib.net/api/search?" + params, {
        signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) return { status: "unavailable", versions: [] };
      const data: unknown = await response.json();
      if (!Array.isArray(data)) return { status: "unavailable", versions: [] };
      const versions: LyricVersion[] = [];
      for (const record of data) {
        if (
          !record ||
          !Number.isSafeInteger(record.id) ||
          record.id <= 0 ||
          record.instrumental ||
          typeof record.trackName !== "string" ||
          typeof record.artistName !== "string" ||
          typeof record.plainLyrics !== "string" ||
          !record.plainLyrics.trim() ||
          !matches(attempt, record.trackName, record.artistName)
        )
          continue;
        versions.push({
          title: record.trackName,
          artist: record.artistName,
          text: record.plainLyrics.trim(),
          album: typeof record.albumName === "string" ? record.albumName : "",
          recordId: record.id,
        });
      }
      if (versions.length) return collect(versions, "external", attempt);
    }
    return { status: "missing", versions: [] };
  } catch {
    return { status: "unavailable", versions: [] };
  }
}
