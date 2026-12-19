import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { SongForm } from '@/components/SongForm';
import type { LibrarySong } from '@/lib/library-data';
import './catalog-song-editor.css';

export function CatalogSongEditorDialog({ song, scope, onSave, onClose, onReturnFocus }: {
  song: LibrarySong;
  scope: string;
  onSave: (input: Omit<LibrarySong, 'id' | 'updatedAt'>) => void | Promise<void>;
  onClose: () => void;
  onReturnFocus: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [saving, setSaving] = useState(false);
  return <Dialog.Root open onOpenChange={open => { if (!open && !saving) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="overlay lyrics-overlay rep-catalog-editor-overlay">
        <Dialog.Content aria-modal="true" className="lyrics-modal lyrics-editor rep-catalog-editor-dialog"
          onPointerDownOutside={event => event.preventDefault()}
          onEscapeKeyDown={event => { if (saving) event.preventDefault(); }}
          onOpenAutoFocus={event => { event.preventDefault(); title.current?.focus({ preventScroll: true }); }}
          onCloseAutoFocus={event => { event.preventDefault(); onReturnFocus(); }}>
          <Dialog.Title asChild><h2 ref={title} tabIndex={-1} className="sr-only">Editar {song.name}</h2></Dialog.Title>
          <Dialog.Description className="sr-only">Cambios en {scope.toLowerCase()}.</Dialog.Description>
          <Dialog.Close type="button" className="lyrics-close rep-catalog-editor-close" aria-label="Cerrar edición" disabled={saving}>
            <X className="icon" aria-hidden="true" />
          </Dialog.Close>
          <SongForm song={song} scope={scope} focusName={false} onCancel={onClose} onSave={async input => {
            setSaving(true);
            try { await onSave(input); }
            finally { setSaving(false); }
          }} />
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  </Dialog.Root>;
}
