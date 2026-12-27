import { ChevronDown } from 'lucide-react';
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
  const mode = /(?:m|min)$/.test(soundingKey) ? 'menor natural' : 'mayor';
  return (
    <details className="harmonic-degrees">
      <summary>
        <span>Grados armónicos</span>
        <span className="harmonic-degrees-key">{soundingKey}<ChevronDown aria-hidden="true" /></span>
      </summary>
      <div className="harmonic-degrees-body">
        <p className="harmonic-degrees-caption">Tonalidad {mode} · Acordes de la escala</p>
        <dl className="harmonic-degrees-grid" aria-label="Grados de la tonalidad">
          {degrees.map((degree, index) => (
            <div key={degree.number} className={degree.number === 1 ? 'is-tonic' : undefined}>
              <dt>{degree.roman}</dt>
              <dd>{degree.chord}</dd>
              {shapes[index] && <dd className="harmonic-degrees-shape" aria-label={`Con capo: ${shapes[index].chord}`}>{shapes[index].chord}</dd>}
            </div>
          ))}
        </dl>
        {shapes.length > 0 && <p className="harmonic-degrees-caption">Segunda fila: posiciones con capo {capo} ({playingKey}).</p>}
      </div>
    </details>
  );
}
