import { useRef, useState, type ChangeEvent } from 'react';
import { AudioLines, FileText, Sparkles, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BASIC_DRUM_PRESETS } from '@/lib/drum-notation';
import { uploadDrumPdfToStorage } from '@/lib/drum-pdf';
import { MAX_SONG_LYRICS_LENGTH } from '@/lib/drum-tablature';
import { suggestDrumTab } from '@/lib/drum-tablature-ai';
import {
  defaultTranscriberUrl,
  transcribeAudioToDrumTab,
} from '@/lib/drum-transcriber-client';

type Props = {
  id: string;
  labelClassName?: string | undefined;
  value: string;
  pdfValue: string;
  chordLyrics: string;
  songName: string;
  songSource?: string | undefined;
  songNote?: string | undefined;
  songLink?: string | undefined;
  disabled?: boolean;
  onChange: (nextDrumTab: string) => void;
  onPdfChange: (nextPdfUrl: string) => void;
  onBusyChange?: ((busy: boolean) => void) | undefined;
  onError?: ((message: string) => void) | undefined;
};

export function DrumTabEditor({
  id,
  labelClassName,
  value,
  pdfValue,
  chordLyrics,
  songName,
  songSource,
  songNote,
  songLink,
  disabled = false,
  onChange,
  onPdfChange,
  onBusyChange,
  onError,
}: Props) {
  const [suggesting, setSuggesting] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(() => Boolean(pdfValue.trim()));
  const [transcribing, setTranscribing] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => defaultTranscriberUrl());
  const [apiKey, setApiKey] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [pdfStatus, setPdfStatus] = useState('');
  const [localError, setLocalError] = useState('');
  const [pdfError, setPdfError] = useState('');
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);

  const busy = disabled || suggesting || transcribing || uploadingPdf;

  function reportAudioError(message: string) {
    setLocalError(message);
    onError?.(message);
  }

  function setWorking(kind: 'ai' | 'audio' | 'pdf', active: boolean) {
    if (kind === 'ai') setSuggesting(active);
    else if (kind === 'audio') setTranscribing(active);
    else setUploadingPdf(active);
    onBusyChange?.(active);
  }

  async function handleSuggestAi() {
    if (busy) return;
    setLocalError('');
    setStatusMessage('');
    onError?.('');
    setWorking('ai', true);
    try {
      const suggested = await suggestDrumTab({
        name: songName,
        source: songSource ?? '',
        note: songNote ?? '',
        lyrics: chordLyrics,
      });
      onChange(suggested);
    } catch (cause) {
      reportAudioError(cause instanceof Error ? cause.message : 'No se pudo sugerir la tablatura.');
    } finally {
      setWorking('ai', false);
    }
  }

  async function runTranscription(file?: File) {
    if (busy) return;
    setLocalError('');
    setStatusMessage('');
    onError?.('');
    setWorking('audio', true);
    try {
      const result = await transcribeAudioToDrumTab({
        serverUrl,
        apiKey,
        youtubeUrl: file ? '' : (songLink ?? ''),
        file: file ?? null,
        lyrics: chordLyrics,
      });
      onChange(result.drumTab);
      setStatusMessage(
        `Listo: ${result.bpm} BPM · ${result.timeSignature}${result.barsAnalyzed ? ` · ${result.barsAnalyzed} compases analizados` : ''}`,
      );
    } catch (cause) {
      reportAudioError(cause instanceof Error ? cause.message : 'No se pudo transcribir el audio.');
    } finally {
      setWorking('audio', false);
    }
  }

  function handleAudioFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void runTranscription(file);
  }

  async function handlePdfFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setPdfError('');
    setPdfStatus('');
    setWorking('pdf', true);
    try {
      const url = await uploadDrumPdfToStorage(file);
      onPdfChange(url);
      setPdfStatus(`PDF subido: ${file.name}`);
    } catch (cause) {
      setPdfError(cause instanceof Error ? cause.message : 'No se pudo subir el archivo PDF.');
    } finally {
      setWorking('pdf', false);
    }
  }

  return (
    <div className="drum-tab-editor-wrap">
      <div className="drum-tab-field-head">
        <label className={labelClassName} htmlFor={id}>
          Tablatura de batería (opcional)
        </label>
        <div className="drum-tab-field-actions">
          <select
            aria-label="Insertar ritmo básico"
            className="drum-preset-select"
            value=""
            disabled={busy}
            onChange={e => {
              const preset = BASIC_DRUM_PRESETS.find(item => item.id === e.target.value);
              if (!preset) return;
              onChange(value.trim() ? `${value.replace(/\n+$/, '')}\n\n${preset.tab}` : preset.tab);
            }}
          >
            <option value="">Ritmos básicos…</option>
            {BASIC_DRUM_PRESETS.map(preset => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <Button
            variant="source"
            size="source"
            type="button"
            className="today-btn drum-ai-btn"
            disabled={busy}
            onClick={() => void handleSuggestAi()}
          >
            <Sparkles className="icon" />
            {suggesting ? 'Generando…' : 'Sugerir tablatura (IA)'}
          </Button>
          <Button
            variant="source"
            size="source"
            type="button"
            className={`today-btn drum-ai-btn ${audioOpen ? 'is-active' : ''}`}
            aria-expanded={audioOpen}
            disabled={disabled || suggesting || uploadingPdf}
            onClick={() => {
              setAudioOpen(open => !open);
              setLocalError('');
            }}
          >
            <AudioLines className="icon" />
            Sacar del audio
          </Button>
          <Button
            variant="source"
            size="source"
            type="button"
            className={`today-btn drum-ai-btn ${pdfOpen || pdfValue.trim() ? 'is-active' : ''}`}
            aria-expanded={pdfOpen}
            disabled={disabled || suggesting || transcribing}
            onClick={() => {
              setPdfOpen(open => !open);
              setPdfError('');
            }}
          >
            <FileText className="icon" />
            {pdfValue.trim() ? 'PDF adjunto' : 'Partitura PDF'}
          </Button>
        </div>
      </div>

      {audioOpen && (
        <div className="drum-audio-panel">
          <p className="drum-audio-hint">
            Requiere desplegar <code>drum-transcriber</code> (Hugging Face / Docker). Pega aquí la <strong>URL de ese servidor</strong> (no el link de YouTube; el link de YouTube va en el campo Link de la canción).
          </p>
          <div className="drum-audio-config">
            <label className="drum-audio-input-group">
              <span>URL del analizador Python</span>
              <input
                type="url"
                value={serverUrl}
                disabled={transcribing}
                onChange={e => setServerUrl(e.target.value)}
                placeholder="https://tu-usuario-cfa-drums.hf.space"
                aria-label="URL del analizador de batería"
              />
            </label>
            <label className="drum-audio-input-group">
              <span>Clave (opcional)</span>
              <input
                type="password"
                value={apiKey}
                disabled={transcribing}
                onChange={e => setApiKey(e.target.value)}
                placeholder="Solo si activaste TRANSCRIBER_API_KEY"
                aria-label="Clave del analizador"
              />
            </label>
          </div>
          <div className="drum-audio-actions">
            <Button
              variant="source"
              size="source"
              type="button"
              className="primary-btn drum-ai-btn"
              disabled={busy}
              onClick={() => void runTranscription()}
            >
              <AudioLines className="icon" />
              {transcribing ? 'Analizando audio…' : 'Transcribir desde YouTube'}
            </Button>
            <Button
              variant="source"
              size="source"
              type="button"
              className="today-btn drum-ai-btn"
              disabled={busy}
              onClick={() => audioFileInputRef.current?.click()}
            >
              <Upload className="icon" />
              Subir MP3 / WAV
            </Button>
            <input
              ref={audioFileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
              hidden
              aria-label="Seleccionar audio para transcribir batería"
              onChange={handleAudioFileChange}
            />
          </div>
          {transcribing && (
            <p className="drum-audio-status" role="status">
              Descargando, aislando batería con Demucs y detectando compases… puede tardar entre 15 y 60 segundos.
            </p>
          )}
          {!transcribing && statusMessage && (
            <p className="drum-audio-status is-success" role="status">
              {statusMessage}
            </p>
          )}
          {localError && (
            <p className="form-error" role="alert">
              {localError}
            </p>
          )}
        </div>
      )}

      {(pdfOpen || Boolean(pdfValue.trim())) && (
        <div className="drum-audio-panel">
          <p className="drum-audio-hint">
            Adjunta la partitura en PDF (por ejemplo de Songsterr o MuseScore) para verla junto con la letra en <strong>Batería</strong>: sube el archivo o pega el enlace público de Google Drive / PDF.
          </p>
          <div className="drum-pdf-row">
            <label className="drum-audio-input-group drum-pdf-input-wrap">
              <span>Enlace del PDF (Google Drive, Dropbox o URL directa)</span>
              <div className="drum-pdf-input-clear">
                <input
                  type="url"
                  value={pdfValue}
                  disabled={uploadingPdf}
                  onChange={e => onPdfChange(e.target.value)}
                  placeholder="https://drive.google.com/file/d/.../view o https://.../partitura.pdf"
                  aria-label="Enlace del PDF de batería"
                />
                {pdfValue.trim() && (
                  <Button
                    variant="source"
                    size="source"
                    type="button"
                    className="today-btn drum-pdf-clear-btn"
                    aria-label="Quitar PDF"
                    title="Quitar PDF"
                    onClick={() => {
                      onPdfChange('');
                      setPdfStatus('');
                      setPdfError('');
                    }}
                  >
                    <X className="icon" />
                  </Button>
                )}
              </div>
            </label>
          </div>
          <div className="drum-audio-actions">
            <Button
              variant="source"
              size="source"
              type="button"
              className="today-btn drum-ai-btn"
              disabled={busy}
              onClick={() => pdfFileInputRef.current?.click()}
            >
              <Upload className="icon" />
              {uploadingPdf ? 'Subiendo PDF…' : 'Subir PDF'}
            </Button>
            <input
              ref={pdfFileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              aria-label="Seleccionar archivo PDF de batería"
              onChange={e => void handlePdfFileChange(e)}
            />
          </div>
          {pdfStatus && (
            <p className="drum-audio-status is-success" role="status">
              {pdfStatus}
            </p>
          )}
          {pdfError && (
            <p className="form-error" role="alert">
              {pdfError}
            </p>
          )}
        </div>
      )}

      {!audioOpen && localError && (
        <p className="form-error" role="alert">
          {localError}
        </p>
      )}

      <textarea
        id={id}
        className="drum-tab-input"
        aria-label="Tablatura de batería"
        rows={6}
        maxLength={MAX_SONG_LYRICS_LENGTH}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={'Ej.\nVerso\nHH |x-x-x-x-x-x-x-x-|\nSD |----o-------o---|\nBD |o-------o-------|'}
      />
    </div>
  );
}
