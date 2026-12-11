import type { DrumHit, DrumMeasure, DrumStepEvent, DrumTimeSignature, DrumVoiceId } from '@/lib/drum-notation';
import type { DrumNotationPlayheadPosition } from '@/lib/drum-playhead';

const STAFF_TOP = 26;
const LINE_GAP = 8;
const ROW_HEIGHT = 96;
const VIEW_WIDTH = 640;
const MEASURES_PER_ROW = 2;
const BOTTOM_BEAM_Y = 76;

const VOICE_Y: Record<DrumVoiceId, number> = {
  CC: 18,
  HH: 22,
  RC: 26,
  T1: 30,
  T2: 34,
  SD: 38,
  FT: 46,
  BD: 54,
  HF: 62,
};

function isCymbalVoice(voice: DrumVoiceId): boolean {
  return voice === 'CC' || voice === 'HH' || voice === 'RC' || voice === 'HF';
}

function renderHitNotehead(hit: DrumHit, x: number, key: string) {
  const y = VOICE_Y[hit.voice];
  const cymbal = isCymbalVoice(hit.voice);
  return (
    <g key={key}>
      {hit.voice === 'CC' && <line className="drum-staff-ledger" x1={x - 7} x2={x + 7} y1={y} y2={y} />}
      {cymbal ? (
        <>
          <line className="drum-staff-x" x1={x - 3.6} x2={x + 3.6} y1={y - 3.6} y2={y + 3.6} />
          <line className="drum-staff-x" x1={x - 3.6} x2={x + 3.6} y1={y + 3.6} y2={y - 3.6} />
          {hit.voice === 'CC' && (
            <line className="drum-staff-x" x1={x} x2={x} y1={y - 4.4} y2={y + 4.4} />
          )}
          {hit.open && <circle className="drum-staff-open" cx={x} cy={y} r={5.2} />}
        </>
      ) : (
        <ellipse
          className={hit.ghost ? 'drum-staff-ghost' : 'drum-staff-head'}
          cx={x}
          cy={y}
          rx={hit.ghost ? 3.2 : 4.2}
          ry={hit.ghost ? 2.4 : 3.1}
          transform={`rotate(-18 ${x} ${y})`}
        />
      )}
    </g>
  );
}

function renderTimeSignature(ts: DrumTimeSignature, x: number) {
  const [top = '4', bottom = '4'] = ts.split('/');
  return (
    <g className="drum-staff-timesig" aria-label={`Compás ${ts}`}>
      <text x={x} y={STAFF_TOP + 14}>{top}</text>
      <text x={x} y={STAFF_TOP + 30}>{bottom}</text>
    </g>
  );
}

/**
 * Merges upper (cymbal/snare/tom) and lower (kick/pedal) events by quantized step
 * into Songsterr-style single downward stems with bottom rhythmic beams.
 */
function mergeMeasureEvents(measure: DrumMeasure): DrumStepEvent[] {
  const stepMap = new Map<number, DrumHit[]>();
  for (const ev of [...measure.upper, ...measure.lower]) {
    const existing = stepMap.get(ev.step) ?? [];
    existing.push(...ev.hits);
    stepMap.set(ev.step, existing);
  }
  const steps = Array.from(stepMap.keys()).sort((a, b) => a - b);
  if (!steps.length) return [];

  const totalSteps = measure.totalSteps;
  const ts = measure.timeSignature;
  const beatsPerBar = ts === '3/4' ? 3 : ts === '2/4' || ts === '6/8' ? 2 : 4;
  const beatSize = Math.max(1, Math.round(totalSteps / beatsPerBar));
  const eighthThreshold = Math.max(1, Math.round(totalSteps / (ts === '6/8' ? 6 : ts === '3/4' ? 6 : ts === '2/4' ? 4 : 8)));
  const isSubdividedBar =
    (ts === '4/4' && totalSteps >= 8) ||
    (ts === '6/8' && totalSteps >= 6) ||
    (ts === '3/4' && totalSteps >= 6) ||
    (ts === '2/4' && totalSteps >= 4);
  const isSixteenthGrid =
    (ts === '4/4' && totalSteps >= 16) ||
    (ts === '3/4' && totalSteps >= 12) ||
    (ts === '6/8' && totalSteps >= 12) ||
    (ts === '2/4' && totalSteps >= 8);

  const events: DrumStepEvent[] = steps.map((step, idx) => ({
    step,
    durationSteps: Math.max(1, (steps[idx + 1] ?? totalSteps) - step),
    hits: stepMap.get(step) ?? [],
    beamedWithPrev: false,
    beamedWithNext: false,
    doubleBeamWithPrev: false,
    doubleBeamWithNext: false,
  }));

  if (!isSubdividedBar) return events;

  for (let i = 0; i < events.length - 1; i++) {
    const curr = events[i]!;
    const next = events[i + 1]!;
    const currBeat = Math.floor(curr.step / beatSize);
    const nextBeat = Math.floor(next.step / beatSize);
    if (currBeat !== nextBeat) continue;

    const currInBeat = Math.min(curr.durationSteps, (currBeat + 1) * beatSize - curr.step);
    const nextInBeat = Math.min(next.durationSteps, (nextBeat + 1) * beatSize - next.step);
    if ((currInBeat >= beatSize && beatSize > 1) || (nextInBeat >= beatSize && beatSize > 1)) continue;

    curr.beamedWithNext = true;
    next.beamedWithPrev = true;

    if (isSixteenthGrid && currInBeat < eighthThreshold && nextInBeat < eighthThreshold) {
      curr.doubleBeamWithNext = true;
      next.doubleBeamWithPrev = true;
    }
  }

  return events;
}

function renderUnifiedMeasureEvents(
  measure: DrumMeasure,
  measureX: number,
  measureWidth: number,
) {
  const events = mergeMeasureEvents(measure);
  if (!events.length) return null;

  const padLeft = 18;
  const padRight = 14;
  const usableWidth = Math.max(40, measureWidth - padLeft - padRight);
  const stepX = (step: number) => measureX + padLeft + (step / Math.max(1, measure.totalSteps)) * usableWidth;

  const elements: React.ReactNode[] = [];
  const secondBeamY = BOTTOM_BEAM_Y - 4.5;
  const beatsPerBar = measure.timeSignature === '3/4' ? 3 : measure.timeSignature === '2/4' || measure.timeSignature === '6/8' ? 2 : 4;
  const beatSize = Math.max(1, measure.totalSteps / beatsPerBar);
  const sixteenthLimit = beatSize / 2;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    const x = stepX(ev.step);
    const stemX = x - 3.8;
    const ys = ev.hits.map(hit => VOICE_Y[hit.voice]);
    const topY = Math.min(...ys);
    const isIsolatedShort = !ev.beamedWithPrev && !ev.beamedWithNext && ev.durationSteps < beatSize && beatSize > 1;
    const needsPartialDouble =
      (ev.beamedWithPrev || ev.beamedWithNext) &&
      !ev.doubleBeamWithPrev &&
      !ev.doubleBeamWithNext &&
      ev.durationSteps < sixteenthLimit;

    elements.push(
      <g key={`ev-${ev.step}`}>
        {ev.hits.map((hit, hitIdx) => renderHitNotehead(hit, x, `hit-${ev.step}-${hitIdx}`))}
        <line className="drum-staff-stem" x1={stemX} x2={stemX} y1={topY} y2={BOTTOM_BEAM_Y} />
        {isIsolatedShort && (
          <path className="drum-staff-flag" d={`M ${stemX} ${BOTTOM_BEAM_Y} q 6 -4 4 -11`} />
        )}
        {needsPartialDouble && (
          <line
            className="drum-staff-beam"
            x1={ev.beamedWithPrev && !ev.beamedWithNext ? stemX - 7 : stemX}
            x2={ev.beamedWithPrev && !ev.beamedWithNext ? stemX : stemX + 7}
            y1={secondBeamY}
            y2={secondBeamY}
          />
        )}
      </g>,
    );

    if (ev.beamedWithNext && events[i + 1]) {
      const nextStemX = stepX(events[i + 1]!.step) - 3.8;
      elements.push(
        <line key={`beam1-${ev.step}`} className="drum-staff-beam" x1={stemX} x2={nextStemX} y1={BOTTOM_BEAM_Y} y2={BOTTOM_BEAM_Y} />,
      );
      if (ev.doubleBeamWithNext) {
        elements.push(
          <line key={`beam2-${ev.step}`} className="drum-staff-beam" x1={stemX} x2={nextStemX} y1={secondBeamY} y2={secondBeamY} />,
        );
      }
    }
  }

  return elements;
}

export function DrumStaffNotation({
  measures,
  playhead = null,
}: {
  measures: DrumMeasure[];
  playhead?: DrumNotationPlayheadPosition | null;
}) {
  const rows: { measure: DrumMeasure; number: number }[][] = [];
  for (let i = 0; i < measures.length; i += MEASURES_PER_ROW) {
    rows.push(
      measures.slice(i, i + MEASURES_PER_ROW).map((measure, offset) => ({
        measure,
        number: i + offset + 1,
      })),
    );
  }

  const totalHeight = rows.length * ROW_HEIGHT;

  return (
    <div className="drum-staff-wrap">
      <svg
        className="drum-staff-svg"
        viewBox={`0 0 ${VIEW_WIDTH} ${totalHeight}`}
        role="img"
        aria-label={`Partitura de batería en compás ${measures[0]?.timeSignature ?? '4/4'}`}
      >
        {rows.map((rowMeasures, rowIdx) => {
          const offsetY = rowIdx * ROW_HEIGHT;
          const showTimeSig = rowIdx === 0;
          const contentStart = showTimeSig ? 54 : 34;
          const rowEnd = VIEW_WIDTH - 10;
          const measureWidth = (rowEnd - contentStart) / rowMeasures.length;
          const isLastRow = rowIdx === rows.length - 1;

          return (
            <g key={`row-${rowIdx}`} transform={`translate(0, ${offsetY})`}>
              {Array.from({ length: 5 }, (_, lineIdx) => {
                const y = STAFF_TOP + lineIdx * LINE_GAP;
                return <line key={`line-${lineIdx}`} className="drum-staff-line" x1={10} x2={rowEnd} y1={y} y2={y} />;
              })}

              <line className="drum-staff-bar" x1={10} x2={10} y1={STAFF_TOP} y2={STAFF_TOP + 4 * LINE_GAP} />
              <rect className="drum-staff-clef" x={18} y={STAFF_TOP + LINE_GAP} width={3.2} height={LINE_GAP * 2} rx={0.6} />
              <rect className="drum-staff-clef" x={24} y={STAFF_TOP + LINE_GAP} width={3.2} height={LINE_GAP * 2} rx={0.6} />

              {showTimeSig && rowMeasures[0] && renderTimeSignature(rowMeasures[0].measure.timeSignature, 39)}

              {rowMeasures.map((entry, mIdx) => {
                const mX = contentStart + mIdx * measureWidth;
                const endX = mX + measureWidth;
                const isFinalMeasure = isLastRow && mIdx === rowMeasures.length - 1;
                const cursorX = playhead?.measureIndex === entry.number - 1
                  ? mX + 18 + playhead.progress * Math.max(1, measureWidth - 32)
                  : null;

                return (
                  <g key={`m-${entry.number}`}>
                    <text className="drum-staff-measure-num" x={mX + 3} y={STAFF_TOP - 8}>
                      {entry.number}
                    </text>
                    {renderUnifiedMeasureEvents(entry.measure, mX, measureWidth)}
                    {cursorX !== null && (
                      <g className="drum-staff-playhead" aria-hidden="true">
                        <line x1={cursorX} x2={cursorX} y1={STAFF_TOP - 4} y2={STAFF_TOP + 4 * LINE_GAP + 4} />
                        <circle cx={cursorX} cy={STAFF_TOP - 4} r={3.5} />
                      </g>
                    )}
                    {isFinalMeasure ? (
                      <>
                        <line className="drum-staff-bar" x1={endX - 4.5} x2={endX - 4.5} y1={STAFF_TOP} y2={STAFF_TOP + 4 * LINE_GAP} />
                        <line className="drum-staff-bar-heavy" x1={endX} x2={endX} y1={STAFF_TOP} y2={STAFF_TOP + 4 * LINE_GAP} />
                      </>
                    ) : (
                      <line className="drum-staff-bar" x1={endX} x2={endX} y1={STAFF_TOP} y2={STAFF_TOP + 4 * LINE_GAP} />
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
