import type { NormalizedMeasure, NormalizedTrack } from "@/lib/tab";
import { DrumGrid, TabGrid } from "./TabGrid";

interface TabMeasureProps {
  track: NormalizedTrack;
  measure: NormalizedMeasure;
  previous: NormalizedMeasure | null;
  active: boolean;
  onActivate: (measureNumber: number) => void;
  registerRef: (measureNumber: number, node: HTMLElement | null) => void;
}

function signatureLabel(measure: NormalizedMeasure): string {
  return `${measure.signature[0]}/${measure.signature[1]}`;
}

export function TabMeasure({
  track,
  measure,
  previous,
  active,
  onActivate,
  registerRef,
}: TabMeasureProps) {
  const showSignature =
    !previous ||
    previous.signature[0] !== measure.signature[0] ||
    previous.signature[1] !== measure.signature[1];
  const showKey = !previous || previous.keySignature.display !== measure.keySignature.display;
  const showTempo = !previous || previous.bpm !== measure.bpm;

  return (
    <article
      className={`tabv-measure ${active ? "is-active" : ""}`}
      aria-label={`Compás ${measure.number}`}
      ref={(node) => registerRef(measure.number, node)}
    >
      <header className="tabv-measure-head">
        <button
          type="button"
          className="tabv-measure-number"
          onClick={() => onActivate(measure.number)}
          title={`Centrar el compás ${measure.number}`}
          aria-current={active ? "true" : undefined}
        >
          {measure.number}
        </button>
        <div className="tabv-chips">
          {showSignature ? <span className="tabv-chip">{signatureLabel(measure)}</span> : null}
          {showKey ? (
            <span className="tabv-chip tabv-chip--key">{measure.keySignature.display}</span>
          ) : null}
          {showTempo ? <span className="tabv-chip tabv-chip--tempo">{measure.bpm} BPM</span> : null}
          {measure.clef ? <span className="tabv-chip tabv-chip--clef">{measure.clef}</span> : null}
          {measure.isRest ? <span className="tabv-chip tabv-chip--rest">silencio</span> : null}
        </div>
      </header>

      <div className="tabv-scroll">
        {track.isPercussion ? (
          <DrumGrid measure={measure} />
        ) : (
          <TabGrid track={track} measure={measure} />
        )}
      </div>
    </article>
  );
}
