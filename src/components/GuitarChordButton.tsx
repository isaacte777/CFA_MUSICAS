import * as Popover from '@radix-ui/react-popover';
import { useRef } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { InstrumentChordDiagram } from '@/components/InstrumentChordDiagram';
import { instrumentLabel, type Instrument } from '@/lib/instrument-chords';

export function GuitarChordButton({ name, label, open, onOpenChange, boundary, instrument = 'guitar' }: { name: string; label?: string; open: boolean; onOpenChange: (open: boolean) => void; boundary?: HTMLElement | null; instrument?: Instrument }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  return <Popover.Root open={open} onOpenChange={onOpenChange}>
    <Popover.Trigger asChild>
      <Button ref={triggerRef} variant="source" size="source" className="chord-symbol chord-symbol-btn" title={`Ver cifra de ${name}`} aria-label={`Ver cifra de ${instrumentLabel(instrument).toLowerCase()} de ${name}`}><span className="chord-symbol-text">{label ?? name}</span></Button>
    </Popover.Trigger>
    <Popover.Content className="chord-diagram-panel" data-instrument={instrument} data-chord-popover side="right" align="start" sideOffset={6} collisionPadding={8} onCloseAutoFocus={event => { event.preventDefault(); triggerRef.current?.focus({ preventScroll: true }); }} {...(boundary ? { collisionBoundary: boundary } : {})} aria-label={`Diagrama de cifra de ${name}`}>
      <div className="chord-diagram-panel-head">
        <span className="chord-diagram-panel-title">{instrumentLabel(instrument)}</span>
        <Popover.Close asChild><Button variant="source" size="source" className="chord-diagram-close" aria-label="Cerrar diagrama"><X className="icon" /></Button></Popover.Close>
      </div>
      <InstrumentChordDiagram name={name} instrument={instrument} />
      <Popover.Arrow className="chord-diagram-arrow" />
    </Popover.Content>
  </Popover.Root>;
}
