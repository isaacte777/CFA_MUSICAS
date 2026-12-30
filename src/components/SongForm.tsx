import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DrumVideoField } from '@/components/DrumVideoField';
import { normalizeDrumVideoUrl } from '@/lib/drum-video';
import { DrumTabEditor } from '@/components/DrumTabEditor';
import { combineSongLyricsAndDrumTab, MAX_SONG_LYRICS_LENGTH, splitSongDrumDetails } from '@/lib/drum-tablature';
import { SongCategorySelect } from '@/components/SongCategorySelect';
import type { Song } from '@/lib/cfa-data';
import type { LibrarySong } from '@/lib/library-data';

type SongInput = Omit<LibrarySong, 'id' | 'updatedAt'>;

export type SongEditor = {
  scope: string;
  lyricsOnly?: boolean;
  saveLabel?: string;
  categoryFallbackLabel?: string;
  save: (input: SongInput) => Promise<void>;
};

export function SongForm({ song, onCancel, onSave, scope, saveLabel, categoryFallbackLabel, pendingSubmission=false, focusName = Boolean(scope) }: {
  song: Song | null;
  onCancel: () => void;
  onSave: (input: SongInput) => void | Promise<void>;
  scope?: string;
  saveLabel?: string | undefined;
  categoryFallbackLabel?: string | undefined;
  focusName?: boolean;
  pendingSubmission?:boolean;
}) {
  const drumId = useId();
  const initialParts = splitSongDrumDetails(song?.lyrics ?? '');
  const [name, setName] = useState(song?.name ?? '');
  const [source, setSource] = useState(song?.source ?? '');
  const [lead, setLead] = useState(song?.lead ?? '');
  const [note, setNote] = useState(song?.note ?? '');
  const [link, setLink] = useState(song?.link ?? '');
  const [category, setCategory] = useState(song?.category);
  const [lyrics, setLyrics] = useState(initialParts.chordLyrics);
  const [drumTab, setDrumTab] = useState(initialParts.drumTab);
  const [drumPdf, setDrumPdf] = useState(initialParts.drumPdf);
  const [drumVideo, setDrumVideo] = useState(initialParts.drumVideoUrl ?? '');
  const songsterrTabUrl = initialParts.songsterrTabUrl;
  const [drumBpm, setDrumBpm] = useState(initialParts.drumBpm);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [drumEditorBusy, setDrumEditorBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || drumEditorBusy || !name.trim()) return;
    const coverUrl = normalizeDrumVideoUrl(drumVideo);
    if (drumVideo.trim() && !coverUrl) { setError('Ingresá un enlace válido de YouTube para el cover de batería o dejalo vacío.'); return; }
    const combinedLyrics = combineSongLyricsAndDrumTab(lyrics, drumTab, drumPdf, songsterrTabUrl, drumBpm, coverUrl);
    if (combinedLyrics.length > MAX_SONG_LYRICS_LENGTH) {
      setError(`La letra y la tablatura juntas superan el límite de ${MAX_SONG_LYRICS_LENGTH} caracteres.`);
      return;
    }
    setError(''); setBusy(true);
    try {
      await onSave({ name: name.trim(), source: source.trim(), lead: lead.trim(), note: note.trim(), link: link.trim(), lyrics: combinedLyrics, category });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar la canción.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="song-form" onSubmit={submit} aria-busy={busy || drumEditorBusy}>
      <h3>{song ? 'Editar canción' : 'Nueva canción'}</h3>
      {scope && <p className="song-form-scope">{scope}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="song-form-grid">
        <label>Nombre<textarea autoFocus={focusName} value={name} rows={1} required onChange={e => setName(e.target.value)} placeholder="Nombre de la canción" /></label>
        <label>Artista / Fuente<input value={source} onChange={e => setSource(e.target.value)} placeholder="Ej. Cfa Music" /></label>
        <label>Voces<input value={lead} onChange={e => setLead(e.target.value)} placeholder="Quién la dirige" /></label>
        <label>Tonalidad / Nota<input value={note} onChange={e => setNote(e.target.value)} placeholder="Ej. Do Mayor" /></label>
        <SongCategorySelect value={category} onChange={setCategory} emptyLabel={categoryFallbackLabel} />
        <label className="song-form-wide">Link (YouTube, Spotify…)<input aria-label="Link (YouTube, Spotify…)" type="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" /><small className="song-video-form-hint">Video principal · voces y demás instrumentos.</small></label>
        <DrumVideoField value={drumVideo} onChange={setDrumVideo} disabled={busy} />
        <label className="song-form-wide">Letra y acordes<textarea value={lyrics} rows={8} maxLength={MAX_SONG_LYRICS_LENGTH} onChange={e => setLyrics(e.target.value)} placeholder="Pega aquí la letra con sus acordes" /></label>
        {pendingSubmission?<label className="song-form-wide">Tablatura de batería (opcional)<textarea rows={4} value={drumTab} onChange={e=>setDrumTab(e.target.value)} placeholder="Ingresá la tablatura si ya la tenés"/><small>El Owner puede adjuntar partituras después de revisar la propuesta.</small></label>:<div className="song-form-wide song-drum-field">
          <DrumTabEditor
            id={drumId}
            value={drumTab}
            pdfValue={drumPdf}
            chordLyrics={lyrics}
            songName={name}
            songSource={source}
            songNote={note}
            songLink={link}
            disabled={busy}
            onChange={(nextTab, bpm) => {
              setDrumTab(nextTab);
              if (bpm !== undefined) setDrumBpm(bpm);
            }}
            onPdfChange={setDrumPdf}
            onBusyChange={setDrumEditorBusy}
            onError={setError}
          />
        </div>}
      </div>
      <div className="song-form-actions">
        <Button variant="source" size="source" type="button" className="today-btn" disabled={busy || drumEditorBusy} onClick={onCancel}>Cancelar</Button>
        <Button variant="source" size="source" type="submit" className="primary-btn" disabled={busy || drumEditorBusy}>{busy ? 'Guardando…' : saveLabel ?? (song ? 'Guardar cambios' : 'Agregar al repertorio')}</Button>
      </div>
    </form>
  );
}

/** Limited creative form; never send catalog metadata to the restricted RPC. */
export function LyricsOnlyForm({song,onSave,onCancel}:{song:Song;onSave:(lyrics:string)=>Promise<void>;onCancel:()=>void}){
  const [lyrics,setLyrics]=useState(()=>splitSongDrumDetails(song.lyrics??'').chordLyrics);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  return <form className="song-form" aria-busy={busy} onSubmit={async event=>{
    event.preventDefault();if(busy)return;setBusy(true);setError('');
    try{await onSave(lyrics);}catch(cause){setError(cause instanceof Error?cause.message:'No se pudo guardar.');}finally{setBusy(false);}
  }}>
    <h3>Editar letra y acordes</h3>
    <p className="song-form-scope">{song.name} · {song.source || 'Equipo creativo'}</p>
    <p className="song-form-scope">Solo podés editar la letra y los acordes. No se cambian el tono, los enlaces ni los datos de batería.</p>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="song-form-grid"><label className="song-form-wide">Letra y acordes<textarea autoFocus value={lyrics} rows={12} maxLength={MAX_SONG_LYRICS_LENGTH} onChange={e=>setLyrics(e.target.value)} disabled={busy}/></label></div>
    <div className="song-form-actions"><Button variant="source" size="source" type="button" className="today-btn" disabled={busy} onClick={onCancel}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>{busy?'Guardando…':'Guardar letra y acordes'}</Button></div>
  </form>;
}
