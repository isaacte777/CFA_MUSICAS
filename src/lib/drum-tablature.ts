import { isTimeSignatureLine } from '@/lib/drum-notation';
import { parseLyrics } from '@/lib/song-transposition';

export const MAX_SONG_LYRICS_LENGTH = 20000;
const DRUM_TAB_START = '[[BATERIA]]';
const DRUM_TAB_END = '[[/BATERIA]]';
const DRUM_PDF_START = '[[BATERIA_PDF]]';
const DRUM_PDF_END = '[[/BATERIA_PDF]]';
const SONGSTERR_TAB_START = '[[SONGSTERR_TAB]]';
const SONGSTERR_TAB_END = '[[/SONGSTERR_TAB]]';
const DRUM_BPM_START = '[[BATERIA_BPM]]';
const DRUM_BPM_END = '[[/BATERIA_BPM]]';
const DRUM_VIDEO_START = '[[BATERIA_VIDEO]]';
const DRUM_VIDEO_END = '[[/BATERIA_VIDEO]]';

const SECTION_HEADING_PATTERN = /^\s*(?:[\[({]\s*)?((?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus|Instrumental|Solo|Tag|Ending)(?:\s+\d+)?)\s*(?:[:\-–—]|[\])}])*\s*(?:[|:/()[\]{}x×\d\s]*)?$/i;
const SECTION_PREFIX_PATTERN = /^\s*(?:[\[({]\s*)?((?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus|Instrumental|Solo|Tag|Ending)(?:\s+\d+)?)(?:\s*[:\-–—\])}]+|\s+)/i;
const DRUM_TAB_LINE_PATTERN = /^\s*(?:[A-Za-z0-9]{1,4}\s*)?\|(?=[^|]*[-xXoOdDgGfFbBrRsStThHcC0-9*+])[-xXoOdDgGfFbBrRsStThHcC0-9|/\\*+.\s]{2,}\|?\s*$/;
const DRUM_COUNT_LINE_PATTERN = /^\s*(?:\|\s*)?(?:\d|[e&a+.\s|]){3,}\s*$/i;
const INLINE_CUE_PATTERN = /\[([^\]\n]{1,36})\]/g;

export type DrumCueSegment = { cue: string; text: string };

export type DrumViewBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'lyric'; text: string }
  | { kind: 'cued-lyric'; segments: DrumCueSegment[] }
  | { kind: 'tab'; lines: string[] }
  | { kind: 'spacer' };

function extractTaggedBlock(raw: string, startTag: string, endTag: string): { rest: string; content: string } {
  const escapedStart = startTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedEnd = endTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startMatch = new RegExp(`^[ \\t]*${escapedStart}[ \\t]*$`, 'im').exec(raw);
  if (!startMatch || startMatch.index === undefined) {
    return { rest: raw, content: '' };
  }
  const startIndex = startMatch.index;
  const afterStart = startIndex + startMatch[0].length;
  const tail = raw.slice(afterStart);
  const endMatch = new RegExp(`^[ \\t]*${escapedEnd}[ \\t]*$`, 'im').exec(tail);

  const before = raw.slice(0, startIndex);
  const blockRaw = endMatch && endMatch.index !== undefined ? tail.slice(0, endMatch.index) : tail;
  const after = endMatch && endMatch.index !== undefined ? tail.slice(endMatch.index + endMatch[0].length) : '';
  const combinedRest = [before.replace(/\n+$/, ''), after.replace(/^\n+/, '')].filter(Boolean).join('\n\n');
  return {
    rest: combinedRest,
    content: blockRaw.replace(/^\n+|\n+$/g, ''),
  };
}

/** Splits stored `song.lyrics` into lyrics, drum details, tempo, and an optional Songsterr JSON URL. */
export function splitSongDrumDetails(rawLyrics: string): { chordLyrics: string; drumTab: string; drumPdf: string; songsterrTabUrl: string; drumBpm: number | null; drumVideoUrl?: string } {
  const normalized = (rawLyrics ?? '').replace(/\r\n?/g, '\n');
  const withoutVideo = extractTaggedBlock(normalized, DRUM_VIDEO_START, DRUM_VIDEO_END);
  const withoutSongsterrTab = extractTaggedBlock(withoutVideo.rest, SONGSTERR_TAB_START, SONGSTERR_TAB_END);
  const withoutBpm = extractTaggedBlock(withoutSongsterrTab.rest, DRUM_BPM_START, DRUM_BPM_END);
  const withoutPdf = extractTaggedBlock(withoutBpm.rest, DRUM_PDF_START, DRUM_PDF_END);
  const withoutTab = extractTaggedBlock(withoutPdf.rest, DRUM_TAB_START, DRUM_TAB_END);
  const parsedBpm = Number(withoutBpm.content.trim());
  return {
    chordLyrics: withoutTab.rest,
    drumTab: withoutTab.content,
    drumPdf: withoutPdf.content.trim(),
    songsterrTabUrl: withoutSongsterrTab.content.trim(),
    drumBpm: Number.isFinite(parsedBpm) && parsedBpm >= 40 && parsedBpm <= 240 ? parsedBpm : null,
    ...(withoutVideo.content.trim() ? { drumVideoUrl: withoutVideo.content.trim() } : {}),
  };
}

/** Splits a stored `song.lyrics` string into chord lyrics and optional drum tablature (stripping any PDF tag). */
export function splitSongLyricsAndDrumTab(rawLyrics: string): { chordLyrics: string; drumTab: string } {
  const { chordLyrics, drumTab } = splitSongDrumDetails(rawLyrics);
  return { chordLyrics, drumTab };
}

/** Packs chord lyrics, drum details, tempo, and an optional Songsterr JSON URL into `song.lyrics`. */
export function combineSongLyricsAndDrumTab(chordLyrics: string, drumTab: string, drumPdf = '', songsterrTabUrl = '', drumBpm: number | null = null, drumVideoUrl?: string): string {
  const existing = splitSongDrumDetails(chordLyrics);
  const cleanLyrics = existing.chordLyrics;
  const cleanVideo = (drumVideoUrl ?? existing.drumVideoUrl ?? '').trim().replace(/[\r\n]/g, '');
  const cleanDrumTab = drumTab.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
  const cleanPdf = drumPdf.trim();
  const cleanSongsterrTabUrl = songsterrTabUrl.trim();
  const cleanDrumBpm = typeof drumBpm === 'number' && Number.isFinite(drumBpm) && drumBpm >= 40 && drumBpm <= 240
    ? String(Math.round(drumBpm))
    : '';

  if (!drumTab.trim() && !cleanPdf && !cleanSongsterrTabUrl && !cleanDrumBpm && !cleanVideo) return cleanLyrics;

  const parts: string[] = [];
  const trimmedLyrics = cleanLyrics.replace(/\n+$/, '');
  if (trimmedLyrics) parts.push(trimmedLyrics);
  if (drumTab.trim()) parts.push(`${DRUM_TAB_START}\n${cleanDrumTab}\n${DRUM_TAB_END}`);
  if (cleanPdf) parts.push(`${DRUM_PDF_START}\n${cleanPdf}\n${DRUM_PDF_END}`);
  if (cleanSongsterrTabUrl) parts.push(`${SONGSTERR_TAB_START}\n${cleanSongsterrTabUrl}\n${SONGSTERR_TAB_END}`);
  if (cleanDrumBpm) parts.push(`${DRUM_BPM_START}\n${cleanDrumBpm}\n${DRUM_BPM_END}`);
  if (cleanVideo) parts.push(`${DRUM_VIDEO_START}\n${cleanVideo}\n${DRUM_VIDEO_END}`);
  return parts.join('\n\n');
}

export function isDrumTabLine(line: string): boolean {
  return DRUM_TAB_LINE_PATTERN.test(line);
}

function normalizeSectionKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^[\[({]+|[\])}]+$/g, '')
    .replace(/[:\-–—]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSectionHeading(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || isDrumTabLine(trimmed)) return null;
  const match = SECTION_HEADING_PATTERN.exec(trimmed);
  if (match?.[1]) return match[1].trim();
  const bracketed = /^\[([^\]]{2,32})\]\s*:?\s*$/.exec(trimmed);
  if (bracketed?.[1]) {
    // Single bracketed tokens on a lyric/cue line with known section words are headings;
    // generic drum cues like [Crash] or [Redoble] stay cues if paired with a verse below.
    if (SECTION_HEADING_PATTERN.test(bracketed[1])) return bracketed[1].trim();
  }
  return null;
}

function parseInlineCuedLine(line: string): DrumCueSegment[] | null {
  const matches = [...line.matchAll(INLINE_CUE_PATTERN)];
  if (!matches.length) return null;
  // If the entire line is just one `[Section]` heading, treat it as a heading elsewhere.
  if (matches.length === 1 && matches[0]?.[0]?.trim() === line.trim() && extractSectionHeading(line)) {
    return null;
  }

  const segments: DrumCueSegment[] = [];
  let cursor = 0;
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]!;
    const idx = m.index ?? 0;
    if (idx > cursor) {
      const leadText = line.slice(cursor, idx);
      if (segments.length === 0) segments.push({ cue: '', text: leadText });
      else segments[segments.length - 1]!.text += leadText;
    }
    const nextIdx = matches[i + 1]?.index ?? line.length;
    const afterCueStart = idx + m[0].length;
    const text = line.slice(afterCueStart, nextIdx);
    segments.push({ cue: (m[1] ?? '').trim(), text });
    cursor = nextIdx;
  }
  return segments;
}

function parseCueAboveLyric(cueLine: string, verseLine: string): DrumCueSegment[] | null {
  if (!verseLine.trim() || isDrumTabLine(verseLine) || extractSectionHeading(verseLine)) return null;
  const trimmedCue = cueLine.trim();
  if (!trimmedCue || !/^(\[[^\]\n]+\]\s*)+$/.test(trimmedCue)) return null;

  const matches = [...cueLine.matchAll(INLINE_CUE_PATTERN)];
  if (!matches.length) return null;

  const segments: DrumCueSegment[] = [];
  const firstCol = matches[0]!.index ?? 0;
  if (firstCol > 0) {
    segments.push({ cue: '', text: verseLine.slice(0, firstCol) });
  }
  for (let i = 0; i < matches.length; i++) {
    const col = matches[i]!.index ?? 0;
    const end = matches[i + 1]?.index;
    segments.push({
      cue: (matches[i]![1] ?? '').trim(),
      text: verseLine.slice(col, end),
    });
  }
  return segments;
}

function groupDrumContentLines(lines: string[]): DrumViewBlock[] {
  const blocks: DrumViewBlock[] = [];
  let tabBuffer: string[] = [];

  function flushTab() {
    if (!tabBuffer.length) return;
    blocks.push({ kind: 'tab', lines: tabBuffer });
    tabBuffer = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const next = lines[i + 1] ?? '';
    const isCountBeforeTab = DRUM_COUNT_LINE_PATTERN.test(line) && isDrumTabLine(next);
    const isTimeBeforeTab = Boolean(isTimeSignatureLine(line)) && (isDrumTabLine(next) || (DRUM_COUNT_LINE_PATTERN.test(next) && isDrumTabLine(lines[i + 2] ?? '')));
    const isCountAfterTab = tabBuffer.length > 0 && DRUM_COUNT_LINE_PATTERN.test(line);
    if (isDrumTabLine(line) || isCountBeforeTab || isTimeBeforeTab || isCountAfterTab) {
      tabBuffer.push(line);
      continue;
    }
    flushTab();
    if (!line.trim()) {
      if (blocks.length > 0 && blocks.at(-1)?.kind !== 'spacer') blocks.push({ kind: 'spacer' });
      continue;
    }
    const heading = extractSectionHeading(line);
    if (heading) {
      blocks.push({ kind: 'heading', text: line.trim() });
      continue;
    }
    const aboveCued = parseCueAboveLyric(line, next);
    if (aboveCued) {
      blocks.push({ kind: 'cued-lyric', segments: aboveCued });
      i++;
      continue;
    }
    const inlineCued = parseInlineCuedLine(line);
    if (inlineCued) {
      blocks.push({ kind: 'cued-lyric', segments: inlineCued });
      continue;
    }
    blocks.push({ kind: 'lyric', text: line });
  }
  flushTab();
  while (blocks.at(-1)?.kind === 'spacer') blocks.pop();
  return blocks;
}

type DrumTabSection = { key: string; title: string; blocks: DrumViewBlock[] };

function parseDrumTabSections(drumTab: string): { preamble: DrumViewBlock[]; sections: DrumTabSection[] } {
  const trimmed = drumTab.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
  if (!trimmed) return { preamble: [], sections: [] };

  const rawLines = trimmed.split('\n');
  const preambleLines: string[] = [];
  const sectionsRaw: { key: string; title: string; lines: string[] }[] = [];
  let current: { key: string; title: string; lines: string[] } | null = null;

  for (const line of rawLines) {
    const heading = extractSectionHeading(line);
    if (heading) {
      current = { key: normalizeSectionKey(heading), title: line.trim(), lines: [] };
      sectionsRaw.push(current);
      continue;
    }
    if (current) current.lines.push(line);
    else preambleLines.push(line);
  }

  return {
    preamble: groupDrumContentLines(preambleLines),
    sections: sectionsRaw
      .map(section => ({ key: section.key, title: section.title, blocks: groupDrumContentLines(section.lines) }))
      .filter(section => section.blocks.length > 0),
  };
}

function cleanLyricsToBlocks(chordLyrics: string): DrumViewBlock[] {
  const trimmed = chordLyrics.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
  if (!trimmed) return [];

  const parsed = parseLyrics(trimmed);
  const rawLines: string[] = [];

  for (const line of parsed) {
    if (line.chords.length > 0) {
      if (line.verse !== null) {
        rawLines.push(line.verse);
      } else {
        const prefixMatch = SECTION_PREFIX_PATTERN.exec(line.text);
        if (prefixMatch?.[1]) rawLines.push(prefixMatch[1].trim());
      }
      continue;
    }
    rawLines.push(line.text);
  }

  return groupDrumContentLines(rawLines);
}

/**
 * Builds the reading blocks for the drummer view:
 * - If `drumTab` already contains lyrics or lyric-aligned cues (`[Crash]Fue por amor`),
 *   renders that full ordered chart directly so every hit stays synced to its words.
 * - Otherwise strips chord lines from `chordLyrics`, injects matching section drum tabs,
 *   and aligns any remaining drum sections onto stanza breaks when headings are missing.
 */
export function buildDrumLyricsView(chordLyrics: string, drumTab: string): {
  blocks: DrumViewBlock[];
  hasDrumTab: boolean;
  hasLyrics: boolean;
} {
  const lyricBlocks = cleanLyricsToBlocks(chordLyrics);
  const { preamble, sections } = parseDrumTabSections(drumTab);
  const hasDrumTab = preamble.length > 0 || sections.length > 0;
  const drumIncludesLyrics = [...preamble, ...sections.flatMap(s => s.blocks)].some(
    block => block.kind === 'lyric' || block.kind === 'cued-lyric',
  );
  const hasLyrics = drumIncludesLyrics || lyricBlocks.some(block => block.kind === 'lyric' || block.kind === 'cued-lyric' || block.kind === 'heading');

  if (!hasDrumTab) {
    return { blocks: lyricBlocks, hasDrumTab: false, hasLyrics };
  }

  // Ordered full drum+lyrics chart written inside drumTab.
  if (drumIncludesLyrics || !lyricBlocks.length) {
    const standalone: DrumViewBlock[] = [...preamble];
    for (const section of sections) {
      if (standalone.length > 0 && standalone.at(-1)?.kind !== 'spacer') standalone.push({ kind: 'spacer' });
      standalone.push({ kind: 'heading', text: section.title }, ...section.blocks);
    }
    return { blocks: standalone, hasDrumTab: true, hasLyrics };
  }

  const usedSections = new Set<number>();
  const combined: DrumViewBlock[] = [];

  if (preamble.length > 0) {
    combined.push(...preamble, { kind: 'spacer' });
  }

  for (const block of lyricBlocks) {
    combined.push(block);
    if (block.kind === 'heading') {
      const headingName = extractSectionHeading(block.text) ?? block.text;
      const key = normalizeSectionKey(headingName);
      const matchIndex = sections.findIndex((section, index) => !usedSections.has(index) && section.key === key);
      if (matchIndex >= 0) {
        usedSections.add(matchIndex);
        combined.push(...sections[matchIndex]!.blocks);
      }
    }
  }

  // If the lyrics lacked section headings (only blank-line stanzas), place remaining
  // drum sections cleanly at stanza boundaries rather than dumping them all at the end.
  let remaining = sections
    .map((section, index) => ({ section, index }))
    .filter(item => !usedSections.has(item.index));

  if (remaining.length > 0) {
    const isKeyLine = (text: string) => /^\s*(?:Tono|Tonalidad|Key)\s*[:=]/i.test(text);
    const stanzaPositions: number[] = [];
    for (let i = 0; i < combined.length; i++) {
      const curr = combined[i];
      const prev = combined[i - 1];
      if (
        curr?.kind === 'lyric' &&
        !isKeyLine(curr.text) &&
        (!prev || prev.kind === 'spacer' || prev.kind === 'heading' || (prev.kind === 'lyric' && isKeyLine(prev.text)))
      ) {
        stanzaPositions.push(i);
      }
    }

    if (stanzaPositions.length > 0) {
      const result: DrumViewBlock[] = [];
      let nextRemaining = 0;
      for (let i = 0; i < combined.length; i++) {
        if (stanzaPositions.includes(i) && nextRemaining < remaining.length) {
          const item = remaining[nextRemaining]!;
          usedSections.add(item.index);
          nextRemaining++;
          result.push({ kind: 'heading', text: item.section.title }, ...item.section.blocks);
        }
        result.push(combined[i]!);
      }
      remaining = remaining.slice(nextRemaining);
      combined.splice(0, combined.length, ...result);
    }
  }

  if (remaining.length > 0) {
    if (combined.length > 0 && combined.at(-1)?.kind !== 'spacer') combined.push({ kind: 'spacer' });
    for (const item of remaining) {
      if (combined.length > 0 && combined.at(-1)?.kind !== 'spacer') combined.push({ kind: 'spacer' });
      combined.push({ kind: 'heading', text: item.section.title }, ...item.section.blocks);
    }
  }

  while (combined.at(-1)?.kind === 'spacer') combined.pop();
  return { blocks: combined, hasDrumTab: true, hasLyrics };
}
