import { ChevronLeft, ChevronRight, Drum, Guitar, MicVocal, Music4, Piano } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatClock, type NormalizedScore, type NormalizedTrack, type TrackKind } from "@/lib/tab";
import { cleanTrackName } from "./note-format";
import { TabMeasure } from "./TabMeasure";
import "@/components/tab/tab-viewer.css";

const KIND_LABELS: Record<TrackKind, string> = {
  guitar: "Guitarra",
  bass: "Bajo",
  drums: "Batería",
  piano: "Piano",
  vocal: "Voz",
  other: "Otra pista",
};

function TrackIcon({ kind }: { kind: TrackKind }) {
  if (kind === "drums") return <Drum className="tabv-icon" aria-hidden="true" />;
  if (kind === "piano") return <Piano className="tabv-icon" aria-hidden="true" />;
  if (kind === "vocal") return <MicVocal className="tabv-icon" aria-hidden="true" />;
  if (kind === "guitar" || kind === "bass")
    return <Guitar className="tabv-icon" aria-hidden="true" />;
  return <Music4 className="tabv-icon" aria-hidden="true" />;
}

function pickInitialTrack(tracks: readonly NormalizedTrack[]): number {
  return tracks.find((track) => track.noteCount > 0)?.partId ?? tracks[0]?.partId ?? 0;
}

interface TabViewerProps {
  score: NormalizedScore;
}

export function TabViewer({ score }: TabViewerProps) {
  const [partId, setPartId] = useState(() => pickInitialTrack(score.tracks));
  const [activeMeasure, setActiveMeasure] = useState(1);
  const measureRefs = useRef(new Map<number, HTMLElement>());

  const track = score.tracks.find((item) => item.partId === partId) ?? score.tracks[0] ?? null;

  useEffect(() => {
    setActiveMeasure(1);
  }, [partId]);

  const registerRef = useCallback((measureNumber: number, node: HTMLElement | null) => {
    if (node) measureRefs.current.set(measureNumber, node);
    else measureRefs.current.delete(measureNumber);
  }, []);

  const goToMeasure = useCallback(
    (measureNumber: number) => {
      const total = track?.measures.length ?? 0;
      if (total === 0) return;
      const clamped = Math.min(Math.max(1, Math.trunc(measureNumber)), total);
      setActiveMeasure(clamped);
      const node = measureRefs.current.get(clamped);
      if (node) node.scrollIntoView({ behavior: "smooth", block: "center" });
    },
    [track],
  );

  const primaryBpm = score.tempoMap[0]?.bpm ?? score.tempoBpm;
  const tempoChanges = score.tempoMap.length;

  return (
    <section className="tabv-root">
      <header className="tabv-hero">
        <div className="tabv-hero-text">
          <p className="tabv-eyebrow">Tablatura multipista</p>
          <h1 className="tabv-title">{score.title || "Sin título"}</h1>
          <p className="tabv-artist">{score.artist || "Artista desconocido"}</p>
        </div>
        <dl className="tabv-meta">
          <div>
            <dt>Tempo</dt>
            <dd>
              {primaryBpm} BPM
              {tempoChanges > 1 ? (
                <span className="tabv-meta-extra"> · {tempoChanges} cambios</span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt>Compases</dt>
            <dd>{score.measureCount}</dd>
          </div>
          <div>
            <dt>Duración</dt>
            <dd>{formatClock(score.durationSeconds)}</dd>
          </div>
          <div>
            <dt>Tonalidad</dt>
            <dd>{score.keySignature?.display ?? "—"}</dd>
          </div>
        </dl>
      </header>

      {score.metadataOnly ? (
        <p className="tabv-notice">
          Este JSON solo contiene metadatos. Carga el archivo con <code>partsData</code> para ver
          los compases.
        </p>
      ) : null}

      {score.warnings.length > 0 ? (
        <details className="tabv-warnings">
          <summary>
            {score.warnings.length} {score.warnings.length === 1 ? "aviso" : "avisos"} del archivo
          </summary>
          <ul>
            {score.warnings.slice(0, 12).map((warning, index) => (
              <li key={`${warning.code}-${index}`}>{warning.message}</li>
            ))}
          </ul>
        </details>
      ) : null}

      {track && track.measures.length > 0 ? (
        <>
          <div className="tabv-toolbar">
            <div className="tabv-tracks" role="tablist" aria-label="Pistas disponibles">
              {score.tracks.map((item) => {
                const selected = item.partId === track.partId;
                return (
                  <button
                    key={item.partId}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    className={`tabv-track ${selected ? "is-selected" : ""}`}
                    title={`${cleanTrackName(item.name)} · ${item.noteCount} notas`}
                    onClick={() => setPartId(item.partId)}
                  >
                    <TrackIcon kind={item.kind} />
                    <span className="tabv-track-name">{cleanTrackName(item.name)}</span>
                    {item.noteCount === 0 ? (
                      <span className="tabv-track-empty">sin notas</span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="tabv-jump">
              <button
                type="button"
                className="tabv-jump-button"
                onClick={() => goToMeasure(activeMeasure - 1)}
                disabled={activeMeasure <= 1}
                aria-label="Compás anterior"
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <label className="tabv-jump-label">
                <span>Compás</span>
                <select
                  value={activeMeasure}
                  onChange={(event) => goToMeasure(Number(event.target.value))}
                  aria-label="Saltar a un compás"
                >
                  {track.measures.map((measure) => (
                    <option key={measure.number} value={measure.number}>
                      {measure.number} de {track.measures.length}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="tabv-jump-button"
                onClick={() => goToMeasure(activeMeasure + 1)}
                disabled={activeMeasure >= track.measures.length}
                aria-label="Compás siguiente"
              >
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="tabv-track-info">
            <span className="tabv-track-title">{cleanTrackName(track.name)}</span>
            <span className="tabv-track-kind">{KIND_LABELS[track.kind]}</span>
            {track.tuningNames.length > 0 ? (
              <span className="tabv-tuning" title="Afinación de aguda a grave">
                {track.tuningNames.join(" · ")}
              </span>
            ) : null}
            <span className="tabv-track-notes">{track.noteCount} notas</span>
          </div>

          <div className="tabv-measures">
            {track.measures.map((measure, index) => (
              <TabMeasure
                key={`${track.partId}-${measure.index}`}
                track={track}
                measure={measure}
                previous={track.measures[index - 1] ?? null}
                active={measure.number === activeMeasure}
                onActivate={goToMeasure}
                registerRef={registerRef}
              />
            ))}
          </div>
        </>
      ) : (
        <p className="tabv-empty">Este archivo no tiene pistas con compases para mostrar.</p>
      )}
    </section>
  );
}
