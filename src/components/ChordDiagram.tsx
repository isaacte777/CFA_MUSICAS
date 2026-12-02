import { useMemo } from 'react';
import { getChordShape, type ChordShape } from '@/lib/chord-shapes';
import { chordNotes } from '@/lib/instrument-chords';

/**
 * Renders a guitar chord diagram: the six strings, the frets, the dot for
 * each finger position, finger-number labels, and open/muted markers.
 *
 * Given a chord name (e.g. "Am", "C/G"), it looks up the shape and draws it
 * so the user can see exactly how to position each finger.
 */
export function ChordDiagram({ name, size = 'md', instrumentLabel = 'Guitarra' }: { name: string; size?: 'sm' | 'md' | 'lg'; instrumentLabel?: string }) {
  const shape = useMemo(() => getChordShape(name), [name]);

  if (!shape) {
    const chord = chordNotes(name);
    return (
      <div className={`chord-diagram chord-diagram--${size} chord-diagram--empty`}>
        <div className="chord-diagram-name">{name}</div>
        {chord && <p className="instrument-chord-notes">{chord.notes.map(note => note.name).join(' · ')}</p>}
        <p className="chord-diagram-unavailable">{chord ? 'Sin digitación verificada para este acorde.' : 'Sin diagrama disponible para este acorde.'}</p>
      </div>
    );
  }

  return <ChordDiagramShape shape={shape} size={size} instrumentLabel={instrumentLabel} />;
}

function ChordDiagramShape({ shape, size, instrumentLabel }: { shape: ChordShape; size: 'sm' | 'md' | 'lg'; instrumentLabel: string }) {
  const { frets, fingers, barre, baseFret = 1 } = shape;

  const highestFret = Math.max(...frets.filter((f) => f > 0), baseFret);
  const rows = Math.min(5, Math.max(4, highestFret - baseFret + 1));
  const showNut = baseFret === 1;

  return (
    <div className={`chord-diagram chord-diagram--${size}`}>
      <div className="chord-diagram-name">{shape.name}</div>
      <svg className="chord-diagram-grid" viewBox="0 0 190 204" role="img" aria-label={`Posiciones de ${instrumentLabel.toLowerCase()} para ${shape.name}`}>
        <title>{frets.map((f, i) => `Cuerda ${6 - i}: ${f < 0 ? 'no tocar' : f === 0 ? 'al aire' : `traste ${f}, dedo ${fingers[i]}`}`).join('; ')}</title>
        {Array.from({ length: rows + 1 }, (_, r) => <line key={`fret-${r}`} className={r === 0 && showNut ? 'guitar-nut' : 'guitar-fret'} x1="35" x2="165" y1={30 + r * 30} y2={30 + r * 30} />)}
        {frets.map((f, i) => <g key={i}>
          <line className="guitar-string" x1={35 + i * 26} x2={35 + i * 26} y1="30" y2={30 + rows * 30} />
          <text className="guitar-marker" x={35 + i * 26} y="19">{f < 0 ? '×' : f === 0 ? '○' : ''}</text>
          <text className="guitar-string-name" x={35 + i * 26} y={49 + rows * 30}>{['E', 'A', 'D', 'G', 'B', 'e'][i]}</text>
        </g>)}
        {barre && <line className="guitar-barre" x1={35 + barre.from * 26} x2={35 + barre.to * 26} y1={45 + (barre.fret - baseFret) * 30} y2={45 + (barre.fret - baseFret) * 30} />}
        {Array.from({ length: rows }, (_, r) => <text key={r} className="guitar-fret-number" x="15" y={49 + r * 30}>{baseFret + r}</text>)}
        {frets.map((f, i) => f > 0 ? <g key={`finger-${i}`}>
          <circle className="guitar-dot" cx={35 + i * 26} cy={45 + (f - baseFret) * 30} r="10" />
          <text className="guitar-finger" x={35 + i * 26} y={49 + (f - baseFret) * 30}>{fingerLabel(fingers[i])}</text>
        </g> : null)}
      </svg>
      {barre && (
        <p className="chord-diagram-hint">
          {barre.from === 0 && barre.to === 5
            ? `Cejilla en el traste ${barre.fret} con el dedo 1.`
            : `Cejilla en el traste ${barre.fret} (cuerdas ${6 - barre.to}–${6 - barre.from}).`}
        </p>
      )}
      <dl className="guitar-finger-legend"><div><dt>1</dt><dd>Índice</dd></div><div><dt>2</dt><dd>Medio</dd></div><div><dt>3</dt><dd>Anular</dd></div><div><dt>4</dt><dd>Meñique</dd></div></dl>
      <p className="chord-diagram-hint">× No tocar · ○ Al aire{fingers.includes('T') ? ' · T Pulgar' : ''}</p>
    </div>
  );
}

function fingerLabel(finger: string | number | undefined): string {
  if (finger === 0 || finger === null || finger === undefined) return '';
  return String(finger);
}
