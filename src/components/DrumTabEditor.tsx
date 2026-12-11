import { useRef, useState, type ChangeEvent } from 'react';
import { AudioLines, Copy, ExternalLink, FileJson, FileText, Sparkles, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BASIC_DRUM_PRESETS } from '@/lib/drum-notation';
import { uploadDrumPdfToStorage } from '@/lib/drum-pdf';
import { MAX_SONG_LYRICS_LENGTH } from '@/lib/drum-tablature';
import { suggestDrumTab } from '@/lib/drum-tablature-ai';
import { songsterrJsonToDrumTab } from '@/lib/tab/drum-ascii';
import { parseSongsterrPageUrl, SONGSTERR_EXPORT_SCRIPT } from '@/lib/songsterr-browser-import';
import {
  importSongsterrTabFromClipboard,
  uploadSongsterrTabJson,
} from '@/lib/songsterr-tab-storage';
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
  songsterrTabUrl: string;
  disabled?: boolean;
  onChange: (nextDrumTab: string, bpm?: number) => void;
  onPdfChange: (nextPdfUrl: string) => void;
  onSongsterrTabUrlChange: (nextUrl: string, bpm?: number) => void;
  onBusyChange?: ((busy: boolean) => void) | undefined;
  onError?: ((message: string) => void) | undefined;
};

const MAX_TAB_JSON_BYTES = 25 * 1024 * 1024;

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsText(file);
  });
}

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
  songsterrTabUrl,
  disabled = false,
  onChange,
  onPdfChange,
  onSongsterrTabUrlChange,
  onBusyChange,
  onError,
}: Props) {
  const [suggesting, setSuggesting] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(() => Boolean(pdfValue.trim()));
  const [jsonOpen, setJsonOpen] = useState(false);
  const [songsterrTabOpen, setSongsterrTabOpen] = useState(() => Boolean(songsterrTabUrl));
  const [transcribing, setTranscribing] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [importingJson, setImportingJson] = useState(false);
  const [uploadingSongsterrTab, setUploadingSongsterrTab] = useState(false);
  const [preparingSongsterrExport, setPreparingSongsterrExport] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => defaultTranscriberUrl());
  const [apiKey, setApiKey] = useState('');
  const [songsterrSourceUrl, setSongsterrSourceUrl] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [pdfStatus, setPdfStatus] = useState('');
  const [jsonStatus, setJsonStatus] = useState('');
  const [songsterrTabStatus, setSongsterrTabStatus] = useState('');
  const [songsterrScriptCopied, setSongsterrScriptCopied] = useState(false);
  const [localError, setLocalError] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [jsonError, setJsonError] = useState('');
  const [songsterrTabError, setSongsterrTabError] = useState('');
  const audioFileInputRef = useRef<HTMLInputElement>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);
  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const songsterrTabFileInputRef = useRef<HTMLInputElement>(null);
  const songsterrExportDetailsRef = useRef<HTMLDetailsElement>(null);

  const busy = disabled || suggesting || transcribing || uploadingPdf || importingJson || uploadingSongsterrTab || preparingSongsterrExport;

  function reportAudioError(message: string) {
    setLocalError(message);
    onError?.(message);
  }

  function setWorking(kind: 'ai' | 'audio' | 'pdf' | 'json' | 'songsterr-tab', active: boolean) {
    if (kind === 'ai') setSuggesting(active);
    else if (kind === 'audio') setTranscribing(active);
    else if (kind === 'pdf') setUploadingPdf(active);
    else if (kind === 'json') setImportingJson(active);
    else setUploadingSongsterrTab(active);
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
      onChange(result.drumTab, result.bpm);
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

  async function handleSongsterrTabFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setSongsterrTabError('');
    setSongsterrTabStatus('');
    onError?.('');
    setWorking('songsterr-tab', true);
    try {
      const { url, score } = await uploadSongsterrTabJson(file);
      onSongsterrTabUrlChange(url, score.tempoMap[0]?.bpm ?? score.tempoBpm);
      setSongsterrTabStatus(
        `Tablaturas de ${score.title || songName} cargadas: ${score.tracks.length} pistas y ${score.measureCount} compases.`,
      );
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se pudo subir la tablatura multipista.';
      setSongsterrTabError(message);
      onError?.(message);
    } finally {
      setWorking('songsterr-tab', false);
    }
  }

  async function handleSongsterrBrowserExport() {
    if (busy || !songsterrSourceUrl.trim()) return;
    setSongsterrTabError('');
    setSongsterrTabStatus('');
    onError?.('');
    try {
      const url = parseSongsterrPageUrl(songsterrSourceUrl);
      window.open(url.href, '_blank', 'noopener,noreferrer');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'El enlace de Songsterr no es válido.';
      setSongsterrTabError(message);
      onError?.(message);
      return;
    }

    setPreparingSongsterrExport(true);
    onBusyChange?.(true);
    try {
      await navigator.clipboard.writeText(SONGSTERR_EXPORT_SCRIPT);
      setSongsterrScriptCopied(true);
      setSongsterrTabStatus(
        'Script copiado. En Songsterr, abre la consola con F12, pégalo, pulsa Enter y espera el aviso «JSON copiado». Después vuelve aquí.',
      );
    } catch {
      setSongsterrScriptCopied(false);
      setSongsterrTabStatus('Se abrió Songsterr. Copia el script visible abajo y ejecútalo en la consola (F12).');
      if (songsterrExportDetailsRef.current) songsterrExportDetailsRef.current.open = true;
    } finally {
      setPreparingSongsterrExport(false);
      onBusyChange?.(false);
    }
  }

  async function handleCopySongsterrScript() {
    try {
      await navigator.clipboard.writeText(SONGSTERR_EXPORT_SCRIPT);
      setSongsterrScriptCopied(true);
      setSongsterrTabError('');
      setSongsterrTabStatus('Script copiado. Pégalo en la consola de Songsterr (F12), pulsa Enter y espera «JSON copiado».');
    } catch {
      setSongsterrScriptCopied(false);
      setSongsterrTabError('No se pudo copiar automáticamente. Selecciona el código del recuadro y cópialo.');
      if (songsterrExportDetailsRef.current) songsterrExportDetailsRef.current.open = true;
    }
  }

  async function handleSongsterrClipboardImport() {
    if (busy) return;
    setSongsterrTabError('');
    setSongsterrTabStatus('');
    onError?.('');
    setWorking('songsterr-tab', true);
    try {
      const { url, score } = await importSongsterrTabFromClipboard();
      onSongsterrTabUrlChange(url, score.tempoMap[0]?.bpm ?? score.tempoBpm);
      setSongsterrTabStatus(
        `Tablaturas de ${score.title || songName} importadas: ${score.tracks.length} pistas y ${score.measureCount} compases.`,
      );
      setSongsterrScriptCopied(false);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se pudo importar el JSON copiado.';
      setSongsterrTabError(message);
      onError?.(message);
    } finally {
      setWorking('songsterr-tab', false);
    }
  }

  async function handleJsonFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setJsonError('');
    setJsonStatus('');
    onError?.('');
    setWorking('json', true);
    try {
      if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
        throw new Error('Selecciona el archivo JSON de Songsterr (.json).');
      }
      if (file.size > MAX_TAB_JSON_BYTES) {
        throw new Error('El archivo supera el límite de 25 MB.');
      }
      const result = songsterrJsonToDrumTab(await readFileText(file), {
        maxLength: MAX_SONG_LYRICS_LENGTH,
      });
      if (
        value.trim() &&
        !window.confirm('La tablatura actual se reemplazará por la del archivo. ¿Continuar?')
      ) {
        return;
      }
      onChange(result.tab, result.bpm);
      setJsonStatus(`Tablatura cargada: ${result.summary}.`);
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : 'No se pudo leer la tablatura del archivo.';
      setJsonError(message);
      onError?.(message);
    } finally {
      setWorking('json', false);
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
            {pdfValue.trim() ? 'Partitura adjunta' : 'Adjuntar partitura'}
          </Button>
          <Button
            variant="source"
            size="source"
            type="button"
            className={`today-btn drum-ai-btn ${jsonOpen || jsonStatus ? 'is-active' : ''}`}
            aria-expanded={jsonOpen}
            disabled={disabled || suggesting || transcribing || uploadingPdf}
            onClick={() => {
              setJsonOpen(open => !open);
              setJsonError('');
            }}
          >
            <FileJson className="icon" />
            Importar batería desde JSON
          </Button>
          <Button
            variant="source"
            size="source"
            type="button"
            className={`today-btn drum-ai-btn ${songsterrTabOpen || songsterrTabUrl ? 'is-active' : ''}`}
            aria-expanded={songsterrTabOpen}
            disabled={busy}
            onClick={() => {
              setSongsterrTabOpen(open => !open);
              setSongsterrTabError('');
            }}
          >
            <FileJson className="icon" />
            {songsterrTabUrl ? 'Tablatura multipista adjunta' : 'Importar tablaturas Songsterr'}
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
            Adjunta la partitura de batería (archivo <code>.pdf</code>) para verla integrada en <strong>Batería</strong> junto con la letra, en modo solo lectura.
          </p>
          <div className="drum-pdf-row">
            <label className="drum-audio-input-group drum-pdf-input-wrap">
              <span>Enlace de la partitura (opcional)</span>
              <div className="drum-pdf-input-clear">
                <input
                  type="url"
                  value={pdfValue}
                  disabled={uploadingPdf}
                  onChange={e => onPdfChange(e.target.value)}
                  placeholder="Se completa automáticamente al subir el archivo"
                  aria-label="Enlace de la partitura de batería"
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
              {uploadingPdf ? 'Subiendo partitura…' : 'Subir archivo (.pdf)'}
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

      {(jsonOpen || jsonStatus) && (
        <div className="drum-audio-panel">
          <p className="drum-audio-hint">
            Importa el archivo <code>.json</code> que descarga el visor de Songsterr (el que trae{' '}
            <code>partsData</code>) y convertimos su pista de batería en esta tablatura, lista para
            guardar con la canción. Reemplaza la tablatura que ya esté escrita.
          </p>
          <div className="drum-audio-actions">
            <Button
              variant="source"
              size="source"
              type="button"
              className="today-btn drum-ai-btn"
              disabled={busy}
              onClick={() => jsonFileInputRef.current?.click()}
            >
              <Upload className="icon" />
              {importingJson ? 'Leyendo archivo…' : 'Subir archivo (.json)'}
            </Button>
            <input
              ref={jsonFileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              aria-label="Seleccionar archivo JSON de Songsterr"
              onChange={e => void handleJsonFileChange(e)}
            />
          </div>
          {jsonStatus && (
            <p className="drum-audio-status is-success" role="status">
              {jsonStatus}
            </p>
          )}

          {jsonError && (
            <p className="form-error" role="alert">
              {jsonError}
            </p>
          )}
        </div>
      )}

      {(songsterrTabOpen || Boolean(songsterrTabUrl)) && (
        <div className="drum-audio-panel">
          <p className="drum-audio-hint">
            Songsterr bloquea las solicitudes automáticas desde el servidor, así que hay que ejecutar
            el exportador en la pestaña de Songsterr.
          </p>
          <ol className="songsterr-import-steps">
            <li>Pulsa «Abrir Songsterr y copiar script».</li>
            <li>En Songsterr, abre la consola con F12, pega el código y pulsa Enter.</li>
            <li>Espera el aviso «JSON copiado», vuelve aquí y pulsa «Importar JSON copiado».</li>
          </ol>
          <label className="drum-audio-input-group">
            <span>Enlace de Songsterr</span>
            <input
              type="url"
              value={songsterrSourceUrl}
              disabled={busy}
              onChange={e => setSongsterrSourceUrl(e.target.value)}
              placeholder="https://www.songsterr.com/a/wsa/artista-cancion-tab-s123t1"
              aria-label="Enlace de la canción de Songsterr"
            />
          </label>
          <div className="drum-audio-actions">
            <Button
              variant="source"
              size="source"
              type="button"
              className="primary-btn drum-ai-btn"
              disabled={busy || !songsterrSourceUrl.trim()}
              onClick={() => void handleSongsterrBrowserExport()}
            >
              <ExternalLink className="icon" />
              {preparingSongsterrExport ? 'Preparando…' : '1. Abrir Songsterr y copiar script'}
            </Button>
            <Button
              variant="source"
              size="source"
              type="button"
              className="primary-btn drum-ai-btn"
              disabled={busy}
              onClick={() => void handleSongsterrClipboardImport()}
            >
              <FileJson className="icon" />
              {uploadingSongsterrTab ? 'Importando JSON…' : '3. Importar JSON copiado'}
            </Button>
            <Button
              variant="source"
              size="source"
              type="button"
              className="today-btn drum-ai-btn"
              disabled={busy}
              onClick={() => songsterrTabFileInputRef.current?.click()}
            >
              <Upload className="icon" />
              {uploadingSongsterrTab ? 'Subiendo tablaturas…' : songsterrTabUrl ? 'Reemplazar JSON' : 'Subir archivo (.json)'}
            </Button>
            {songsterrTabUrl && (
              <Button
                variant="source"
                size="source"
                type="button"
                className="today-btn drum-ai-btn"
                disabled={busy}
                onClick={() => {
                  onSongsterrTabUrlChange('');
                  setSongsterrTabStatus('');
                  setSongsterrTabError('');
                }}
              >
                <X className="icon" />
                Quitar adjunto
              </Button>
            )}
            <input
              ref={songsterrTabFileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              aria-label="Seleccionar tablaturas multipista de Songsterr"
              onChange={e => void handleSongsterrTabFileChange(e)}
            />
          </div>
          <details ref={songsterrExportDetailsRef} className="songsterr-export-code">
            <summary>Ver o copiar el script manualmente</summary>
            <p className="drum-audio-hint">
              En la pestaña de Songsterr, abre la consola con F12, pega el código y ejecútalo. Después
              vuelve aquí y pulsa <strong>Importar JSON copiado</strong>. Si no se puede copiar, el
              script descargará el JSON para que lo subas con el otro botón.
            </p>
            <textarea
              className="songsterr-import-script"
              aria-label="Script para exportar las pistas de Songsterr"
              readOnly
              rows={8}
              value={SONGSTERR_EXPORT_SCRIPT}
              onFocus={event => event.currentTarget.select()}
            />
            <Button
              variant="source"
              size="source"
              type="button"
              className="today-btn drum-ai-btn"
              disabled={busy}
              onClick={() => void handleCopySongsterrScript()}
            >
              <Copy className="icon" />
              {songsterrScriptCopied ? 'Copiar script de nuevo' : 'Copiar script'}
            </Button>
          </details>
          {songsterrTabStatus && (
            <p className="drum-audio-status is-success" role="status">{songsterrTabStatus}</p>
          )}
          {songsterrTabError && (
            <p className="form-error" role="alert">{songsterrTabError}</p>
          )}
        </div>
      )}

      {!audioOpen && localError && (
        <p className="form-error" role="alert">
          {localError}
        </p>
      )}

      {!jsonOpen && jsonError && (
        <p className="form-error" role="alert">
          {jsonError}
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
