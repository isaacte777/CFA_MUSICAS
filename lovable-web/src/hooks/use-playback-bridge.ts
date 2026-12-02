import { useCallback, useEffect, useRef, useState } from 'react';
import { bridgeUrl, validAssignment, type BridgeStatus, type ControlId, type MidiAssignment } from '@/lib/playback-bridge';

export function usePlaybackBridge() {
  const [status, setStatus] = useState<BridgeStatus>('disconnected');
  const [midiReady, setMidiReady] = useState(false);
  const [midiPortName, setMidiPortName] = useState('');
  const [lastMessage, setLastMessage] = useState('');
  const [lastSent, setLastSent] = useState<{ control: ControlId | 'test'; at: number } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectRef = useRef<() => void>(() => {});
  const settings = useRef({ url: bridgeUrl(), token: '', active: false });
  const attempt = useRef(0);
  const sequence = useRef(0);
  const pending = useRef(new Map<string, { control: ControlId | 'test'; timer: ReturnType<typeof setTimeout> }>());
  const clearPending = useCallback(() => { for (const entry of pending.current.values()) clearTimeout(entry.timer); pending.current.clear(); }, []);

  const disconnect = useCallback(() => {
    settings.current.active = false;
    if (retryRef.current) clearTimeout(retryRef.current);
    retryRef.current = null;
    const ws = wsRef.current; wsRef.current = null; ws?.close();
    clearPending(); setStatus('disconnected'); setMidiReady(false);
  }, [clearPending]);

  const open = useCallback(() => {
    if (!settings.current.active) return;
    if (retryRef.current) clearTimeout(retryRef.current);
    const old = wsRef.current; wsRef.current = null; old?.close();
    clearPending(); setStatus('connecting'); setMidiReady(false);
    let ws: WebSocket;
    try { ws = new WebSocket(settings.current.url); }
    catch { setStatus('disconnected'); setLastMessage('No se pudo abrir la conexión. Usa WSS con un certificado confiable.'); return; }
    wsRef.current = ws;
    const authTimeout = setTimeout(() => { if (wsRef.current === ws && ws.readyState === WebSocket.OPEN) ws.close(4001, 'Sin confirmación de emparejamiento'); }, 6000);
    ws.onopen = () => { if (wsRef.current === ws) ws.send(JSON.stringify({ type: 'auth', token: settings.current.token })); };
    ws.onmessage = event => {
      if (wsRef.current !== ws) return;
      let value: Record<string, unknown>;
      try { const parsed: unknown = JSON.parse(String(event.data)); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return; value = parsed as Record<string, unknown>; } catch { return; }
      if (value['type'] === 'status') {
        clearTimeout(authTimeout); attempt.current = 0;
        setStatus('connected'); setMidiReady(value['midiReady'] === true);
        setMidiPortName(typeof value['midiPortName'] === 'string' ? value['midiPortName'] : '');
        setLastMessage(value['midiReady'] === true ? 'Puente emparejado · salida MIDI lista.' : 'Puente emparejado, pero el puerto MIDI no está disponible.');
      } else if (value['type'] === 'echo' && typeof value['id'] === 'string') {
        const entry = pending.current.get(value['id']); if (!entry) return;
        clearTimeout(entry.timer); pending.current.delete(value['id']);
        setLastSent({ control: entry.control, at: Date.now() });
        setLastMessage(`MIDI enviado al puerto · ${entry.control === 'test' ? 'Prueba' : entry.control}`);
      } else if (value['type'] === 'error') {
        clearPending(); setLastMessage(typeof value['message'] === 'string' ? value['message'] : 'El puente rechazó el comando.');
      }
    };
    ws.onerror = () => { if (wsRef.current === ws) setLastMessage('Revisa la dirección, el certificado y el permiso de acceso a la red local del navegador.'); };
    ws.onclose = event => {
      clearTimeout(authTimeout); if (wsRef.current !== ws) return;
      wsRef.current = null; clearPending(); setStatus('disconnected'); setMidiReady(false);
      if (event.code === 4001 || event.code === 1008) { settings.current.active = false; setLastMessage('Emparejamiento rechazado. Revisa el código y conecta otra vez.'); return; }
      if (!settings.current.active) return;
      const delay = Math.min(15000, 1000 * 2 ** Math.min(attempt.current++, 4));
      setLastMessage('Puente desconectado. Reconectando; no se repiten comandos anteriores.');
      retryRef.current = setTimeout(() => connectRef.current(), delay);
    };
  }, [clearPending]);

  useEffect(() => { connectRef.current = open; }, [open]);
  useEffect(() => () => { settings.current.active = false; if (retryRef.current) clearTimeout(retryRef.current); wsRef.current?.close(); clearPending(); }, [clearPending]);

  const connect = useCallback((url: string, token: string) => {
    try {
      const parsed = new URL(url);
      if (!['ws:', 'wss:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error();
      if (window.location.protocol === 'https:' && parsed.protocol !== 'wss:') { setLastMessage('El sitio usa HTTPS: conecta con WSS y un certificado confiable.'); return; }
      if (token.trim().length < 24) { setLastMessage('Ingresa el código completo del archivo pairing.txt.'); return; }
      settings.current = { url: parsed.href, token: token.trim(), active: true }; attempt.current = 0; open();
    } catch { setLastMessage('Dirección inválida. Usa wss://nombre-o-IP:8787.'); }
  }, [open]);

  const send = useCallback((control: ControlId | 'test', assignment: MidiAssignment) => {
    const ws = wsRef.current;
    if (status !== 'connected' || !midiReady || !ws || ws.readyState !== WebSocket.OPEN) { setLastMessage('El puente o la salida MIDI no están listos.'); return false; }
    if (!validAssignment(assignment)) { setLastMessage('Mapeo MIDI inválido.'); return false; }
    const id = `${Date.now().toString(36)}-${++sequence.current}`;
    const timer = setTimeout(() => { pending.current.delete(id); setLastMessage('Sin confirmación del envío MIDI. No se repitió el comando.'); }, 3000);
    pending.current.set(id, { control, timer });
    try { ws.send(JSON.stringify(control === 'test' ? { type: 'midi', id, ...assignment } : { type: 'trigger', id, control, assignment })); }
    catch { clearTimeout(timer); pending.current.delete(id); setLastMessage('No se pudo enviar el comando.'); return false; }
    return true;
  }, [status, midiReady]);
  return { status, midiReady, midiPortName, lastMessage, lastSent, connect, disconnect, sendTrigger: (control: ControlId, assignment: MidiAssignment) => send(control, assignment), sendMidi: (assignment: MidiAssignment) => send('test', assignment) };
}
