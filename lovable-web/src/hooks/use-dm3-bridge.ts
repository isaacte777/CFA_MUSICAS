import { useCallback, useEffect, useRef, useState } from 'react';
import { bridgeUrl, type BridgeStatus } from '@/lib/playback-bridge';
import { dm3Key, validDM3Command, type DM3Command } from '@/lib/dm3-console';

export function useDM3Bridge() {
  const [status, setStatus] = useState<BridgeStatus>('disconnected');
  const [configured, setConfigured] = useState(false);
  const [host, setHost] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState<Record<string, number>>({});
  const socket = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pairingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sequence = useRef(0);
  const clear = useCallback(() => {
    if (pairingTimeout.current) clearTimeout(pairingTimeout.current);
    for (const timer of pending.current.values()) clearTimeout(timer);
    pending.current.clear();
  }, []);
  const disconnect = useCallback(() => {
    const old = socket.current; socket.current = null; old?.close(); clear();
    setStatus('disconnected'); setConfigured(false); setHost(''); setSent({});
  }, [clear]);
  useEffect(() => () => { socket.current?.close(); socket.current = null; clear(); }, [clear]);
  const connect = useCallback((url: string, token: string) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
      if (!['ws:', 'wss:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') throw new Error();
      if (window.location.protocol === 'https:' && parsed.protocol !== 'wss:') { setMessage('Usa WSS con un certificado confiable para conectar desde este sitio HTTPS.'); return; }
      if (token.trim().length < 24) { setMessage('Ingresa el código completo de pairing.txt.'); return; }
    } catch { setMessage('Dirección del puente inválida.'); return; }
    disconnect(); setStatus('connecting'); setMessage('Emparejando puente…');
    let ws: WebSocket;
    try { ws = new WebSocket(parsed.href); } catch { setStatus('disconnected'); setMessage('No se pudo abrir el puente.'); return; }
    socket.current = ws;
    pairingTimeout.current = setTimeout(() => { if (socket.current === ws) ws.close(); }, 6000);
    ws.onopen = () => { if (socket.current === ws) ws.send(JSON.stringify({ type: 'auth', token: token.trim() })); };
    ws.onmessage = event => {
      if (socket.current !== ws) return;
      let v: Record<string, unknown>;
      try { const data: unknown = JSON.parse(String(event.data)); if (!data || typeof data !== 'object' || Array.isArray(data)) return; v = data as Record<string, unknown>; } catch { return; }
      if (v['type'] === 'status') {
        if (pairingTimeout.current) clearTimeout(pairingTimeout.current);
        setStatus('connected'); setConfigured(v['dm3Configured'] === true);
        setHost(typeof v['dm3Host'] === 'string' ? v['dm3Host'] : '');
        const next: Record<string, number> = {};
        if (Array.isArray(v['dm3LastCommands'])) for (const c of v['dm3LastCommands']) if (validDM3Command(c)) next[dm3Key(c)] = c.value;
        setSent(next);
        setMessage(v['dm3Configured'] === true ? 'Puente emparejado · DM3 configurada · Sin lectura de la consola.' : 'Puente emparejado. Habilita console.enabled y la IP de la DM3 en config.json.');
      } else if (v['type'] === 'dm3:sent' && validDM3Command(v['command'])) {
        const c = v['command']; setSent(current => ({ ...current, [dm3Key(c)]: c.value }));
      } else if (v['type'] === 'dm3:ack' && typeof v['id'] === 'string') {
        const timer = pending.current.get(v['id']); if (!timer) return;
        clearTimeout(timer); pending.current.delete(v['id']); setMessage('OSC enviado desde el ordenador. Recepción en la DM3 no confirmada.');
      } else if (v['type'] === 'error') {
        for (const timer of pending.current.values()) clearTimeout(timer); pending.current.clear();
        setMessage(typeof v['message'] === 'string' ? v['message'] : 'El puente rechazó el comando.');
      }
    };
    ws.onerror = () => { if (socket.current === ws) setMessage('Revisa el certificado, la dirección y el permiso de red local.'); };
    ws.onclose = () => {
      if (socket.current !== ws) return;
      socket.current = null; clear(); setStatus('disconnected'); setConfigured(false); setHost(''); setSent({});
      setMessage('Puente desconectado. Reconecta manualmente; no se repiten comandos.');
    };
  }, [clear, disconnect]);
  const send = useCallback((c: DM3Command) => {
    const ws = socket.current;
    if (status !== 'connected' || !configured || !ws || ws.readyState !== WebSocket.OPEN || !validDM3Command(c)) { setMessage('El puente DM3 no está listo o el valor no es válido.'); return false; }
    if (pending.current.size >= 4) { setMessage('Espera la confirmación del puente antes de enviar otro valor.'); return false; }
    const id = `dm3-${Date.now().toString(36)}-${++sequence.current}`;
    const timer = setTimeout(() => { pending.current.delete(id); setMessage('Sin confirmación del puente. No se repitió el comando.'); }, 3000);
    pending.current.set(id, timer);
    try { ws.send(JSON.stringify({ type: 'dm3:set', id, ...c })); return true; }
    catch { clearTimeout(timer); pending.current.delete(id); setMessage('No se pudo enviar el comando DM3.'); return false; }
  }, [configured, status]);
  return { status, configured, host, message, sent, connect, disconnect, send, defaultUrl: bridgeUrl() };
}