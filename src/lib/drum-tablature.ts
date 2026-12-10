import { isTimeSignatureLine } from '@/lib/drum-notation';
import { parseLyrics } from '@/lib/song-transposition';

export const MAX_SONG_LYRICS_LENGTH = 20000;
const DRUM_TAB_START = '[[BATERIA]]';
const DRUM_TAB_END = '[[/BATERIA]]';

const SECTION_HEADING_PATTERN = /^\s*(?:[\[({]\s*)?((?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus|Instrumental|Solo|Tag|Ending)(?:\s+\d+)?)\s*(?:[:\-–—]|[\])}])*\s*(?:[|:/()[\]{}x×\d\s]*)?$/i;
const SECTION_PREFIX_PATTERN = /^\s*(?:[\[({]\s*)?((?:Intro(?:ducción)?|Interludio|Outro|Final|Coro|Estribillo|Estrofa|Verso|Verse|Puente|Bridge|Pre[- ]?coro|Pre[- ]?chorus|Chorus|Instrumental|Solo|Tag|Ending)(?:\s+\d+)?)(?:\s*[:\-–—\])}]+|\s+)/i;
const DRUM_TAB_LINE_PATTERN = /^\s*(?:[A-Za-z0-9]{1,4}\s*)?\|(?=[^|]*[-xXoOdDgGfFbBrRsStThHcC0-9*+])[-xXoOdDgGfFbBrRsStThHcC0-9|/\\*+.\s]{2,}\|?\s*$/;
const DRUM_COUNT_LINE_PATTERN = /^\s*(?:\|\s*)?(?:\d|[e&a+.\s|]){3,}\s*$/i;

export type DrumViewBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'lyric'; text: string }
  | { kind: 'tab'; lines: string[] }
  | { kind: 'spacer' };

/** Splits a stored `song.lyrics` string into chord lyrics and optional drum tablature. */
export function splitSongLyricsAndDrumTab(rawLyrics: string): { chordLyrics: string; drumTab: string } {
  const normalized = (rawLyrics ?? '').replace(/\r\n?/g, '\n');
  const startMatch = /^[ \t]*\[\[BATERIA\]\][ \t]*$/im.exec(normalized);
  if (!startMatch || startMatch.index === undefined) {
    return { chordLyrics: normalized, drumTab: '' };
  }

  const startIndex = startMatch.index;
  const afterStart = startIndex + startMatch[0].length;
  const rest = normalized.slice(afterStart);
  const endMatch = /^[ \t]*\[\[\/BATERIA\]\][ \t]*$/im.exec(rest);

  const before = normalized.slice(0, startIndex);
  const tabRaw = endMatch && endMatch.index !== undefined ? rest.slice(0, endMatch.index) : rest;
  const after = endMatch && endMatch.index !== undefined ? rest.slice(endMatch.index + endMatch[0].length) : '';

  const combinedRest = [before.replace(/\n+$/, ''), after.replace(/^\n+/, '')].filter(Boolean).join('\n\n');
  return {
    chordLyrics: combinedRest,
    drumTab: tabRaw.replace(/^\n+|\n+$/g, ''),
  };
}

/** Packs chord lyrics and optional drum tablature into the existing `song.lyrics` field. */
export function combineSongLyricsAndDrumTab(chordLyrics: string, drumTab: string): string {
  const cleanLyrics = splitSongLyricsAndDrumTab(chordLyrics).chordLyrics;
  if (!drumTab.trim()) return cleanLyrics;
  const trimmedLyrics = cleanLyrics.replace(/\n+$/, '');
  const cleanDrumTab = drumTab.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
  if (!trimmedLyrics) return `${DRUM_TAB_START}\n${cleanDrumTab}\n${DRUM_TAB_END}`;
  return `${trimmedLyrics}\n\n${DRUM_TAB_START}\n${cleanDrumTab}\n${DRUM_TAB_END}`;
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
  if (bracketed?.[1]) return bracketed[1].trim();
  return null;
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
    } else {
      blocks.push({ kind: 'lyric', text: line });
    }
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
 * - Strips chord lines from `chordLyrics` while preserving section headings and lyrics.
 * - Matches section-tagged drum tabs directly into the corresponding lyric sections.
 * - Keeps any general or extra drum-tab sections visible so nothing is hidden.
 */
export function buildDrumLyricsView(chordLyrics: string, drumTab: string): {
  blocks: DrumViewBlock[];
  hasDrumTab: boolean;
  hasLyrics: boolean;
} {
  const lyricBlocks = cleanLyricsToBlocks(chordLyrics);
  const { preamble, sections } = parseDrumTabSections(drumTab);
  const hasDrumTab = preamble.length > 0 || sections.length > 0;
  const hasLyrics = lyricBlocks.some(block => block.kind === 'lyric' || block.kind === 'heading');

  if (!hasDrumTab) {
    return { blocks: lyricBlocks, hasDrumTab: false, hasLyrics };
  }

  if (!lyricBlocks.length) {
    const standalone: DrumViewBlock[] = [...preamble];
    for (const section of sections) {
      if (standalone.length > 0 && standalone.at(-1)?.kind !== 'spacer') standalone.push({ kind: 'spacer' });
      standalone.push({ kind: 'heading', text: section.title }, ...section.blocks);
    }
    return { blocks: standalone, hasDrumTab: true, hasLyrics: false };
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

  const unmatchedSections = sections.filter((_, index) => !usedSections.has(index));
  if (unmatchedSections.length > 0) {
    if (combined.length > 0 && combined.at(-1)?.kind !== 'spacer') combined.push({ kind: 'spacer' });
    for (const section of unmatchedSections) {
      if (combined.length > 0 && combined.at(-1)?.kind !== 'spacer') combined.push({ kind: 'spacer' });
      combined.push({ kind: 'heading', text: section.title }, ...section.blocks);
    }
  }

  while (combined.at(-1)?.kind === 'spacer') combined.pop();
  return { blocks: combined, hasDrumTab: true, hasLyrics };
}
