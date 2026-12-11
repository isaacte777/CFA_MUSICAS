import type { DrumMeasure } from '@/lib/drum-notation';

export type SheetTextItem = {
  str: string;
  x: number;
  yTop: number;
  width: number;
  height: number;
};

export type SheetPageText = {
  pageIndex: number;
  width: number;
  height: number;
  items: SheetTextItem[];
};

export type SheetMeasureBox = {
  number: number;
  pageIndex: number;
  xStartNorm: number;
  xEndNorm: number;
  yTopNorm: number;
  yBottomNorm: number;
  beats: number;
  startBeat: number;
  hasTimeSig: boolean;
};

export type ExtractedSheetTiming = {
  bpm: number;
  measures: SheetMeasureBox[];
};

export type PlayheadPosition = {
  pageIndex: number;
  measureNumber: number;
  xNorm: number;
  yTopNorm: number;
  yBottomNorm: number;
  beatInMeasure: number;
  totalBeatsInMeasure: number;
};

export type DrumNotationPlayheadPosition = {
  measureIndex: number;
  measureNumber: number;
  progress: number;
};

/** Maps playback time to a measure and horizontal progress in an inline drum score. */
export function computeDrumNotationPlayheadAtTime(
  measures: readonly DrumMeasure[],
  bpm: number,
  timeSeconds: number,
  startOffsetSeconds = 0,
): DrumNotationPlayheadPosition | null {
  if (!measures.length || !Number.isFinite(bpm) || bpm <= 0 || !Number.isFinite(timeSeconds)) return null;

  let elapsedBeats = Math.max(0, timeSeconds - startOffsetSeconds) * (bpm / 60);
  for (let measureIndex = 0; measureIndex < measures.length; measureIndex++) {
    const measure = measures[measureIndex]!;
    const beats =
      measure.timeSignature === '3/4' || measure.timeSignature === '6/8'
        ? 3
        : measure.timeSignature === '2/4'
          ? 2
          : 4;
    if (elapsedBeats < beats || measureIndex === measures.length - 1) {
      return {
        measureIndex,
        measureNumber: measureIndex + 1,
        progress: Math.max(0, Math.min(1, elapsedBeats / beats)),
      };
    }
    elapsedBeats -= beats;
  }
  return null;
}

/**
 * Extracts BPM, time signatures (1/8, 4/4, 3/4, 6/8), and normalized measure boxes
 * from pdfjs text items on Songsterr-style drum sheets containing measure numbers `1..N`.
 */
export function extractSheetMeasuresFromPages(pages: SheetPageText[]): ExtractedSheetTiming {
  let detectedBpm = 120;

  if (pages[0]) {
    const p0Items = [...pages[0].items].sort((a, b) => a.yTop - b.yTop || a.x - b.x);
    for (let i = 0; i < p0Items.length; i++) {
      const item = p0Items[i]!;
      const direct = /=\s*(\d{2,3})\b/.exec(item.str);
      if (direct?.[1]) {
        const n = Number(direct[1]);
        if (n >= 40 && n <= 240) {
          detectedBpm = n;
          break;
        }
      }
      if (item.str.trim() === '=' && p0Items[i + 1]) {
        const nextNum = Number(p0Items[i + 1]!.str.trim());
        if (Number.isInteger(nextNum) && nextNum >= 40 && nextNum <= 240) {
          detectedBpm = nextNum;
          break;
        }
      }
    }
  }

  type RawNumberCandidate = {
    value: number;
    pageIndex: number;
    xNorm: number;
    yNorm: number;
    height: number;
  };

  type RawTimeSigNum = {
    value: number;
    pageIndex: number;
    xNorm: number;
    yNorm: number;
  };

  const numberCandidates: RawNumberCandidate[] = [];
  const largeNums: RawTimeSigNum[] = [];

  for (const page of pages) {
    const w = Math.max(1, page.width);
    const h = Math.max(1, page.height);
    for (const item of page.items) {
      const trimmed = item.str.trim();
      if (!/^\d{1,4}$/.test(trimmed)) continue;
      const value = Number(trimmed);
      const xNorm = item.x / w;
      const yNorm = item.yTop / h;

      // Skip page footer numbers near bottom-right corner and title areas.
      if (yNorm > 0.94) continue;
      if (yNorm < 0.045 && xNorm < 0.3) continue;

      if (item.height > 12) {
        largeNums.push({ value, pageIndex: page.pageIndex, xNorm, yNorm });
      } else {
        numberCandidates.push({ value, pageIndex: page.pageIndex, xNorm, yNorm, height: item.height });
      }
    }
  }

  // Pair vertically stacked large numerals into time signatures (e.g. 1/8, 4/4, 3/4, 6/8).
  const timeSigs: { pageIndex: number; xNorm: number; yNorm: number; beats: number }[] = [];
  const usedLarge = new Set<number>();
  for (let i = 0; i < largeNums.length; i++) {
    if (usedLarge.has(i)) continue;
    const top = largeNums[i]!;
    for (let j = i + 1; j < largeNums.length; j++) {
      if (usedLarge.has(j)) continue;
      const bot = largeNums[j]!;
      if (bot.pageIndex !== top.pageIndex) continue;
      if (Math.abs(bot.xNorm - top.xNorm) < 0.025 && Math.abs(bot.yNorm - top.yNorm) < 0.045) {
        const upper = top.yNorm < bot.yNorm ? top : bot;
        const lower = top.yNorm < bot.yNorm ? bot : top;
        const beats = lower.value === 8 ? upper.value * 0.5 : upper.value * (4 / Math.max(1, lower.value));
        if (beats > 0 && beats <= 12) {
          usedLarge.add(i);
          usedLarge.add(j);
          timeSigs.push({
            pageIndex: upper.pageIndex,
            xNorm: upper.xNorm,
            yNorm: upper.yNorm,
            beats,
          });
        }
        break;
      }
    }
  }

  // Sort small integer candidates in reading order per page and extract consecutive measure numbers 1..N.
  numberCandidates.sort((a, b) => {
    if (a.pageIndex !== b.pageIndex) return a.pageIndex - b.pageIndex;
    if (Math.abs(a.yNorm - b.yNorm) > 0.02) return a.yNorm - b.yNorm;
    return a.xNorm - b.xNorm;
  });

  const orderedMeasures: RawNumberCandidate[] = [];
  let expected = 1;
  for (const cand of numberCandidates) {
    if (cand.value === expected) {
      orderedMeasures.push(cand);
      expected++;
    } else if (cand.value === 1 && orderedMeasures.length === 0) {
      orderedMeasures.push(cand);
      expected = 2;
    }
  }

  if (!orderedMeasures.length) {
    return { bpm: detectedBpm, measures: [] };
  }

  // Group into staff rows by page and Y proximity.
  const rows: RawNumberCandidate[][] = [];
  for (const m of orderedMeasures) {
    const prevRow = rows.at(-1);
    const prevItem = prevRow?.at(-1);
    if (
      prevRow &&
      prevItem &&
      prevItem.pageIndex === m.pageIndex &&
      Math.abs(prevItem.yNorm - m.yNorm) < 0.022
    ) {
      prevRow.push(m);
    } else {
      rows.push([m]);
    }
  }

  // Estimate typical staff spacing & right margin from multi-row pages.
  const rowGaps: number[] = [];
  for (let r = 1; r < rows.length; r++) {
    const a = rows[r - 1]![0]!;
    const b = rows[r]![0]!;
    if (a.pageIndex === b.pageIndex) {
      const gap = b.yNorm - a.yNorm;
      if (gap > 0.04 && gap < 0.22) rowGaps.push(gap);
    }
  }
  const medianRowGap = rowGaps.length ? rowGaps.sort((a, b) => a - b)[Math.floor(rowGaps.length / 2)]! : 0.095;
  const staffHeightNorm = Math.min(0.085, Math.max(0.045, medianRowGap * 0.68));
  const defaultRightMargin = Math.min(
    0.96,
    Math.max(0.92, ...orderedMeasures.map(m => m.xNorm + 0.08)),
  );

  // Compute typical single-bar width as fallback for short final rows.
  const barWidths: number[] = [];
  for (const row of rows) {
    for (let i = 0; i < row.length - 1; i++) {
      const width = row[i + 1]!.xNorm - row[i]!.xNorm;
      if (width > 0.04 && width < 0.6) barWidths.push(width);
    }
  }
  const typicalBarWidth = barWidths.length ? barWidths.sort((a, b) => a - b)[Math.floor(barWidths.length / 2)]! : 0.2;

  const measures: SheetMeasureBox[] = [];
  let currentBeats = 4;
  let startBeat = 0;

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx]!;
    const isLastRow = rIdx === rows.length - 1;

    for (let i = 0; i < row.length; i++) {
      const curr = row[i]!;
      const nextInRow = row[i + 1];
      const xStartNorm = Math.max(0.02, curr.xNorm - 0.004);
      const fallbackEnd = isLastRow ? Math.min(defaultRightMargin, xStartNorm + typicalBarWidth) : defaultRightMargin;
      const xEndNorm = nextInRow ? Math.max(xStartNorm + 0.02, nextInRow.xNorm - 0.004) : fallbackEnd;

      // Check if a stacked time signature sits inside this measure's horizontal span on this row.
      const matchedTs = timeSigs.find(
        ts =>
          ts.pageIndex === curr.pageIndex &&
          ts.xNorm >= xStartNorm - 0.01 &&
          ts.xNorm <= xEndNorm &&
          ts.yNorm >= curr.yNorm - 0.01 &&
          ts.yNorm <= curr.yNorm + staffHeightNorm,
      );
      if (matchedTs) {
        currentBeats = matchedTs.beats;
      }

      measures.push({
        number: curr.value,
        pageIndex: curr.pageIndex,
        xStartNorm,
        xEndNorm,
        yTopNorm: Math.max(0, curr.yNorm + 0.008),
        yBottomNorm: Math.min(1, curr.yNorm + staffHeightNorm),
        beats: currentBeats,
        startBeat,
        hasTimeSig: Boolean(matchedTs),
      });

      startBeat += currentBeats;
    }
  }

  return { bpm: detectedBpm, measures };
}

/** Finds the active measure and exact normalized playhead coordinate for `timeSeconds`. */
export function computePlayheadAtTime(
  measures: SheetMeasureBox[],
  bpm: number,
  timeSeconds: number,
  startOffsetSeconds = 0,
): PlayheadPosition | null {
  if (!measures.length || bpm <= 0) return null;
  const elapsedSeconds = Math.max(0, timeSeconds - startOffsetSeconds);
  const elapsedBeats = elapsedSeconds * (bpm / 60);

  const last = measures[measures.length - 1]!;
  const totalBeats = last.startBeat + last.beats;
  if (elapsedBeats >= totalBeats) {
    return {
      pageIndex: last.pageIndex,
      measureNumber: last.number,
      xNorm: last.xEndNorm,
      yTopNorm: last.yTopNorm,
      yBottomNorm: last.yBottomNorm,
      beatInMeasure: last.beats,
      totalBeatsInMeasure: last.beats,
    };
  }

  let active = measures[0]!;
  for (let i = 0; i < measures.length; i++) {
    const m = measures[i]!;
    if (elapsedBeats >= m.startBeat && elapsedBeats < m.startBeat + m.beats) {
      active = m;
      break;
    }
  }

  const beatInMeasure = Math.max(0, elapsedBeats - active.startBeat);
  const progress = Math.min(1, beatInMeasure / Math.max(0.25, active.beats));
  const leftPad = active.hasTimeSig ? 0.16 : 0.04;
  const rightPad = 0.03;
  const xNorm =
    active.xStartNorm +
    (leftPad + progress * Math.max(0.1, 1 - leftPad - rightPad)) * (active.xEndNorm - active.xStartNorm);

  return {
    pageIndex: active.pageIndex,
    measureNumber: active.number,
    xNorm,
    yTopNorm: active.yTopNorm,
    yBottomNorm: active.yBottomNorm,
    beatInMeasure,
    totalBeatsInMeasure: active.beats,
  };
}

let sharedAudioCtx: AudioContext | null = null;

/** Plays a lightweight Web Audio percussion click when practice metronome sound is enabled. */
export function playMetronomeClick(accent: boolean): void {
  if (typeof window === 'undefined') return;
  const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return;
  try {
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1200 : 880, now);
    gain.gain.setValueAtTime(accent ? 0.18 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // Ignore audio context restrictions in restricted environments.
  }
}
