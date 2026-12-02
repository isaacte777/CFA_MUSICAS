import * as Popover from '@radix-ui/react-popover';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChordDiagram } from '@/components/ChordDiagram';

export function GuitarChordButton({ name, open, onOpenChange }: { name: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  return <Popover.Root open={open} onOpenChange={onOpenChange}>
    <Popover.Trigger asChild>
      <Button variant="source" size="source" className="chord-symbol chord-symbol-btn" title={`Ver cifra de ${name}`} aria-label={`Ver cifra de guitarra de ${name}`}><span className="chord-symbol-text">{name}</span></Button>
    </Popover.Trigger>
    <Popover.Content className="chord-diagram-panel" data-chord-popover side="bottom" align="center" sideOffset={8} collisionPadding={12} aria-label={`Diagrama de cifra de ${name}`}>
      <div className="chord-diagram-panel-head">
        <span className="chord-diagram-panel-title">Guitarra</span>
        <Popover.Close asChild><Button variant="source" size="source" className="chord-diagram-close" aria-label="Cerrar diagrama"><X className="icon" /></Button></Popover.Close>
      </div>
      <ChordDiagram name={name} />
      <Popover.Arrow className="chord-diagram-arrow" />
    </Popover.Content>
  </Popover.Root>;
}