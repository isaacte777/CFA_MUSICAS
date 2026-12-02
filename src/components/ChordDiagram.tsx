import { useMemo } from 'react';
import { getChordShape, type ChordShape } from '@/lib/chord-shapes';

/**
 * Renders a guitar chord diagram: the six strings, the frets, the dot for
 * each finger position, finger-number labels, and open/muted markers.
 *
 * Given a chord name (e.g. "Am", "C/G"), it looks up the shape and draws it
 * so the user can see exactly how to position each finger.
 */
export function ChordDiagram({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const shape = useMemo(() => getChordShape(name), [name]);

  if (!shape) {
    return (
      <div className={`chord-diagram chord-diagram--${size} chord-diagram--empty`}>
        <div className="chord-diagram-name">{name}</div>
        <p className="chord-diagram-unavailable">Sin diagrama disponible para este acorde.</p>
      </div>
    );
  }

  return <ChordDiagramShape shape={shape} size={size} />;
}

function ChordDiagramShape({ shape, size }: { shape: ChordShape; size: 'sm' | 'md' | 'lg' }) {
  const { frets, fingers, barre, baseFret = 1 } = shape;

  // Number of fret rows to draw: enough to cover the highest pressed fret,
  // with a little headroom, capped so the diagram stays compact.
  const highestFret = Math.max(...frets.filter((f) => f > 0), baseFret);
  const rows = Math.min(5, Math.max(4, highestFret - baseFret + 1));
  const showNut = baseFret === 1;

  return (
    <div className={`chord-diagram chord-diagram--${size}`}>
      <div className="chord-diagram-name">{shape.name}</div>
      <div className="chord-diagram-grid" role="img" aria-label={`Cifras de guitarra para ${shape.name}`}>
        {/* String labels row (open/muted markers sit above the nut) */}
        <div className="chord-row chord-row--markers">
          {frets.map((f, i) => (
            <span key={i} className="chord-marker">
              {f === -1 ? '×' : f === 0 ? '○' : ''}
            </span>
          ))}
        </div>

        {/* Fret rows */}
        <div className="chord-body">
          {/* Nut or starting-fret label */}
          <div className={`chord-row chord-row--nut ${showNut ? 'is-nut' : ''}`}>
            <span className="chord-fret-label">{showNut ? '' : baseFret}</span>
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className="chord-cell">
                {showNut ? '' : ''}
              </span>
            ))}
          </div>
          {Array.from({ length: rows }, (_, r) => {
            const fretNumber = baseFret + r;
            return (
              <div key={r} className="chord-row chord-row--fret">
                <span className="chord-fret-label">{r === 0 && !showNut ? baseFret : fretNumber}</span>
                {frets.map((f, i) => {
                  const isDot = f === fretNumber;
                  const finger = fingers[i];
                  return (
                    <span key={i} className="chord-cell">
                      {isDot && <span className="chord-dot">{fingerLabel(finger) || ''}</span>}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* String names row */}
        <div className="chord-row chord-row--strings">
          {['E', 'A', 'D', 'G', 'B', 'e'].map((s, i) => (
            <span key={i} className="chord-string-label">{s}</span>
          ))}
        </div>
      </div>
      {barre && (
        <p className="chord-diagram-hint">
          {barre.from === 0 && barre.to === 5
            ? `Pulsadón en el traste ${barre.fret} con el dedo 1.`
            : `Pulsadón en el traste ${barre.fret} (cuerdas ${barre.from + 1}–${barre.to + 1}).`}
        </p>
      )}
    </div>
  );
}

function fingerLabel(finger: string | number | undefined): string {
  if (finger === 0 || finger === null || finger === undefined) return '';
  return String(finger);
}
