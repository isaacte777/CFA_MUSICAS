export type DrumVoiceId = 'CC' | 'HH' | 'RC' | 'T1' | 'T2' | 'SD' | 'FT' | 'BD' | 'HF';

export type DrumTimeSignature = '4/4' | '3/4' | '6/8' | '2/4';

export type DrumHit = {
  voice: DrumVoiceId;
  symbol: string;
  open?: boolean;
  ghost?: boolean;
  accent?: boolean;
};

export type DrumStepEvent = {
  step: number;
  durationSteps: number;
  hits: DrumHit[];
  beamedWithPrev: boolean;
  beamedWithNext: boolean;
  doubleBeamWithPrev: boolean;
  doubleBeamWithNext: boolean;
};

export type DrumMeasure = {
  timeSignature: DrumTimeSignature;
  totalSteps: number;
  upper: DrumStepEvent[];
  lower: DrumStepEvent[];
};

export type DrumPreset = {
  id: string;
  label: string;
  timeSignature: DrumTimeSignature;
  tab: string;
};

const VOICE_ALIASES: Record<string, DrumVoiceId> = {
  CC: 'CC',
  CR: 'CC',
  C: 'CC',
  HH: 'HH',
  H: 'HH',
  HI: 'HH',
  RC: 'RC',
  RD: 'RC',
  R: 'RC',
  T1: 'T1',
  T2: 'T2',
  SD: 'SD',
  SN: 'SD',
  S: 'SD',
  FT: 'FT',
  F: 'FT',
  T3: 'FT',
  BD: 'BD',
  B: 'BD',
  K: 'BD',
  HF: 'HF',
};

const UPPER_VOICES = new Set<DrumVoiceId>(['CC', 'HH', 'RC', 'T1', 'T2', 'SD', 'FT']);
const LOWER_VOICES = new Set<DrumVoiceId>(['BD', 'HF']);
const HIT_CHARS = new Set(['x', 'X', 'o', 'O', 'd', 'g', 'f', 'b', 'r', '*']);

export const BASIC_DRUM_PRESETS: DrumPreset[] = [
  {
    id: 'balada-1',
    label: 'Balada (4/4)',
    timeSignature: '4/4',
    tab: [
      '4/4',
      'HH |x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|',
      'SD |----o-------o---|----o-------o---|',
      'BD |o-------o-------|o-------o-------|',
    ].join('\n'),
  },
  {
    id: 'balada-2',
    label: 'Balada bombo doble (4/4)',
    timeSignature: '4/4',
    tab: [
      '4/4',
      'HH |x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|',
      'SD |----o-------o---|----o-------o---|',
      'BD |o-----ooo-------|o-----ooo-------|',
    ].join('\n'),
  },
  {
    id: 'polka-corrido',
    label: 'Polka / Corrido (4/4)',
    timeSignature: '4/4',
    tab: [
      '4/4',
      'HH |x---x---x---x---|x---x---x---x---|',
      'SD |--o---o---o---o-|--o---o---o---o-|',
      'BD |o---o---o---o---|o---o---o---o---|',
    ].join('\n'),
  },
  {
    id: 'vals',
    label: 'Vals (3/4)',
    timeSignature: '3/4',
    tab: [
      '3/4',
      'HH |x---x---x---|x---x---x---|',
      'SD |----o---o---|----o---o---|',
      'BD |o-----------|o-----------|',
    ].join('\n'),
  },
  {
    id: 'balada-6-8',
    label: 'Balada 6/8',
    timeSignature: '6/8',
    tab: [
      '6/8',
      'HH |x-x-x-x-x-x-|x-x-x-x-x-x-|',
      'SD |------o-----|------o-----|',
      'BD |o-----------|o-----------|',
    ].join('\n'),
  },
  {
    id: 'bolero',
    label: 'Bolero (4/4)',
    timeSignature: '4/4',
    tab: [
      '4/4',
      'HH |x-x-x-x-x-x-x-x-|x-x-x-x-x-x-x-x-|',
      'RC |--x---x---x---x-|--x---x---x---x-|',
      'SD |----o-------o---|----o-------o---|',
      'BD |o-----o-o-----o-|o-----o-o-----o-|',
    ].join('\n'),
  },
  {
    id: 'pop',
    label: 'Pop (4/4)',
    timeSignature: '4/4',
    tab: [
      '4/4',
      'HH |x---x---x---x---|x---x---x---x---|',
      'SD |----o-------o---|----o-------o---|',
      'BD |o--o----o-o-----|o--o----o-o-----|',
    ].join('\n'),
  },
];

export function isTimeSignatureLine(line: string): DrumTimeSignature | null {
  const match = /^\s*(4\/4|3\/4|6\/8|2\/4)\s*$/.exec(line);
  return match?.[1] ? (match[1] as DrumTimeSignature) : null;
}

function parseVoicePrefix(line: string): { voice: DrumVoiceId; bars: string[] } | null {
  const match = /^\s*([A-Za-z0-9]{1,4})\s*\|(.+)$/.exec(line);
  if (!match?.[1] || !match[2]) return null;
  const voice = VOICE_ALIASES[match[1].toUpperCase()];
  if (!voice) return null;

  const rawBody = match[2].replace(/\|\s*$/, '');
  const bars = rawBody.split('|').map(segment => segment.replace(/\s+/g, ''));
  return { voice, bars };
}

function inferTimeSignature(barLength: number, explicit?: DrumTimeSignature | null): DrumTimeSignature {
  if (explicit) return explicit;
  if (barLength === 12 || barLength === 6) return '6/8';
  return '4/4';
}

function buildBeatSize(timeSignature: DrumTimeSignature, steps: number): number {
  if (timeSignature === '6/8') {
    return Math.max(1, Math.round(steps / 2));
  }
  if (timeSignature === '3/4') {
    return Math.max(1, Math.round(steps / 3));
  }
  if (timeSignature === '2/4') {
    return Math.max(1, Math.round(steps / 2));
  }
  return Math.max(1, Math.round(steps / 4));
}

function compressGrid(
  stepMaps: Map<number, DrumHit[]>,
  rawLength: number,
  timeSignature: DrumTimeSignature,
): { totalSteps: number; hitsByStep: Map<number, DrumHit[]> } {
  const isEvenOnly = (divisor: number) =>
    rawLength >= divisor * 2 &&
    rawLength % divisor === 0 &&
    Array.from(stepMaps.keys()).every(idx => idx % divisor === 0);

  // Compress 16-char `x-x-x-x-x-x-x-x-` to 8 eighth-note slots when no odd 16th hits exist.
  if (rawLength === 16 && isEvenOnly(2)) {
    const compressed = new Map<number, DrumHit[]>();
    for (const [idx, hits] of stepMaps.entries()) compressed.set(idx / 2, hits);
    // Further compress to 4 quarter notes if hits only fall on quarter beats (0, 2, 4, 6).
    if (Array.from(compressed.keys()).every(idx => idx % 2 === 0)) {
      const quarters = new Map<number, DrumHit[]>();
      for (const [idx, hits] of compressed.entries()) quarters.set(idx / 2, hits);
      return { totalSteps: 4, hitsByStep: quarters };
    }
    return { totalSteps: 8, hitsByStep: compressed };
  }

  if (rawLength === 12 && isEvenOnly(2)) {
    const compressed = new Map<number, DrumHit[]>();
    for (const [idx, hits] of stepMaps.entries()) compressed.set(idx / 2, hits);
    if (timeSignature === '3/4' && Array.from(compressed.keys()).every(idx => idx % 2 === 0)) {
      const quarters = new Map<number, DrumHit[]>();
      for (const [idx, hits] of compressed.entries()) quarters.set(idx / 2, hits);
      return { totalSteps: 3, hitsByStep: quarters };
    }
    return { totalSteps: 6, hitsByStep: compressed };
  }

  if (rawLength === 8 && isEvenOnly(2)) {
    const compressed = new Map<number, DrumHit[]>();
    for (const [idx, hits] of stepMaps.entries()) compressed.set(idx / 2, hits);
    return { totalSteps: 4, hitsByStep: compressed };
  }

  return { totalSteps: rawLength, hitsByStep: stepMaps };
}

function buildVoiceEvents(
  hitsByStep: Map<number, DrumHit[]>,
  totalSteps: number,
  timeSignature: DrumTimeSignature,
  filter: (voice: DrumVoiceId) => boolean,
): DrumStepEvent[] {
  const activeSteps = Array.from(hitsByStep.entries())
    .map(([step, hits]) => ({ step, hits: hits.filter(hit => filter(hit.voice)) }))
    .filter(entry => entry.hits.length > 0)
    .sort((a, b) => a.step - b.step);

  if (!activeSteps.length) return [];

  const beatSize = buildBeatSize(timeSignature, totalSteps);
  const events: DrumStepEvent[] = activeSteps.map((entry, idx) => {
    const nextStep = activeSteps[idx + 1]?.step ?? totalSteps;
    const durationSteps = Math.max(1, nextStep - entry.step);
    return {
      step: entry.step,
      durationSteps,
      hits: entry.hits,
      beamedWithPrev: false,
      beamedWithNext: false,
      doubleBeamWithPrev: false,
      doubleBeamWithNext: false,
    };
  });

  // Group eighth/sixteenth notes cleanly within each rhythmic beat.
  const isSubdividedBar =
    (timeSignature === '4/4' && totalSteps >= 8) ||
    (timeSignature === '6/8' && totalSteps >= 6) ||
    (timeSignature === '3/4' && totalSteps >= 6) ||
    (timeSignature === '2/4' && totalSteps >= 4);

  if (!isSubdividedBar) return events;

  const isSixteenthGrid =
    (timeSignature === '4/4' && totalSteps >= 16) ||
    (timeSignature === '3/4' && totalSteps >= 12) ||
    (timeSignature === '6/8' && totalSteps >= 12) ||
    (timeSignature === '2/4' && totalSteps >= 8);

  const eighthThreshold = Math.max(1, Math.round(totalSteps / (timeSignature === '6/8' ? 6 : timeSignature === '3/4' ? 6 : timeSignature === '2/4' ? 4 : 8)));

  for (let i = 0; i < events.length - 1; i++) {
    const curr = events[i]!;
    const next = events[i + 1]!;
    const currBeat = Math.floor(curr.step / beatSize);
    const nextBeat = Math.floor(next.step / beatSize);
    if (currBeat !== nextBeat) continue;

    const currInBeat = Math.min(curr.durationSteps, (currBeat + 1) * beatSize - curr.step);
    const nextInBeat = Math.min(next.durationSteps, (nextBeat + 1) * beatSize - next.step);
    const currIsQuarterOrLonger = currInBeat >= beatSize && beatSize > 1;
    const nextIsQuarterOrLonger = nextInBeat >= beatSize && beatSize > 1;
    if (currIsQuarterOrLonger || nextIsQuarterOrLonger) continue;

    curr.beamedWithNext = true;
    next.beamedWithPrev = true;

    if (isSixteenthGrid && currInBeat < eighthThreshold && nextInBeat < eighthThreshold) {
      curr.doubleBeamWithNext = true;
      next.doubleBeamWithPrev = true;
    }
  }

  return events;
}

/**
 * Parses an ASCII drum tab block into structured measures for SVG staff notation.
 * Returns `null` if the block contains no recognizable drum voice bars.
 */
export function parseDrumTabToMeasures(lines: string[]): DrumMeasure[] | null {
  let explicitTime: DrumTimeSignature | null = null;
  const voiceRows: { voice: DrumVoiceId; bars: string[] }[] = [];

  for (const line of lines) {
    const ts = isTimeSignatureLine(line);
    if (ts) {
      explicitTime = ts;
      continue;
    }
    const parsed = parseVoicePrefix(line);
    if (parsed) voiceRows.push(parsed);
  }

  if (!voiceRows.length) return null;

  const barCount = Math.max(...voiceRows.map(row => row.bars.length));
  if (barCount <= 0) return null;

  const measures: DrumMeasure[] = [];

  for (let barIdx = 0; barIdx < barCount; barIdx++) {
    const rawBars = voiceRows
      .map(row => ({ voice: row.voice, content: row.bars[barIdx] ?? '' }))
      .filter(item => item.content.length > 0);
    if (!rawBars.length) continue;

    const rawLength = Math.max(...rawBars.map(item => item.content.length));
    if (rawLength < 2) continue;

    const stepMaps = new Map<number, DrumHit[]>();
    for (const item of rawBars) {
      for (let i = 0; i < item.content.length; i++) {
        const ch = item.content[i]!;
        if (!HIT_CHARS.has(ch)) continue;
        const list = stepMaps.get(i) ?? [];
        list.push({
          voice: item.voice,
          symbol: ch,
          open: item.voice === 'HH' && (ch === 'o' || ch === 'O'),
          ghost: ch === 'g',
          accent: ch === 'X' || ch === 'O',
        });
        stepMaps.set(i, list);
      }
    }

    const timeSignature = inferTimeSignature(rawLength, explicitTime);
    const { totalSteps, hitsByStep } = compressGrid(stepMaps, rawLength, timeSignature);

    measures.push({
      timeSignature,
      totalSteps,
      upper: buildVoiceEvents(hitsByStep, totalSteps, timeSignature, voice => UPPER_VOICES.has(voice)),
      lower: buildVoiceEvents(hitsByStep, totalSteps, timeSignature, voice => LOWER_VOICES.has(voice)),
    });
  }

  return measures.length > 0 ? measures : null;
}
