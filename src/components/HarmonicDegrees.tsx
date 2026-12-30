import { ChevronDown, ListMusic, Check, ScrollText } from 'lucide-react';
import { harmonicDegrees } from '@/lib/harmonic-degrees';
import './harmonic-degrees.css';

type DegreeKeys = { soundingKey: string; playingKey: string; capo: number };

export const allDegreeNumbers = [1, 2, 3, 4, 5, 6, 7];

export function HarmonicDegrees({ soundingKey, playingKey, capo, selected, onSelect, inReading, onToggleReading }: DegreeKeys & {
  selected?: number[];
  onSelect?: (number: number) => void;
  inReading?: boolean;
  onToggleReading?: () => void;
}) {
  const degrees = harmonicDegrees(soundingKey);
  if (!degrees.length) return null;
  const shapes = capo ? harmonicDegrees(playingKey) : [];
  const mode = /(?:m|min)$/.test(soundingKey) ? 'Menor natural' : 'Mayor';
  return (
    <details className="harmonic-degrees">
      <summary>
        <span className="harmonic-degrees-title">
          <span className="harmonic-degrees-icon"><ListMusic aria-hidden="true" /></span>
          <span>Grados armónicos<small>Escala de la tonalidad</small></span>
        </span>
        <span className="harmonic-degrees-key"><strong>{soundingKey}</strong><ChevronDown aria-hidden="true" /></span>
      </summary>
      <div className="harmonic-degrees-body">
        <div className="harmonic-degrees-context"><span>{mode}</span><span>7 grados</span></div>
        <table className="harmonic-degrees-table" aria-label="Grados de la tonalidad">
          <thead><tr><th scope="col">Grado</th><th scope="col">Acorde</th>{shapes.length > 0 && <th scope="col">Capo {capo}</th>}</tr></thead>
          <tbody>{degrees.map((degree, index) => (
            <tr key={degree.number} className={degree.number === 1 ? 'is-tonic' : undefined}>
              <th scope="row">{onSelect && <button type="button" className="harmonic-degree-check" aria-label={`Seleccionar grado ${degree.number} (${degree.roman})`} aria-pressed={selected?.includes(degree.number) ?? true} onClick={() => onSelect(degree.number)}>{(selected?.includes(degree.number) ?? true) && <Check aria-hidden="true" />}</button>}<span className="harmonic-degree-number">{degree.number}</span><span>{degree.roman}</span></th>
              <td>{degree.chord}</td>
              {shapes[index] && <td className="harmonic-degrees-shape">{shapes[index].chord}</td>}
            </tr>
          ))}</tbody>
        </table>
        {shapes.length > 0 && <p className="harmonic-degrees-caption">Capo {capo}: posiciones en <strong>{playingKey}</strong>.</p>}
        {onToggleReading && <button type="button" className="harmonic-degrees-reading-button" aria-pressed={Boolean(inReading)} disabled={!inReading && selected?.length === 0} onClick={onToggleReading}>
          {inReading ? <ScrollText aria-hidden="true" /> : <ListMusic aria-hidden="true" />}
          {inReading ? 'Volver a letras y acordes' : 'Mostrar selección en la canción'}
        </button>}
      </div>
    </details>
  );
}

/** A personal reference to the chosen diatonic triads, not a song transcription. */
export function HarmonicReading({ soundingKey, playingKey, capo, selected, onClose }: DegreeKeys & {
  selected: number[];
  onClose: () => void;
}) {
  const degrees = harmonicDegrees(soundingKey).filter(degree => selected.includes(degree.number));
  const shapes = capo ? harmonicDegrees(playingKey) : [];
  return <section className="harmonic-reading" aria-label="Grados armónicos seleccionados">
    <div className="harmonic-reading-head">
      <div className="harmonic-reading-info"><span className="harmonic-reading-kicker">Grados armónicos</span><div className="harmonic-reading-keyline"><h3>Tonalidad <strong>{soundingKey}</strong></h3><span className="harmonic-reading-count">{degrees.length}/7</span></div></div>
      <button type="button" className="harmonic-degrees-reading-button harmonic-reading-return" onClick={onClose} aria-label="Ver letras y acordes"><ScrollText aria-hidden="true" /><span className="harmonic-return-full">Ver letras y acordes</span><span className="harmonic-return-short" aria-hidden="true">Letra</span></button>
    </div>
    {capo > 0 && <p className="harmonic-reading-capo">Capo {capo} · posiciones en <strong>{playingKey}</strong></p>}
    <div className="harmonic-reading-grid" data-count={degrees.length}>
      {degrees.map(degree => <div className={`harmonic-reading-card${degree.number === 1 ? " is-tonic" : ""}`} key={degree.number}>
        <span className="harmonic-reading-degree"><span className="harmonic-reading-number">{degree.number}</span><b>{degree.roman}</b></span>
        <strong>{degree.chord}</strong>
        {shapes[degree.number - 1] && <small>Capo: {shapes[degree.number - 1].chord}</small>}
      </div>)}
    </div>
    {!degrees.length && <p>Seleccioná al menos un grado en Herramientas.</p>}
  </section>;
}
