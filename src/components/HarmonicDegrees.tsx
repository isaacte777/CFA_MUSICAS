import { ChevronDown, ListMusic } from 'lucide-react';
import { harmonicDegrees } from '@/lib/harmonic-degrees';
import './harmonic-degrees.css';

export function HarmonicDegrees({ soundingKey, playingKey, capo }: {
  soundingKey: string;
  playingKey: string;
  capo: number;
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
              <th scope="row"><span className="harmonic-degree-number">{degree.number}</span><span>{degree.roman}</span></th>
              <td>{degree.chord}</td>
              {shapes[index] && <td className="harmonic-degrees-shape">{shapes[index].chord}</td>}
            </tr>
          ))}</tbody>
        </table>
        {shapes.length > 0 && <p className="harmonic-degrees-caption">Capo {capo}: posiciones en <strong>{playingKey}</strong>.</p>}
      </div>
    </details>
  );
}
