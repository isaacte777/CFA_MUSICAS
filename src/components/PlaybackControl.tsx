import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  VolumeX,
  Activity,
  Plug,
  PlugZap,
  FlaskConical,
  Music2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePlaybackBridge } from '@/hooks/use-playback-bridge';
import {
  bridgeUrl,
  validAssignment,
  CONTROL_DEFS,
  DEFAULT_ASSIGNMENTS,
  type ControlId,
  type MidiAssignment,
  type MidiKind,
} from '@/lib/playback-bridge';

/**
 * Panel de control Playback: envía comandos de transporte y secciones a la
 * app Playback (Secuencias.com / MultiTracks) en el iPhone/iPad, a través del
 * puente local que traduce eventos WebSocket a mensajes MIDI.
 *
 * Características:
 *  - Botones de transporte y disparadores de sección vinculados al control.
 *  - Indicador de estado del puente (conectado / desconectado / última señal).
 *  - Modo de prueba para disparar notas MIDI manualmente.
 *  - Panel de mapeo editable (canal, nota/CC, velocidad) por botón.
 */
export function PlaybackControl({ songName, mode = 'admin' }: { songName?: string; mode?: 'admin' | 'musician' }) {
  const { status, midiReady, midiPortName, lastMessage, lastSent, sendTrigger, sendMidi, connect, disconnect } = usePlaybackBridge();
  const [assignments, setAssignments] = useState<Record<ControlId, MidiAssignment>>(() => structuredClone(DEFAULT_ASSIGNMENTS));
  const [loaded, setLoaded] = useState(false);
  const [url, setUrl] = useState(bridgeUrl());
  const [token, setToken] = useState('');
  const [connectionMessage, setConnectionMessage] = useState('');
  useEffect(() => {
    try {
      setAssignments(loadAssignments());
      setUrl(localStorage.getItem('playback-bridge-url') ?? bridgeUrl());
      setToken(sessionStorage.getItem('playback-bridge-token') ?? '');
    } catch {
      setConnectionMessage('No se pudo leer la configuración guardada en este navegador.');
    } finally {
      setLoaded(true);
    }
  }, []);
  const [editing, setEditing] = useState<ControlId | null>(null);
  const [testNote, setTestNote] = useState<{ channel: number; number: number; velocity: number }>({
    channel: 0,
    number: 60,
    velocity: 100,
  });
  const [testOpen, setTestOpen] = useState(false);

  // Persiste el mapeo editado en localStorage (claro: no es secrets, es mapeo MIDI).
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem('playback-midi-map', JSON.stringify(assignments));
    } catch {
      /* almacenamiento no disponible: ignorar */
    }
  }, [assignments, loaded]);

  const transport = useMemo(() => CONTROL_DEFS.filter((c) => c.group === 'transport'), []);
  const sections = useMemo(() => CONTROL_DEFS.filter((c) => c.group === 'sections'), []);

  const connected = status === 'connected' && midiReady;

  useEffect(() => {
    if (!loaded || mode !== 'musician') return;
    if (!token) {
      setConnectionMessage('Un administrador debe configurar el puente en este dispositivo.');
      return;
    }
    setConnectionMessage('');
    connect(url, token);
  }, [connect, loaded, mode, token, url]);

  function updateAssignment(id: ControlId, patch: Partial<MidiAssignment>) {
    setAssignments((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function configureConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      localStorage.setItem('playback-bridge-url', url);
      sessionStorage.setItem('playback-bridge-token', token.trim());
      setConnectionMessage('');
    } catch {
      setConnectionMessage('No se pudo guardar la conexión para este navegador. Los músicos no podrán reconectarse automáticamente.');
    }
    connect(url, token);
  }

  const statusLabel =
    status === 'connected' ? (midiReady ? 'Puente + MIDI listos' : 'Puente conectado · MIDI no disponible') : status === 'connecting' ? 'Conectando…' : 'Desconectado';

  return (
    <section className={`pb-panel ${mode === 'musician' ? 'pb-panel-musician' : ''}`} aria-label="Control de Playback">
      {/* Cabecera con estado del puente */}
      <header className="pb-head">
        <div className="pb-head-title">
          <PlugZap className="pb-head-icon" />
          <div>
            <h2>{mode === 'musician' ? 'Controles del servicio' : 'Control en vivo'}</h2>
            {songName && <p className="pb-head-sub">Canción activa: <strong>{songName}</strong></p>}
          </div>
        </div>
        <div className={`pb-status ${connected ? 'is-connected' : 'is-off'}`} role="status" aria-live="polite">
          <span className="pb-status-dot" />
          <span>{statusLabel}</span>
        </div>
      </header>

      {mode === 'admin' && (
        <form className="pb-connection" onSubmit={configureConnection}>
          <label>Dirección del puente<input aria-label="Dirección del puente" type="url" placeholder="wss://localhost:8787" value={url} onChange={e => setUrl(e.target.value)} required /></label>
          <label>Código de emparejamiento<input aria-label="Código de emparejamiento" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} required /></label>
          <Button type="submit" disabled={status === 'connecting'}><Plug className="icon" />{status === 'connected' ? 'Reconectar' : 'Conectar'}</Button>
          {status !== 'disconnected' && <Button type="button" variant="outline" onClick={disconnect}><X className="icon" />Desconectar</Button>}
        </form>
      )}
      {connectionMessage && <p className="pb-hint" role="status">{connectionMessage}</p>}
      {midiPortName && <p className="pb-hint">Salida: {midiPortName}</p>}
      {/* Línea de última señal */}
      <p className="pb-last" title={lastMessage}>
        {lastMessage || 'Sin señal enviada todavía.'}
      </p>

      {/* Grupo de transporte */}
      <div className="pb-group">
        <h3 className="pb-group-title">Transporte</h3>
        <div className="pb-transport">
          <ControlButton
            id="play"
            label="Play"
            icon={Play}
            disabled={!connected}
            onClick={() => sendTrigger('play', assignments.play)}
            active={lastSent?.control === 'play'}
          />
          <ControlButton
            id="pause"
            label="Pausa"
            icon={Pause}
            disabled={!connected}
            onClick={() => sendTrigger('pause', assignments.pause)}
            active={lastSent?.control === 'pause'}
          />
          <ControlButton
            id="previous"
            label="Anterior"
            icon={SkipBack}
            disabled={!connected}
            onClick={() => sendTrigger('previous', assignments.previous)}
            active={lastSent?.control === 'previous'}
          />
          <ControlButton
            id="next"
            label="Siguiente"
            icon={SkipForward}
            disabled={!connected}
            onClick={() => sendTrigger('next', assignments.next)}
            active={lastSent?.control === 'next'}
          />
          <ControlButton
            id="fadeOut"
            label="Fade Out"
            icon={VolumeX}
            disabled={!connected}
            onClick={() => sendTrigger('fadeOut', assignments.fadeOut)}
            active={lastSent?.control === 'fadeOut'}
          />
        </div>
      </div>

      {/* Disparadores de sección */}
      <div className="pb-group">
        <h3 className="pb-group-title">Disparadores de sección</h3>
        <div className="pb-sections">
          {sections.map((c) => (
            <ControlButton
              key={c.id}
              id={c.id}
              label={c.label}
              icon={Activity}
              disabled={!connected}
              onClick={() => sendTrigger(c.id, assignments[c.id])}
              active={lastSent?.control === c.id}
            />
          ))}
        </div>
      </div>

      {/* Acciones del panel */}
      {mode === 'admin' && (
        <div className="pb-actions">
          <Button variant="source" size="sm" className="pb-action" onClick={() => setTestOpen((v) => !v)} aria-expanded={testOpen}>
            <FlaskConical className="icon" /> Modo prueba
          </Button>
          <Button variant="source" size="sm" className="pb-action" onClick={() => setEditing((v) => (v ? null : 'play'))}>
            <Music2 className="icon" /> Mapeo MIDI
          </Button>
        </div>
      )}

      {/* Modo de prueba */}
      {mode === 'admin' && testOpen && (
        <div className="pb-test">
          <h3 className="pb-group-title">Prueba de nota MIDI</h3>
          <p className="pb-hint">
            Dispara una nota MIDI manual para verificar que el puente y el puerto virtual están enlazados.
            Apunta a la canal/nota que Playback está "listening" en modo MIDI Learn.
          </p>
          <div className="pb-test-grid">
            <label>
              Canal
              <input
                type="number"
                min={1}
                max={16}
                value={testNote.channel + 1}
                onChange={(e) => setTestNote((n) => ({ ...n, channel: clamp(Number(e.target.value), 1, 16) - 1 }))}
              />
            </label>
            <label>
              Nota (0-127)
              <input
                type="number"
                min={0}
                max={127}
                value={testNote.number}
                onChange={(e) => setTestNote((n) => ({ ...n, number: clamp(Number(e.target.value), 0, 127) }))}
              />
            </label>
            <label>
              Velocidad (0-127)
              <input
                type="number"
                min={0}
                max={127}
                value={testNote.velocity}
                onChange={(e) => setTestNote((n) => ({ ...n, velocity: clamp(Number(e.target.value), 0, 127) }))}
              />
            </label>
            <Button
              variant="source"
              size="sm"
              className="pb-action"
              disabled={!connected}
              onClick={() => {
                sendMidi({ channel: testNote.channel, kind: 'note', number: testNote.number, velocity: testNote.velocity });
              }}
            >
              <Play className="icon" /> Probar nota
            </Button>
          </div>
        </div>
      )}

      {/* Panel de mapeo MIDI editable */}
      {mode === 'admin' && editing && (
        <MappingPanel
          controlId={editing}
          assignment={assignments[editing]}
          onUpdate={(patch) => updateAssignment(editing, patch)}
          onClose={() => setEditing(null)}
          onNavigate={(next) => setEditing(next)}
        />
      )}
    </section>
  );
}

/** Panel de mapeo MIDI editable para un control concreto. */
function MappingPanel({
  controlId,
  assignment,
  onUpdate,
  onClose,
  onNavigate,
}: {
  controlId: ControlId;
  assignment: MidiAssignment;
  onUpdate: (patch: Partial<MidiAssignment>) => void;
  onClose: () => void;
  onNavigate: (next: ControlId) => void;
}) {
  const label = CONTROL_DEFS.find((c) => c.id === controlId)?.label ?? controlId;
  return (
    <div className="pb-map">
      <div className="pb-map-head">
        <h3 className="pb-group-title">
          Mapeo MIDI — <strong>{label}</strong>
        </h3>
        <Button variant="source" size="sm" className="pb-action ghost" onClick={onClose}>
          Cerrar
        </Button>
      </div>
      <div className="pb-map-selects">
        <label>
          Canal (1-16)
          <input
            type="number"
            min={1}
            max={16}
            value={assignment.channel + 1}
            onChange={(e) => onUpdate({ channel: clamp(Number(e.target.value), 1, 16) - 1 })}
          />
        </label>
        <label>
          Tipo
          <select
            value={assignment.kind}
            onChange={(e) => onUpdate({ kind: e.target.value as MidiKind })}
          >
            <option value="note">Nota</option>
            <option value="cc">CC</option>
            <option value="cc-toggle">CC Toggle</option>
            <option value="program">Program Change</option>
          </select>
        </label>
        <label>
          {assignment.kind === 'cc' || assignment.kind === 'cc-toggle' ? 'Nº CC (0-127)' : 'Nº Nota (0-127)'}
          <input
            type="number"
            min={0}
            max={127}
            value={assignment.number}
            onChange={(e) => onUpdate({ number: clamp(Number(e.target.value), 0, 127) })}
          />
        </label>
        {assignment.kind !== 'program' && (
          <label>
            {assignment.kind === 'note' ? 'Velocidad (0-127)' : 'Valor CC (0-127)'}
            <input
              type="number"
              min={0}
              max={127}
              value={assignment.velocity}
              onChange={(e) => onUpdate({ velocity: clamp(Number(e.target.value), 0, 127) })}
            />
          </label>
        )}
      </div>
      <div className="pb-map-nav">
        <Button
          variant="source"
          size="sm"
          className="pb-action"
          onClick={() => {
            const idx = CONTROL_DEFS.findIndex((c) => c.id === controlId);
            const next = CONTROL_DEFS[(idx - 1 + CONTROL_DEFS.length) % CONTROL_DEFS.length];
            if (next) onNavigate(next.id);
          }}
        >
          ← Anterior
        </Button>
        <Button
          variant="source"
          size="sm"
          className="pb-action"
          onClick={() => {
            const idx = CONTROL_DEFS.findIndex((c) => c.id === controlId);
            const next = CONTROL_DEFS[(idx + 1) % CONTROL_DEFS.length];
            if (next) onNavigate(next.id);
          }}
        >
          Siguiente →
        </Button>
      </div>
      <p className="pb-hint">
        Ajuste el canal, nota/CC y velocidad que recibirá Playback. Luego, en Playback active el
        <strong> MIDI Learn</strong> y pulse el botón correspondiente para asignar la señal.
      </p>
    </div>
  );
}

/** Botón de control grande y táctil. */
function ControlButton({
  id,
  label,
  icon: Icon,
  disabled,
  onClick,
  active,
}: {
  id: ControlId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled: boolean;
  onClick: () => void;
  active: boolean;
}) {
  return (
    <Button
      size="sm"
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={`${label} (mapeo MIDI editable)`}
      onClick={onClick}
      className={`pb-ctrl ${active ? 'is-active' : ''}`}
    >
      <Icon className="icon" />
      <span>{label}</span>
    </Button>
  );
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function loadAssignments(): Record<ControlId, MidiAssignment> {
  if (typeof localStorage === 'undefined') return structuredClone(DEFAULT_ASSIGNMENTS);
  try {
    const raw = localStorage.getItem('playback-midi-map');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<ControlId, MidiAssignment>>;
      // Merge por control, con defaults por si falta alguno.
      const merged = structuredClone(DEFAULT_ASSIGNMENTS);
      for (const key of Object.keys(parsed) as ControlId[]) {
        const candidate = parsed[key];
        if (key in merged && validAssignment(candidate)) merged[key] = candidate;
      }
      return merged;
    }
  } catch {
    /* ignore */
  }
  return structuredClone(DEFAULT_ASSIGNMENTS);
}
