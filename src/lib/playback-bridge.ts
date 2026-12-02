/**
 * Tipos y cliente WebSocket para el puente local de control Playback.
 *
 * Arquitectura:
 *   Web panel  --(WebSocket)-->  puente local Node.js  --(MIDI)-->  iPhone/iPad (Playback)
 *
 * El navegador nunca habla directamente con la app iOS: todo pasa por el
 * puente local que traduce eventos web a mensajes MIDI reales.
 */

/** Tipo de mensaje MIDI que puede enviar un botón. */
export type MidiKind = 'note' | 'cc' | 'program' | 'cc-toggle';

/** Asignación MIDI de un botón (para mapear con MIDI Learn en Playback). */
export interface MidiAssignment {
  /** Canal MIDI (0-15). */
  channel: number;
  /** Tipo de mensaje. */
  kind: MidiKind;
  /** Número de nota (0-127) o número de CC (0-127). */
  number: number;
  /** Velocidad para notas (0-127). Irrelevante para CC/program. */
  velocity: number;
}

/** Identificador de un control lógico del panel. */
export type ControlId =
  | 'play'
  | 'pause'
  | 'previous'
  | 'next'
  | 'fadeOut'
  | 'section1'
  | 'section2'
  | 'section3'
  | 'section4';

/**
 * Asignaciones MIDI por defecto. Cualquier botón puede re-mapearse desde el
 * panel; estos valores sirven como punto de partida razonable.
 */
export const DEFAULT_ASSIGNMENTS: Record<ControlId, MidiAssignment> = {
  play: { channel: 0, kind: 'note', number: 72, velocity: 100 },
  pause: { channel: 0, kind: 'note', number: 73, velocity: 100 },
  previous: { channel: 0, kind: 'cc', number: 6, velocity: 127 },
  next: { channel: 0, kind: 'cc', number: 6, velocity: 0 },
  fadeOut: { channel: 0, kind: 'cc', number: 7, velocity: 127 },
  section1: { channel: 0, kind: 'note', number: 60, velocity: 100 },
  section2: { channel: 0, kind: 'note', number: 62, velocity: 100 },
  section3: { channel: 0, kind: 'note', number: 64, velocity: 100 },
  section4: { channel: 0, kind: 'note', number: 65, velocity: 100 },
};

/** Lista ordenada de controles para rendering del panel. */
export const CONTROL_DEFS: { id: ControlId; label: string; group: 'transport' | 'sections' }[] = [
  { id: 'play', label: 'Play', group: 'transport' },
  { id: 'pause', label: 'Pausa', group: 'transport' },
  { id: 'previous', label: 'Anterior', group: 'transport' },
  { id: 'next', label: 'Siguiente', group: 'transport' },
  { id: 'fadeOut', label: 'Fade Out', group: 'transport' },
  { id: 'section1', label: 'Sección 1', group: 'sections' },
  { id: 'section2', label: 'Sección 2', group: 'sections' },
  { id: 'section3', label: 'Sección 3', group: 'sections' },
  { id: 'section4', label: 'Sección 4', group: 'sections' },
];

/** Estado de conexión del puente. */
export type BridgeStatus = 'connecting' | 'connected' | 'disconnected';

/** Mensaje que el puente puede enviar de vuelta al panel (status/echo). */
export interface BridgeInbound {
  type: 'status' | 'echo' | 'error';
  /** "connected" | "disconnected" para status. */
  state?: 'connected' | 'disconnected';
  /** Control id cuando es un echo de un evento enviado. */
  control?: ControlId | 'test';
  id?: string;
  midiReady?: boolean;
  midiPortName?: string;
  /** Mensaje de error del puente. */
  message?: string;
}

/** Mensaje que el panel envía al puente para disparar un control. */
export interface BridgeOutbound {
  type: 'trigger';
  control: ControlId;
  id: string;
  assignment: MidiAssignment;
}

/** Mensaje MIDI directo (modo prueba) que el panel puede enviar al puente. */
export interface BridgeMidiOutbound {
  type: 'midi';
  /** Canal 0-15. */
  channel: number;
  /** 'note' | 'cc' | 'program'. */
  kind: 'note' | 'cc' | 'program';
  /** Número de nota/CC 0-127. */
  number: number;
  /** Velocidad (solo para notas). */
  velocity?: number;
}

/**
 * Determina la URL del puente local. En desarrollo (localhost) el puente
 * corre en la misma máquina; en producción (GitHub Pages) hay que apuntar
 * a la IP/DNS interna del puente. Se puede forzar con VITE_PLAYBACK_BRIDGE.
 */
export function bridgeUrl(): string {
  const override = import.meta.env['VITE_PLAYBACK_BRIDGE'] as string | undefined;
  return override ?? 'wss://localhost:8787';
}

export function validAssignment(value: unknown): value is MidiAssignment {
  if (!value || typeof value !== 'object') return false;
  const a = value as Partial<MidiAssignment>;
  return ['note', 'cc', 'cc-toggle', 'program'].includes(a.kind ?? '') &&
    typeof a.channel === 'number' && Number.isInteger(a.channel) && a.channel >= 0 && a.channel <= 15 &&
    typeof a.number === 'number' && Number.isInteger(a.number) && a.number >= 0 && a.number <= 127 &&
    typeof a.velocity === 'number' && Number.isInteger(a.velocity) && a.velocity >= 0 && a.velocity <= 127;
}
