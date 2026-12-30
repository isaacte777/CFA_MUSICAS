import { memo, useMemo, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import type { Instrument } from '@/lib/instrument-chords';
import type { karaokePosition } from '@/lib/karaoke';
import { chordSegments, transposeChord, transposeKeyLine, type LyricsLine } from '@/lib/song-transposition';
import { romanChord } from '@/lib/harmonic-degrees';
import { GuitarChordButton } from './GuitarChordButton';

type Position = ReturnType<typeof karaokePosition>;

function highlight(text: string, column: number, position: Position) {
  if (!position) return text;
  const start = Math.max(0, position.start - column);
  const end = Math.min(text.length, position.end - column);
  if (start >= end) return text;
  return <>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

// Keep the rest of the sheet and its interactive diagrams stable as the word changes.
export const SongLine = memo(function SongLine({ line, index, position, chordShift, semitones, preferFlats,
  instrument, boundary, selectedChord, setSelectedChord, readingSection, romanKey }: {
  romanKey?: string;
  line: LyricsLine;
  readingSection?: boolean;
  index: number;
  position: Position;
  chordShift: number;
  semitones: number;
  preferFlats: boolean;
  instrument: Instrument;
  boundary: HTMLElement | null;
  selectedChord: string | null;
  setSelectedChord: Dispatch<SetStateAction<string | null>>;
}) {
  const segments = useMemo(() => chordSegments(line), [line]);
  const first = line.chords[0]?.column ?? 0;
  if (!segments.length) {
    const text = transposeKeyLine(line.text, semitones, preferFlats);
    return <div className="chord-prose" data-reading-line={index} data-reading-section={readingSection || undefined} data-reading-gap={!text.trim() || undefined} aria-current={position ? 'true' : undefined}>{highlight(text, 0, position) || '\u00a0'}</div>;
  }
  return <div className="chord-line" data-reading-line={index} aria-current={position ? 'true' : undefined}>
    {first > 0 && <span className="chord-segment">
      <span className="chord-symbol">{line.text.slice(0, first)}</span>
      <span>{highlight((line.verse ?? '').slice(0, first), 0, position)}</span>
    </span>}
    {segments.map((segment, j) => {
      const label = transposeChord(segment.text, chordShift, preferFlats);
      const display = romanKey ? romanChord(label, romanKey) : label;
      const id = `${index}-${j}`;
      return <span className={position?.chord === j ? 'chord-segment karaoke-chord' : 'chord-segment'} key={j} style={{ '--chord-segment-width': `${Math.max(segment.width, display.length + (segment.suffix?.length ?? 0) + 1)}ch` } as CSSProperties}>
        <span className="chord-symbol">
          <GuitarChordButton name={label} label={display} instrument={instrument} boundary={boundary} open={selectedChord === id}
            onOpenChange={open => setSelectedChord(c => open ? id : c === id ? null : c)} />{segment.suffix}
        </span>
        <span>{highlight(segment.verse, segment.column, position) || '\u00a0'}</span>
      </span>;
    })}
  </div>;
});
