import { parseLyrics, type LyricsLine } from './song-transposition';

type Phrase = { index: number; text: string; normalized: string };
type Cue = { time: number; line: number; from: number };
export type TimingTrack = { cues: Cue[]; duration: number };
const timeTag = /\[(\d{1,3}):([0-5]\d(?:\.\d{1,3})?)\]/g;
const seconds = (tag: RegExpMatchArray) => Number(tag[1]) * 60 + Number(tag[2]);
const normalize = (text: string) => text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const heading = /^\s*(?:[\[({].*[\])}]|(?:tono|tonalidad|key|bpm)\s*:.*|(?:intro|verso|estrofa|coro|pre[- ]?coro|estribillo|puente|final|interludio|verse|chorus|bridge|solo)\s*\d*\s*:?|.*:)\s*$/i;

// Timestamps can precede a whole phrase or individual chords on the row above it.
export function karaokeSheet(lyrics: string) {
  const tags: { time: number; from: number }[][] = [];
  const clean = lyrics.replace(/\r\n?/g, '\n').split('\n').map(text => {
    const times: { time: number; from: number }[] = [];
    tags.push(times);
    let removed = 0;
    for (const tag of text.matchAll(timeTag)) {
      times.push({ time: seconds(tag), from: tag.index - removed });
      removed += tag[0].length;
    }
    return text.replace(timeTag, '');
  }).join('\n');
  const lines = parseLyrics(clean);
  const phrases: Phrase[] = [];
  const authored: Cue[] = [];
  let row = 0;
  lines.forEach((line, index) => {
    const times = tags[row++] ?? [];
    if (line.verse !== null && line.text) times.push(...(tags[row++] ?? []));
    const text = line.verse ?? (line.chords.length ? '' : line.text);
    const normalized = normalize(text);
    if (normalized && !heading.test(text)) phrases.push({ index, text, normalized });
    if (normalized || line.chords.length) {
      for (const tag of times) authored.push({ ...tag, line: index });
    }
  });
  return { clean, lines, phrases, authored: authored.sort((a, b) => a.time - b.time) };
}

function column(text: string, letters: number) {
  let i = 0;
  while (i < text.length && letters > 0) {
    if (normalize(text[i]!)) letters--;
    i++;
  }
  return i;
}

// Match only against the user's own sheet. A repeated chorus can jump back to
// an earlier line, and two successive timestamps can split a single long line.
function align(phrases: Phrase[], lrc: string) {
  const cues: Cue[] = [];
  let previous = -1;
  let matches = 0;
  let total = 0;
  for (const raw of lrc.split(/\r?\n/)) {
    const tag = raw.matchAll(timeTag).next().value;
    if (!tag) continue;
    const time = seconds(tag);
    const text = normalize(raw.slice(tag.index + tag[0].length).replace(/<\d+:\d+(?:\.\d+)?>/g, ''));
    if (!text) {
      cues.push({ time, line: -1, from: 0 });
      continue;
    }
    total++;
    let best = -1, bestScore = 0, from = 0;
    phrases.forEach(({ normalized, text: original }, i) => {
      const at = normalized.indexOf(text);
      const exact = normalized === text;
      if (!exact && (Math.min(normalized.length, text.length) < 5 || (at < 0 && !text.includes(normalized)))) return;
      const continuation = i === previous && at > 0;
      const score = (exact ? 4 : 2) + (continuation || i === previous + 1 ? 1 : 0)
        + Math.min(text.length, normalized.length) / Math.max(text.length, normalized.length)
        - Math.min(0.5, Math.abs(i - previous - 1) / 100);
      if (score > bestScore) {
        bestScore = score;
        best = i;
        from = at > 0 ? column(original, at) : 0;
      }
    });
    const phrase = phrases[best];
    if (!phrase) continue;
    previous = best;
    matches++;
    cues.push({ time, line: phrase.index, from });
  }
  return { cues, matches, total };
}

export function selectTimings(phrases: Phrase[], results: unknown, duration: number): TimingTrack | null {
  if (!Array.isArray(results) || !phrases.length) return null;
  let bestScore = 0;
  let best: TimingTrack | null = null;
  for (const item of results) {
    if (typeof item?.syncedLyrics !== 'string' || !Number.isFinite(item.duration)) continue;
    const difference = Math.abs(item.duration - duration);
    if (duration && difference > Math.max(12, duration * 0.08)) continue;
    const { cues, matches, total } = align(phrases, item.syncedLyrics);
    const covered = new Set(cues.filter(cue => cue.line >= 0).map(cue => cue.line)).size;
    if (covered < Math.min(3, phrases.length) || covered < phrases.length * 0.4 || matches < total * 0.5) continue;
    const score = covered / phrases.length + matches / total - (duration ? difference / duration : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { cues: cues.sort((a, b) => a.time - b.time), duration: item.duration };
    }
  }
  return best;
}

export async function lookupTimings(name: string, source: string, signal: AbortSignal) {
  const params = new URLSearchParams({ track_name: name.trim() });
  const artist = source.split(/\s+(?:ft\.?|feat\.?|featuring|con|&)\s+/i)[0]?.trim();
  if (artist) params.set('artist_name', artist);
  const response = await fetch('https://lrclib.net/api/search?' + params, {
    signal, credentials: 'omit', referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('No se encontraron tiempos de canto.');
  return response.json() as Promise<unknown>;
}

export function estimateTimings(phrases: Phrase[], duration: number): Cue[] {
  if (!duration) return [];
  const weights = phrases.map(phrase => Math.max(12, phrase.normalized.length));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = 0;
  return phrases.map(({ index }, i) => {
    const time = duration * cursor / total;
    cursor += weights[i]!;
    return { time, line: index, from: 0 };
  });
}

export function karaokePosition(lines: LyricsLine[], cues: Cue[], time: number, duration: number) {
  let index = cues.length - 1;
  while (index >= 0 && cues[index]!.time > time) index--;
  const cue = cues[index];
  if (!cue || cue.line < 0) return null;
  const next = cues[index + 1];
  const line = lines[cue.line]!;
  const text = line.verse ?? (line.chords.length ? '' : line.text);
  const length = Math.max(text.length, (line.chords.at(-1)?.column ?? 0) + 1);
  const endColumn = next?.line === cue.line && next.from > cue.from ? next.from : length;
  const end = next?.time ?? (duration || cue.time + 6);
  const progress = (time - cue.time) / Math.max(0.1, end - cue.time);
  const cursor = cue.from + (endColumn - cue.from) * Math.min(1, progress);
  let chord = line.chords.length - 1;
  while (chord >= 0 && line.chords[chord]!.column > cursor) chord--;
  const word = Array.from(text.matchAll(/\S+/g)).reverse().find(token => token.index <= cursor);
  const start = word?.index ?? 0;
  return { line: cue.line, chord, start, end: start + (word?.[0].length ?? 0) };
}
