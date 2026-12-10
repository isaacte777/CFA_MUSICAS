import type { DrumHit, DrumMeasure, DrumStepEvent, DrumTimeSignature, DrumVoiceId } from '@/lib/drum-notation';

const STAFF_TOP = 32;
const LINE_GAP = 8;
const ROW_HEIGHT = 96;
const VIEW_WIDTH = 640;
const MEASURES_PER_ROW = 2;
const UPPER_BEAM_Y = 6;
const LOWER_BEAM_Y = 82;

const VOICE_Y: Record<DrumVoiceId, number> = {
  CC: 24,
  HH: 28,
  RC: 32,
  T1: 36,
  T2: 40,
  SD: 44,
  FT: 52,
  BD: 60,
  HF: 68,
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
          {hit.open && <circle className="drum-staff-open" cx={x} cy={y - 7.5} r={2.3} />}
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
      <text x={x} y={STAFF_TOP + 13}>{top}</text>
      <text x={x} y={STAFF_TOP + 29}>{bottom}</text>
    </g>
  );
}

function renderVoiceLayer(
  events: DrumStepEvent[],
  measureX: number,
  measureWidth: number,
  totalSteps: number,
  timeSignature: DrumTimeSignature,
  direction: 'up' | 'down',
) {
  if (!events.length) return null;
  const padLeft = 18;
  const padRight = 14;
  const usableWidth = Math.max(40, measureWidth - padLeft - padRight);
  const stepX = (step: number) => measureX + padLeft + (step / Math.max(1, totalSteps)) * usableWidth;

  const elements: React.ReactNode[] = [];
  const stemOffset = direction === 'up' ? 3.8 : -3.8;
  const beamY = direction === 'up' ? UPPER_BEAM_Y : LOWER_BEAM_Y;
  const secondBeamY = direction === 'up' ? UPPER_BEAM_Y + 4.5 : LOWER_BEAM_Y - 4.5;
  const beatsPerBar = timeSignature === '3/4' ? 3 : timeSignature === '2/4' || timeSignature === '6/8' ? 2 : 4;
  const beatSize = Math.max(1, totalSteps / beatsPerBar);
  const sixteenthLimit = beatSize / 2;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    const x = stepX(ev.step);
    const stemX = x + stemOffset;
    const ys = ev.hits.map(hit => VOICE_Y[hit.voice]);
    const anchorY = direction === 'up' ? Math.max(...ys) : Math.min(...ys);
    const isIsolatedShort = !ev.beamedWithPrev && !ev.beamedWithNext && ev.durationSteps < beatSize && beatSize > 1;
    const needsPartialDouble = (ev.beamedWithPrev || ev.beamedWithNext) && !ev.doubleBeamWithPrev && !ev.doubleBeamWithNext && ev.durationSteps < sixteenthLimit;

    elements.push(
      <g key={`ev-${direction}-${ev.step}`}>
        {ev.hits.map((hit, hitIdx) => renderHitNotehead(hit, x, `hit-${direction}-${ev.step}-${hitIdx}`))}
        <line className="drum-staff-stem" x1={stemX} x2={stemX} y1={anchorY} y2={beamY} />
        {isIsolatedShort && (
          <path
            className="drum-staff-flag"
            d={
              direction === 'up'
                ? `M ${stemX} ${beamY} q 6 4 4 11`
                : `M ${stemX} ${beamY} q 6 -4 4 -11`
            }
          />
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
      const nextX = stepX(events[i + 1]!.step) + stemOffset;
      elements.push(
        <line key={`beam1-${direction}-${ev.step}`} className="drum-staff-beam" x1={stemX} x2={nextX} y1={beamY} y2={beamY} />,
      );
      if (ev.doubleBeamWithNext) {
        elements.push(
          <line key={`beam2-${direction}-${ev.step}`} className="drum-staff-beam" x1={stemX} x2={nextX} y1={secondBeamY} y2={secondBeamY} />,
        );
      }
    }
  }

  return elements;
}

export function DrumStaffNotation({ measures }: { measures: DrumMeasure[] }) {
  const rows: DrumMeasure[][] = [];
  for (let i = 0; i < measures.length; i += MEASURES_PER_ROW) {
    rows.push(measures.slice(i, i + MEASURES_PER_ROW));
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
              {/* Five staff lines */}
              {Array.from({ length: 5 }, (_, lineIdx) => {
                const y = STAFF_TOP + lineIdx * LINE_GAP;
                return <line key={`line-${lineIdx}`} className="drum-staff-line" x1={10} x2={rowEnd} y1={y} y2={y} />;
              })}

              {/* Left border barline & neutral percussion clef */}
              <line className="drum-staff-bar" x1={10} x2={10} y1={STAFF_TOP} y2={STAFF_TOP + 4 * LINE_GAP} />
              <rect className="drum-staff-clef" x={18} y={STAFF_TOP + LINE_GAP} width={3.2} height={LINE_GAP * 2} rx={0.6} />
              <rect className="drum-staff-clef" x={24} y={STAFF_TOP + LINE_GAP} width={3.2} height={LINE_GAP * 2} rx={0.6} />

              {showTimeSig && rowMeasures[0] && renderTimeSignature(rowMeasures[0].timeSignature, 39)}

              {rowMeasures.map((measure, mIdx) => {
                const mX = contentStart + mIdx * measureWidth;
                const endX = mX + measureWidth;
                const isFinalMeasure = isLastRow && mIdx === rowMeasures.length - 1;

                return (
                  <g key={`m-${rowIdx}-${mIdx}`}>
                    {renderVoiceLayer(measure.upper, mX, measureWidth, measure.totalSteps, measure.timeSignature, 'up')}
                    {renderVoiceLayer(measure.lower, mX, measureWidth, measure.totalSteps, measure.timeSignature, 'down')}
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
