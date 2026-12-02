/**
 * Puente local de control Playback (CFA Músicas)
 * ===============================================================
 * Traduce eventos WebSocket desde el panel web en el navegador a mensajes
 * MIDI reales que se envían por un puerto MIDI virtual (o red) hacia la app
 * Playback (Secuencias.com / MultiTracks) en un iPhone o iPad.
 *
 * Arquitectura:
 *   Panel web  --(WebSocket)-->  este puente  --(MIDI)-->  iPhone/iPad
 *
 * El iPhone/iPad recibe MIDI por Network MIDI / RTP-MIDI: el puerto virtual
 * creado aquí se enlaza a una sesión de red (rtpMIDI en macOS/Windows o la
 * sesión Network MIDI del dispositivo) y Playback "aprende" cada botón.
 *
 * Ejecutar:  npm install && npm start
 * Requerimientos: Node.js >= 18. La librería `midi` (node-midi) compila un
 * binding nativo (RtMidi): en Windows/macOS suele instalar sin fricción;
 * en Linux puede requerir build-tools (gcc, python).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------

/** Lee config.json (se permite sobreescribir con variables de entorno). */
function loadConfig() {
  const file = path.join(__dirname, 'config.json');
  let cfg = {};
  try {
    cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.warn(`[config] No se pudo leer config.json (${err.message}). Usando defaults.`);
  }
  cfg.websocketPort = Number(process.env.BRIDGE_WS_PORT || cfg.websocketPort || 8787);
  cfg.httpPort = Number(process.env.BRIDGE_HTTP_PORT || cfg.httpPort || 8788);
  cfg.midi = cfg.midi || { outputPortName: 'CFA Playback Bridge', virtualPort: true };
  cfg.assignments = cfg.assignments || {};
  return cfg;
}

const config = loadConfig();

// ---------------------------------------------------------------------------
// MIDI: apertura del puerto y envío de mensajes
// ---------------------------------------------------------------------------

/**
 * La librería `midi` es CommonJS; se carga con interop default en ESM.
 * Se carga de forma tolerante: si no está disponible (binding nativo
 * ausente), el puente sigue corriendo en "modo web-only" y solo rechaza
 * los eventos de envío con un log claro.
 */
let midiOutput = null;
let midiAvailable = false;
let midiReady = false;

try {
  const midi = (await import('midi')).default;
  midiOutput = new midi.Output();
  midiAvailable = true;
} catch (err) {
  console.error(
    '[midi] No se pudo cargar la librería `midi`. El puente seguirá activo,\n' +
      '       pero NO podrá enviar mensajes MIDI. Revisa que esté instalada\n' +
      `       (npm install) y que el binding nativo compiled (${err.message}).`,
  );
}

/** Lista y imprime los puertos MIDI disponibles (para depurar). */
function listPorts() {
  if (!midiAvailable || !midiOutput) return [];
  try {
    return midiOutput.getPorts();
  } catch {
    return [];
  }
}

/** Abre (o reabre) el puerto MIDI de salida. */
function openMidiPort() {
  if (!midiAvailable || !midiOutput) return;
  try {
    const name = config.midi.outputPortName || 'CFA Playback Bridge';
    if (config.midi.virtualPort) {
      // Puerto virtual: lo crea nosotros y lo enlaza rtpMIDI / Network MIDI.
      midiOutput.openVirtualPort(name);
      console.log(`[midi] Puerto virtual creado: "${name}"`);
    } else {
      // Puerto existente: lo busca entre los disponibles por nombre.
      const ports = listPorts();
      const found = ports.find((p) => p.name.includes(name));
      if (!found) {
        console.warn(
          `[midi] No se encontró el puerto "${name}". Puertos disponibles:\n` +
            ports.map((p) => `        - ${p.name}`).join('\n'),
        );
        midiReady = false;
        return;
      }
      midiOutput.openPort(found.id);
      console.log(`[midi] Puerto abierto: "${found.name}" (id ${found.id})`);
    }
    midiReady = true;
    console.log('[midi] Puerto MIDI de salida listo para enviar.');
  } catch (err) {
    console.error(`[midi] Fallo al abrir el puerto MIDI: ${err.message}`);
    midiReady = false;
  }
}

/** Reconecta el puerto si se cerró (ej. reinicio de rtpMIDI). */
function ensureMidiPort() {
  if (!midiAvailable) return;
  if (!midiReady) {
    openMidiPort();
  }
}

/**
 * Convierte una asignación a bytes MIDI y lo envía.
 * @returns {boolean} true si se envió.
 */
function sendAssignment(assignment) {
  if (!midiReady || !midiOutput) {
    console.warn('[midi] Ignorado: puerto MIDI no listo.');
    return false;
  }
  const ch = Math.min(15, Math.max(0, assignment.channel | 0));
  const num = Math.min(127, Math.max(0, assignment.number | 0));
  const vel = Math.min(127, Math.max(0, assignment.velocity | 0));

  try {
    switch (assignment.kind) {
      case 'note':
        // Note On: 0x90 + canal, nota, velocity.
        midiOutput.sendMessage([0x90 + ch, num, vel]);
        console.log(`[midi] Note ON  ch${ch + 1} nota ${num} vel ${vel}`);
        break;
      case 'cc':
        // Control Change: 0xB0 + canal, nº CC, valor.
        midiOutput.sendMessage([0xb0 + ch, num, vel]);
        console.log(`[midi] CC      ch${ch + 1} nº ${num} = ${vel}`);
        break;
      case 'cc-toggle':
        // CC alterna entre máximo y mínimo (para toggles como fade).
        midiOutput.sendMessage([0xb0 + ch, num, vel]);
        console.log(`[midi] CC-TOG ch${ch + 1} nº ${num} = ${vel}`);
        break;
      case 'program':
        // Program Change: 0xC0 + canal, valor.
        midiOutput.sendMessage([0xc0 + ch, num]);
        console.log(`[midi] PROG   ch${ch + 1} = ${num}`);
        break;
      default:
        console.warn(`[midi] Tipo de mensaje desconocido: ${assignment.kind}`);
        return false;
    }
    return true;
  } catch (err) {
    console.error(`[midi] Fallo al enviar mensaje: ${err.message}`);
    return false;
  }
}

/** Envía un mensaje MIDI directo (modo prueba desde el panel). */
function sendDirectMidi({ channel, kind, number, velocity = 100 }) {
  return sendAssignment({ channel, kind, number, velocity });
}

// Abrir el puerto al iniciar.
if (midiAvailable) openMidiPort();

// ---------------------------------------------------------------------------
// Servidor HTTP (health + status)
// ---------------------------------------------------------------------------

const httpServer = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const url = new URL(req.url || '/', `http://localhost:${config.httpPort}`);

  if (url.pathname === '/' || url.pathname === '/health' || url.pathname === '/status') {
    res.writeHead(200);
    res.end(
      JSON.stringify(
        {
          ok: true,
          midiReady,
          midiPortName: config.midi.outputPortName,
          midiVirtual: Boolean(config.midi.virtualPort),
          midiPorts: listPorts().map((p) => p.name),
          clients: clients.size,
          assignments: Object.keys(config.assignments).length,
        },
        null,
        2,
      ),
    );
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'ruta no encontrada' }));
});

httpServer.listen(config.httpPort, () => {
  console.log(`[http] Servidor de estado en http://localhost:${config.httpPort}/status`);
});

// ---------------------------------------------------------------------------
// Servidor WebSocket
// ---------------------------------------------------------------------------

const wss = new WebSocketServer({ port: config.websocketPort });

/** Mapa de clientes conectados (para broadcast). */
const clients = new Set();

wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress;
  clients.add(ws);
  console.log(`[ws] Cliente conectado (${clients.size} en línea) desde ${ip}`);

  // Confirmar al cliente que el puente está listo.
  sendTo(ws, { type: 'status', state: 'connected' });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      console.warn('[ws] Mensaje no JSON recibido:', String(raw));
      sendTo(ws, { type: 'error', message: 'Mensaje inválido.' });
      return;
    }

    if (msg.type === 'trigger' && msg.control) {
      const assignment = config.assignments[msg.control];
      if (!assignment) {
        console.warn(`[ws] Control sin mapeo: ${msg.control}`);
        sendTo(ws, { type: 'error', message: `Control sin mapeo: ${msg.control}` });
        return;
      }
      console.log(`[ws] Trigger → ${msg.control}  ${JSON.stringify(assignment)}`);
      const ok = sendAssignment(assignment);
      sendTo(ws, { type: 'echo', control: msg.control });
      if (!ok) {
        sendTo(ws, { type: 'error', message: 'No se pudo enviar (puerto MIDI no listo).' });
      }
      return;
    }

    if (msg.type === 'midi') {
      console.log(`[ws] MIDI directo → ${JSON.stringify(msg)}`);
      const ok = sendDirectMidi(msg);
      sendTo(ws, { type: 'echo', control: 'midi' });
      if (!ok) {
        sendTo(ws, { type: 'error', message: 'No se pudo enviar (puerto MIDI no listo).' });
      }
      return;
    }

    console.warn('[ws] Tipo de mensaje desconocido:', msg.type);
    sendTo(ws, { type: 'error', message: 'Tipo de mensaje desconocido.' });
  });

  ws.on('close', () => {
    clients.delete(ws);
    console.log(`[ws] Cliente desconectado (${clients.size} en línea)`);
  });

  ws.on('error', (err) => {
    console.error('[ws] Error del cliente:', err.message);
    clients.delete(ws);
  });
});

wss.on('error', (err) => {
  console.error('[ws] Error del servidor WebSocket:', err.message);
});

/** Envía un mensaje JSON a un cliente. */
function sendTo(ws, obj) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(obj));
}

// Broadcast del estado a todos los clientes cuando cambia.
function broadcastStatus(state) {
  for (const ws of clients) sendTo(ws, { type: 'status', state });
}

// ---------------------------------------------------------------------------
// Reconexión / vigilancia del puerto MIDI
// ---------------------------------------------------------------------------

// Si el puerto virtual se cierra (ej. rtpMIDI se reinicia), lo reabrimos.
setInterval(() => {
  if (!midiAvailable || !midiReady) {
    ensureMidiPort();
  }
}, 15000);

// Informar a todos si el puerto MIDI cambia a disponible/no disponible.
const prevReady = midiReady;
setInterval(() => {
  if (midiAvailable && prevReady !== midiReady) {
    broadcastStatus(midiReady ? 'connected' : 'disconnected');
    console.log(`[midi] Estado MIDI actualizado → ${midiReady ? 'listo' : 'no listo'}`);
  }
}, 5000);

// ---------------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------------

console.log('============================================================');
console.log('  Puente de control Playback — CFA Músicas');
console.log('============================================================');
console.log(`  WebSocket : ws://localhost:${config.websocketPort}`);
console.log(`  Estado    : http://localhost:${config.httpPort}/status`);
console.log(`  MIDI      : puerto "${config.midi.outputPortName}" (${config.midi.virtualPort ? 'virtual' : 'existente'})`);
console.log(`  Mapeos    : ${Object.keys(config.assignments).length} controles`);
console.log('------------------------------------------------------------');
if (!midiReady) {
  console.warn('  ⚠ El puerto MIDI no está listo todavía. Revisa los logs arriba.');
} else {
  console.log('  ✓ Puerto MIDI listo. Abre el panel web y prueba un botón.');
}
console.log('============================================================');

// Cierre graceful.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log(`\n[${sig}] Cerrando puente…`);
    try {
      if (midiOutput) midiOutput.closePort();
    } catch {
      /* ignore */
    }
    wss.close();
    httpServer.close();
    process.exit(0);
  });
}
