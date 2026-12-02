import { useCallback, useEffect, useRef, useState } from 'react';
import {
  bridgeUrl,
  type BridgeInbound,
  type BridgeMidiOutbound,
  type BridgeOutbound,
  type BridgeStatus,
  type ControlId,
} from '@/lib/playback-bridge';

/**
 * Hook del cliente WebSocket para el puente local de control Playback.
 *
 * - Reconexión automática con backoff progresivo.
 * - Envía eventos de control (trigger) al puente.
 * - Devuelve estado de conexión y el último mensaje recibido (echo/error).
 */
export function usePlaybackBridge() {
  const [status, setStatus] = useState<BridgeStatus>('disconnected');
  const [lastMessage, setLastMessage] = useState<string>('');
  const [lastSent, setLastSent] = useState<{ control: ControlId; at: number } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  // Ref con el número de intento de reconexión, para resetear al reconectar.
  const attemptRef = useRef(0);
  // Ref para que el cierre explícito no re-conecte (unmount / navegación).
  const closedByUserRef = useRef(false);

  const connect = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;
    closedByUserRef.current = false;
    setStatus('connecting');

    const url = bridgeUrl();
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch (error) {
      setStatus('disconnected');
      setLastMessage(`No se pudo abrir el puente: ${String(error)}`);
      scheduleReconnect();
      return;
    }
    wsRef.current = ws;

    ws.onopen = () => {
      attemptRef.current = 0;
      setStatus('connected');
      setLastMessage('Conectado al puente local.');
    };

    ws.onmessage = (event) => {
      let data: BridgeInbound;
      try {
        data = JSON.parse(String(event.data)) as BridgeInbound;
      } catch {
        return;
      }
      if (data.type === 'status') {
        setLastMessage(data.state === 'connected' ? 'Puente conectado.' : 'Puente desconectado.');
      } else if (data.type === 'echo') {
        setLastSent({ control: data.control ?? 'play', at: Date.now() });
        setLastMessage(`Sent → ${data.control ?? 'control'}`);
      } else if (data.type === 'error') {
        setLastMessage(`Error del puente: ${data.message ?? 'desconocido'}`);
      }
    };

    ws.onclose = () => {
      if (closedByUserRef.current) return;
      setStatus('disconnected');
      setLastMessage('Conexión cerrada. Reconectando…');
      scheduleReconnect();
    };

    ws.onerror = () => {
      setLastMessage('Error de conexión con el puente.');
    };
  }, []);

  // Backoff progresivo: 1s, 2s, 4s, 8s, máximo 15s.
  const scheduleReconnect = useCallback(() => {
    if (closedByUserRef.current) return;
    const attempt = attemptRef.current++;
    const delay = Math.min(15000, 1000 * 2 ** attempt);
    window.setTimeout(() => connect(), delay);
  }, [connect]);

  // Conectar al montar; cerrar al desmontar sin reconectar.
  useEffect(() => {
    connect();
    return () => {
      closedByUserRef.current = true;
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [connect]);

  /** Envía un evento de control al puente. */
  const sendTrigger = useCallback((control: ControlId) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setLastMessage('El puente no está conectado. Levantalo en la PC/Mac de la red.');
      return false;
    }
    const payload: BridgeOutbound = { type: 'trigger', control };
    ws.send(JSON.stringify(payload));
    setLastSent({ control, at: Date.now() });
    setLastMessage(`Sent → ${control}`);
    return true;
  }, []);

  /** Envía un mensaje MIDI directo (modo prueba) al puente. */
  const sendMidi = useCallback(
    (midi: Omit<BridgeMidiOutbound, 'type'>) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        setLastMessage('El puente no está conectado. Levantalo en la PC/Mac de la red.');
        return false;
      }
      const payload: BridgeMidiOutbound = { type: 'midi', ...midi };
      ws.send(JSON.stringify(payload));
      setLastSent({ control: 'play', at: Date.now() });
      setLastMessage(`Sent MIDI → ch${midi.channel} ${midi.kind} ${midi.number}`);
      return true;
    },
    [],
  );

  return { status, lastMessage, lastSent, sendTrigger, sendMidi, reconnect: connect };
}
