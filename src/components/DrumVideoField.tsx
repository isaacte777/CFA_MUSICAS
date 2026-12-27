import { useEffect, useId, useState } from 'react';
import { ChevronDown, Drum, Check } from 'lucide-react';
import { normalizeDrumVideoUrl } from '@/lib/drum-video';
import './drum-video.css';

export function DrumVideoField({ value, onChange, disabled = false, commitValidOnly = false }: {
  value: string; onChange: (value: string) => void; disabled?: boolean; commitValidOnly?: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const displayValue = commitValidOnly ? draft : value;
  const valid = normalizeDrumVideoUrl(displayValue);
  const invalid = Boolean(displayValue.trim() && !valid);
  function change(next: string) {
    if (disabled) return;
    setDraft(next);
    if (!commitValidOnly) onChange(next);
    else if (!next.trim() || normalizeDrumVideoUrl(next)) onChange(normalizeDrumVideoUrl(next));
  }
  return <details className="drum-cover-field">
    <summary>
      <span className="drum-cover-title"><span className="drum-cover-icon"><Drum aria-hidden="true" /></span><span>Cover de batería<small>Video específico del baterista</small></span></span>
      <span className="drum-cover-status">{valid ? <><Check aria-hidden="true" />Cargado</> : 'Opcional'}<ChevronDown aria-hidden="true" /></span>
    </summary>
    <div className="drum-cover-fields">
      <label htmlFor={id}>Enlace de YouTube para batería</label>
      <input id={id} type="text" inputMode="url" autoComplete="off" disabled={disabled} aria-invalid={invalid || undefined} aria-describedby={`${id}-hint`} value={displayValue} onChange={e => change(e.target.value)} placeholder="https://youtu.be/…" />
      <p id={`${id}-hint`} className={invalid ? 'drum-cover-error' : ''}>{invalid ? 'Ingresá un enlace de video válido de YouTube.' : 'Si no se carga, los bateristas verán el video principal.'}</p>
    </div>
  </details>;
}
