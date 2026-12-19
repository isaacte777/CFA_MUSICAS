import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { CalendarDays, Pencil, Trash2, X } from 'lucide-react';
import { SongForm } from '@/components/SongForm';
import { longDate, parseDate, type Song } from '@/lib/cfa-data';
import type { SongOccurrence } from '@/lib/repertorio-song-sources';
import './repertoire-song-sources.css';

type Source = { title: string; detail: string; song: Song; occurrence?: SongOccurrence };
type Selection = { source: Source; action: 'edit' | 'remove' };

export function RepertoireSongSources({ name, occurrences, personal, onClose, onSave }: {
  name: string;
  occurrences: readonly SongOccurrence[];
  personal?: Song | undefined;
  onClose: () => void;
  onSave: (replacement: Song | null, occurrence?: SongOccurrence) => void | Promise<void>;
}) {
  const [selection, setSelection] = useState<Selection>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sources: Source[] = occurrences.map(occurrence => ({
    occurrence, song: occurrence.song, title: longDate(parseDate(occurrence.date)),
    detail: `${occurrence.section || 'Sección'} · Canción ${occurrence.songIndex + 1}`,
  }));
  if (!occurrences.length && personal) sources.push({ song: personal, title: 'Copia de este dispositivo', detail: 'No modifica ninguna lista guardada.' });

  async function save(replacement: Song | null) {
    if (!selection || busy) return;
    setError('');
    setBusy(true);
    try {
      await onSave(replacement, selection.source.occurrence);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="rep-source-overlay" />
      <Dialog.Content className="rep-source-dialog" aria-busy={busy} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }}
        onPointerDownOutside={event => { if (busy || selection) event.preventDefault(); }}>
        <header className="rep-source-head">
          <div>
            <Dialog.Title>Gestionar canción</Dialog.Title>
            <p>{name}</p>
          </div>
          <Dialog.Close type="button" className="rep-source-btn" aria-label="Cerrar" disabled={busy}><X aria-hidden="true" /></Dialog.Close>
        </header>
        <Dialog.Description className="rep-source-description">
          {occurrences.length ? 'Elegí la lista que querés modificar. El cambio no afecta las demás listas ni el catálogo global.' : 'Esta copia está guardada en este dispositivo.'}
        </Dialog.Description>
        {!selection && <ul className="rep-source-list" aria-label="Ubicaciones de esta canción">
          {sources.map((source, index) => <li key={index}>
            <CalendarDays className="rep-source-marker" aria-hidden="true" />
            <div className="rep-source-label"><strong>{source.title}</strong><small>{source.detail}</small></div>
            <div className="rep-source-row-actions">
              <button type="button" className="rep-source-btn" aria-label={`Editar: ${source.title}, ${source.detail}`}
                onClick={() => setSelection({ source, action: 'edit' })} title="Editar"><Pencil aria-hidden="true" /></button>
              <button type="button" className="rep-source-btn rep-source-danger" aria-label={`Quitar: ${source.title}, ${source.detail}`}
                onClick={() => setSelection({ source, action: 'remove' })} title="Quitar"><Trash2 aria-hidden="true" /></button>
            </div>
          </li>)}
        </ul>}
        {selection?.action === 'edit' && <SongForm song={selection.source.song}
          scope={`${selection.source.title} · ${selection.source.detail}`}
          categoryFallbackLabel={selection.source.occurrence ? 'Según la sección' : undefined}
          onCancel={() => setSelection(undefined)} onSave={save} />}
        {selection?.action === 'remove' && <div className="rep-source-confirm">
          <strong>¿Quitar la canción de {selection.source.occurrence ? 'esta lista' : 'este dispositivo'}?</strong>
          <p>{selection.source.title} · {selection.source.detail}</p>
          {error && <p role="alert" className="rep-source-danger">{error}</p>}
          <div>
            <button type="button" className="rep-source-btn" disabled={busy} onClick={() => { setError(''); setSelection(undefined); }}>Cancelar</button>
            <button type="button" className="rep-source-btn rep-source-danger" disabled={busy}
              onClick={() => void save(null).catch(cause => setError(cause instanceof Error ? cause.message : 'No se pudo quitar la canción.'))}>
              {busy ? 'Guardando…' : 'Sí, quitar'}
            </button>
          </div>
        </div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
