import { Fragment } from "react";
import type {
  NormalizedBeat,
  NormalizedMeasure,
  NormalizedNote,
  NormalizedTrack,
  NormalizedVoice,
} from "@/lib/tab";
import { formatBend, noteTitle, slideGlyph } from "./note-format";

interface BeamRun {
  start: number;
  end: number;
}

function beamRuns(beats: readonly NormalizedBeat[]): BeamRun[] {
  const runs: BeamRun[] = [];
  let open: number | null = null;
  beats.forEach((beat, index) => {
    if (beat.beam === "start") open = index;
    if (beat.beam === "stop" && open !== null) {
      runs.push({ start: open, end: index });
      open = null;
    }
  });
  return runs;
}

function NoteCell({ note }: { note: NormalizedNote }) {
  const title = noteTitle(note);
  return (
    <span className={`tabv-note ${note.dead ? "is-dead" : ""}`} title={title} aria-label={title}>
      <span className="tabv-fret">{note.dead ? "×" : note.fret}</span>
      {note.bend ? <sup className="tabv-technique">b{formatBend(note.bend.semitones)}</sup> : null}
      {note.slide ? (
        <span className="tabv-technique tabv-technique--slide">{slideGlyph(note.slide)}</span>
      ) : null}
      {note.tie ? <span className="tabv-technique tabv-technique--tie">~</span> : null}
      {note.legato ? <span className="tabv-technique">h</span> : null}
    </span>
  );
}

function VoiceGrid({ track, voice }: { track: NormalizedTrack; voice: NormalizedVoice }) {
  const beats = voice.beats;
  const highestString = beats.reduce(
    (max, beat) =>
      beat.notes.reduce((inner, note) => Math.max(inner, Math.trunc(note.string ?? -1)), max),
    -1,
  );
  const strings = Math.max(track.stringCount, track.tuningNames.length, highestString + 1, 1);
  const beams = beamRuns(beats);

  return (
    <div
      className="tabv-grid"
      style={{
        gridTemplateColumns: `var(--tabv-axis) repeat(${Math.max(beats.length, 1)}, minmax(var(--tabv-beat-min), 1fr))`,
      }}
      role="group"
      aria-label={`Voz ${voice.index + 1}`}
    >
      <span className="tabv-axis" style={{ gridRow: 1, gridColumn: 1 }} aria-hidden="true" />
      {beats.map((beat, index) => (
        <span
          key={`badge-${index}`}
          className={`tabv-badges ${beat.palmMute ? "is-pm" : ""}`}
          style={{ gridRow: 1, gridColumn: index + 2 }}
        >
          {beat.palmMute ? "PM" : ""}
        </span>
      ))}

      {Array.from({ length: strings }, (_, string) => {
        const row = string + 2;
        return (
          <Fragment key={`string-${string}`}>
            <span className="tabv-string-label" style={{ gridRow: row, gridColumn: 1 }}>
              {track.tuningNames[string] ?? ""}
            </span>
            {beats.map((beat, index) => (
              <span
                key={`cell-${string}-${index}`}
                className={`tabv-cell ${beat.isRest ? "is-rest" : ""}`}
                style={{ gridRow: row, gridColumn: index + 2 }}
              >
                {beat.notes
                  .filter((note) => Math.trunc(note.string ?? -1) === string)
                  .map((note, noteIndex) => (
                    <NoteCell key={`note-${noteIndex}`} note={note} />
                  ))}
              </span>
            ))}
          </Fragment>
        );
      })}

      {beams.map((run, index) => (
        <span
          key={`beam-${index}`}
          className="tabv-beam"
          style={{
            gridRow: strings + 2,
            gridColumn: `${run.start + 2} / ${run.end + 3}`,
          }}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function TabGrid({
  track,
  measure,
}: {
  track: NormalizedTrack;
  measure: NormalizedMeasure;
}) {
  const voices = measure.voices.filter((voice) => voice.beats.length > 0);
  if (voices.length === 0) return <p className="tabv-silence">Compás en silencio</p>;
  return (
    <div className="tabv-voices">
      {voices.map((voice) => (
        <VoiceGrid key={`voice-${voice.index}`} track={track} voice={voice} />
      ))}
    </div>
  );
}

export function DrumGrid({ measure }: { measure: NormalizedMeasure }) {
  const voice = measure.voices.find((item) => item.beats.some((beat) => beat.notes.length > 0));
  if (!voice) return <p className="tabv-silence">Compás en silencio</p>;

  const beats = voice.beats;
  const rows = new Map<number, { short: string; name: string }>();
  for (const beat of beats) {
    for (const note of beat.notes) {
      if (note.drum && !rows.has(note.drum.midi)) {
        rows.set(note.drum.midi, { short: note.drum.short, name: note.drum.name });
      }
    }
  }
  const ordered = [...rows.entries()].sort((a, b) => b[0] - a[0]);

  return (
    <div
      className="tabv-grid tabv-grid--drums"
      style={{
        gridTemplateColumns: `var(--tabv-axis) repeat(${Math.max(beats.length, 1)}, minmax(var(--tabv-beat-min), 1fr))`,
      }}
      role="group"
      aria-label="Batería"
    >
      <span className="tabv-axis" style={{ gridRow: 1, gridColumn: 1 }} aria-hidden="true" />
      {beats.map((beat, index) => (
        <span
          key={`drum-badge-${index}`}
          className={`tabv-badges ${beat.palmMute ? "is-pm" : ""}`}
          style={{ gridRow: 1, gridColumn: index + 2 }}
        >
          {beat.palmMute ? "PM" : ""}
        </span>
      ))}

      {ordered.map(([midi, drum], rowIndex) => {
        const row = rowIndex + 2;
        return (
          <Fragment key={`drum-${midi}`}>
            <span
              className="tabv-string-label tabv-string-label--drum"
              style={{ gridRow: row, gridColumn: 1 }}
              title={drum.name}
            >
              {drum.short}
            </span>
            {beats.map((beat, index) => {
              const hit = beat.notes.some((note) => note.drum?.midi === midi);
              return (
                <span
                  key={`drum-cell-${midi}-${index}`}
                  className={`tabv-cell tabv-cell--drum ${hit ? "is-hit" : ""}`}
                  style={{ gridRow: row, gridColumn: index + 2 }}
                >
                  {hit ? <span className="tabv-hit" aria-label={drum.name} /> : null}
                </span>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}
