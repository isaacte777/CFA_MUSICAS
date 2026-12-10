import { useRef, useState, type ChangeEvent } from 'react';
import { AudioLines, Sparkles, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BASIC_DRUM_PRESETS } from '@/lib/drum-notation';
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
  chordLyrics: string;
  songName: string;
  songSource?: string | undefined;
  songNote?: string | undefined;
  songLink?: string | undefined;
  disabled?: boolean;
  onChange: (nextDrumTab: string) => void;
  onBusyChange?: ((busy: boolean) => void) | undefined;
  onError?: ((message: string) => void) | undefined;
};

export function DrumTabEditor({
  id,
  labelClassName,
  value,
  chordLyrics,
  songName,
  songSource,
  songNote,
  songLink,
  disabled = false,
  onChange,
  onBusyChange,
  onError,
}: Props) {
  const [suggesting, setSuggesting] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => defaultTranscriberUrl());
  const [apiKey, setApiKey] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [localError, setLocalError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = disabled || suggesting || transcribing;

  function reportError(message: string) {
    setLocalError(message);
    onError?.(message);
  }

  function setWorking(kind: 'ai' | 'audio', active: boolean) {
    if (kind === 'ai') setSuggesting(active);
    else setTranscribing(active);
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
      reportError(cause instanceof Error ? cause.message : 'No se pudo sugerir la tablatura.');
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
      reportError(cause instanceof Error ? cause.message : 'No se pudo transcribir el audio.');
    } finally {
      setWorking('audio', false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void runTranscription(file);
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
            disabled={disabled || suggesting}
            onClick={() => {
              setAudioOpen(open => !open);
              setLocalError('');
            }}
          >
            <AudioLines className="icon" />
            Sacar del audio
          </Button>
        </div>
      </div>

      {audioOpen && (
        <div className="drum-audio-panel">
          <p className="drum-audio-hint">
            Conecta tu servidor Python (<code>drum-transcriber</code> en Hugging Face / Docker) para aislar la batería con Demucs desde YouTube o un MP3/WAV.
          </p>
          <div className="drum-audio-config">
            <label className="drum-audio-input-group">
              <span>URL del analizador</span>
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
              disabled={busy || !songLink?.trim()}
              title={!songLink?.trim() ? 'Pega primero un enlace de YouTube en Link' : 'Analizar audio del enlace de YouTube'}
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
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="icon" />
              Subir MP3 / WAV
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
              hidden
              aria-label="Seleccionar audio para transcribir batería"
              onChange={handleFileChange}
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
          {!onError && localError && (
            <p className="form-error" role="alert">
              {localError}
            </p>
          )}
        </div>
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
