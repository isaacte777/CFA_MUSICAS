import { ArrowUp, ChevronDown, Music2, Pause, Play, Plus, Minus, SlidersHorizontal, Type, X } from 'lucide-react';
import { useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './ui/button';

export function LyricsToolsEdge({ open, onOpen, buttonRef }: {
  open: boolean; onOpen: () => void; buttonRef: RefObject<HTMLButtonElement | null>;
}) {
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const swallowClickUntil = useRef(0);
  return <Button variant="source" size="source" type="button" ref={buttonRef} className="lyrics-tools-edge"
    aria-label="Herramientas" aria-expanded={open} aria-controls="lyrics-mobile-tools"
    title="Herramientas: tocá o deslizá hacia la derecha"
    onClick={event => { if (!event.detail || performance.now() >= swallowClickUntil.current) onOpen(); }}
    onPointerDown={event => {
      if (open || !event.isPrimary || event.button !== 0) return;
      pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }}
    onPointerUp={event => {
      const start = pointer.current;
      pointer.current = null;
      if (start?.id !== event.pointerId) return;
      const dx = event.clientX - start.x, dy = Math.abs(event.clientY - start.y);
      if (Math.hypot(dx, dy) > 14) swallowClickUntil.current = performance.now() + 500;
      if (dx > 34 && dx > dy * 1.25) onOpen();
    }}
    onPointerCancel={() => { pointer.current = null; }}
    onLostPointerCapture={() => { pointer.current = null; }}>
    <SlidersHorizontal aria-hidden="true" />
  </Button>;
}

export function LyricsToolsPanel({ open, close, closeRef, children }: {
  open: boolean; close: () => void; closeRef: RefObject<HTMLButtonElement | null>; children: ReactNode;
}) {
  return <>
    <button type="button" aria-hidden="true" disabled={!open} tabIndex={-1} className="lyrics-tools-shade" onClick={close} />
    <aside id="lyrics-mobile-tools" className="lyrics-tools-drawer" aria-labelledby="lyrics-mobile-tools-title"
      aria-hidden={!open || undefined} inert={!open}>
      <header className="lyrics-tools-drawer-head">
        <div><span>Letra y acordes</span><h3 id="lyrics-mobile-tools-title">Herramientas</h3></div>
        <Button variant="source" size="source" type="button" aria-label="Cerrar herramientas" onClick={close} ref={closeRef}><X /></Button>
      </header>
      {/* Keep the visual contents in place until the CSS slide-out finishes.
          aria-hidden and inert already make the closed drawer non-interactive. */}
      {children}
    </aside>
  </>;
}

export function LyricsToolCard({ label, reading, children }: { label: string; reading?: boolean; children: ReactNode }) {
  return <section className="lyrics-tool-card" aria-label={label}>
    <h4><span>{reading ? <Type /> : <Music2 />}</span>{label}</h4>
    <div className="lyrics-tool-card-body">{children}</div>
  </section>;
}

export function LyricsToolOptions({ label, current, options, onChange }: {
  label: string; current: number; options: { value: number; label: string }[]; onChange: (value: number) => void;
}) {
  return <details className="lyrics-tool-options">
    <summary aria-label={label}><span>{options.find(option => option.value === current)?.label ?? '—'}</span><ChevronDown /></summary>
    <div className="lyrics-tool-options-grid" role="group" aria-label={`Opciones: ${label}`}>
      {options.map(option => <button type="button" key={option.value} aria-pressed={current === option.value}
        onClick={event => {
          const details = event.currentTarget.closest('details');
          onChange(option.value);
          if (details) { details.open = false; details.querySelector('summary')?.focus(); }
        }}>{option.label}</button>)}
    </div>
  </details>;
}

export function LyricsToolStep({ label, value, increment, decrement, min, max, children }: {
  label: string; value?: ReactNode; increment: () => void; decrement: () => void;
  min?: boolean; max?: boolean; children?: ReactNode;
}) {
  return <div className="lyrics-tool-step">
    <Button variant="source" size="source" type="button" aria-label={label === 'tono' ? 'Bajar medio tono' : label === 'letra' ? 'Reducir letra' : 'Bajar traste'} disabled={min} onClick={decrement}><Minus /></Button>
    {children ?? <output aria-live="polite">{value}</output>}
    <Button variant="source" size="source" type="button" aria-label={label === 'tono' ? 'Subir medio tono' : label === 'letra' ? 'Aumentar letra' : 'Subir traste'} disabled={max} onClick={increment}><Plus /></Button>
  </div>;
}

export function LyricsReadingActions({ playing, toggle, toStart }: { playing: boolean; toggle: () => void; toStart: () => void }) {
  return <div className="lyrics-tool-reading-buttons">
    <Button variant="source" size="source" type="button" aria-pressed={playing}
      aria-label={playing ? 'Pausar desplazamiento' : 'Iniciar desplazamiento'} onClick={toggle}
    >{playing ? <Pause /> : <Play />}{playing ? 'Pausar' : 'Auto-scroll'}</Button>
    <Button variant="source" size="source" type="button" aria-label="Volver al inicio" onClick={toStart}><ArrowUp />Inicio</Button>
  </div>;
}
