import { parseLyrics, type LyricsLine } from './song-transposition';

type Phrase = { index: number; text: string; normalized: string };
type Cue = { time: number; line: number; from: number; word?: boolean };
export type TimingTrack = { cues: Cue[]; duration: number };
const timeTag = /\[(\d{1,3}):([0-5]\d(?:\.\d{1,3})?)\]/g;
const wordTag = /<(\d{1,3}):([0-5]\d(?:\.\d{1,3})?)>/g;
const seconds = (tag: RegExpMatchArray) => Number(tag[1]) * 60 + Number(tag[2]);
const normalize = (text: string) => text.normalize('NFD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const heading = /^\s*(?:[\[({].*[\])}]|(?:tono|tonalidad|key|bpm)\s*:.*|(?:intro|verso|estrofa|coro|pre[- ]?coro|estribillo|puente|final|interludio|verse|chorus|bridge|solo)\s*\d*\s*:?|.*:)\s*$/i;

// Timestamps can precede a whole phrase or individual chords on the row above it.
export function karaokeSheet(lyrics: string) {
  const tags: Omit<Cue, 'line'>[][] = [];
  const clean = lyrics.replace(/\r\n?/g, '\n').split('\n').map(text => {
    const times: Omit<Cue, 'line'>[] = [];
    tags.push(times);
    let removed = 0;
    const markers = [...text.matchAll(timeTag), ...text.matchAll(wordTag)].sort((a, b) => a.index - b.index);
    for (const tag of markers) {
      times.push({ time: seconds(tag), from: tag.index - removed, word: tag[0].startsWith('<') });
      removed += tag[0].length;
    }
    return text.replace(timeTag, '').replace(wordTag, '');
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
    const body = raw.slice(tag.index + tag[0].length);
    const text = normalize(body.replace(wordTag, ''));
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
    const markers = [...body.matchAll(wordTag)];
    if (!markers.length || normalize(body.slice(0, markers[0]!.index))) {
      cues.push({ time, line: phrase.index, from });
    }
    // Enhanced LRC marks actual vocal onsets. Map by letters rather than
    // source columns because chord sheets contain extra spaces for alignment.
    const base = Math.max(0, phrase.normalized.indexOf(text));
    for (const marker of markers) {
      const letters = normalize(body.slice(0, marker.index).replace(wordTag, '')).length;
      if (base + letters >= phrase.normalized.length) continue;
      const offset = column(phrase.text, base + letters);
      const gap = phrase.text.slice(offset).match(/^\s*/)?.[0].length ?? 0;
      cues.push({ time: seconds(marker), line: phrase.index, from: offset + gap, word: true });
    }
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
    const score = covered / phrases.length + matches / total - (duration ? difference / duration : 0)
      + (cues.some(cue => cue.word) ? 0.2 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = { cues: cues.sort((a, b) => a.time - b.time), duration: item.duration };
    }
  }
  return best;
}

// Vocal onsets measured in the embedded recording, in seconds. The studio
// version starts earlier. Keep this correction scoped to this specific video.
const navidadOnsets = [
  [9.63, 10.61, 10.73, 11.33, 11.47, 12.17, 12.53],
  [16.95, 17.27, 18.75, 18.85, 19.47],
  [24.21, 24.43, 24.63, 25.27, 25.71, 26.05, 26.43, 26.95],
  [31.67, 32.35, 32.61, 33.07, 33.65, 34.45],
  [38.89, 39.29, 40.05, 40.67],
  [43.07, 43.45, 44.79],
  [47.25, 47.57, 48.29, 48.63],
  [51.47, 51.77, 52.25, 52.83, 53.17],
];

export function videoTimings(video: string, phrases: Phrase[], track: TimingTrack | null, duration: number) {
  if (video !== 'z_n5cKj1Ltw' || (duration && Math.abs(duration - 330) > 1)) return track;
  const first = phrases.findIndex(phrase => phrase.normalized.length === 25 && phrase.text.trim().split(/\s+/).length === 7);
  if (first < 0) return track;
  const opening = phrases.slice(first, first + navidadOnsets.length);
  if (opening.map(p => p.normalized.length).join() !== '25,23,24,20,18,21,16,17') return track;
  const cues: Cue[] = [];
  function addWords(phrase: Phrase, onsets: number[], shift: number) {
    const words = Array.from(phrase.text.matchAll(/\S+/g));
    if (words.length !== onsets.length) return false;
    words.forEach((word, i) => cues.push({ time: onsets[i]! + shift, line: phrase.index, from: word.index, word: true }));
    return true;
  }
  for (const [i, phrase] of opening.entries()) {
    if (!addWords(phrase, navidadOnsets[i]!, 0)) return track;
  }
  if (track && Math.abs(track.duration - 327) <= 1) {
    for (const cue of track.cues) {
      if (cue.time < 52) continue;
      const time = cue.time + 3.5;
      const phrase = phrases.find(p => p.index === cue.line);
      const pattern = navidadOnsets[opening.findIndex(p => p.normalized === phrase?.normalized)];
      if (phrase && pattern && !cue.word && cue.from === 0 && addWords(phrase, pattern, time - pattern[0]!)) continue;
      cues.push({ ...cue, time });
    }
  } else {
    const rest = estimateTimings(phrases.slice(first + opening.length), (duration || 330) - 56.5);
    cues.push(...rest.map(cue => ({ ...cue, time: cue.time + 56.5 })));
  }
  return { cues: cues.sort((a, b) => a.time - b.time), duration: duration || 330 };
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
  const words = Array.from(text.matchAll(/\S+/g));
  const cursor = cue.from + (endColumn - cue.from) * Math.min(1, progress);
  let chord = line.chords.length - 1;
  while (chord >= 0 && line.chords[chord]!.column > cursor) chord--;
  // Never interpolate past an explicitly timed word. With only line timing,
  // approximate sung syllables and leave room for a sustained final note.
  let word = words.find(token => token.index + token[0].length > cue.from);
  if (!cue.word && word) {
    const tokens = words.filter(token => token.index >= word!.index && token.index < endColumn);
    const weights = tokens.map(token => Math.max(1, token[0].match(/[aeiouáéíóúü]+/gi)?.length ?? 0));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const elapsed = (time - cue.time) / Math.max(0.1, Math.min(end - cue.time, total * 0.65));
    let beat = elapsed * (total + 1);
    for (const [i, token] of tokens.entries()) {
      word = token;
      beat -= weights[i]!;
      if (beat < 0) break;
    }
  }
  const start = word?.index ?? 0;
  return { line: cue.line, chord, start, end: start + (word?.[0].length ?? 0) };
}
