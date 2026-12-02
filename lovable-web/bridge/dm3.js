import dgram from 'node:dgram';
import { toBuffer } from 'osc-min';

// Yamaha DM3 OSC Specifications v1.0.0, UDP 49900. Send-only: no invented feedback.
export function dm3Command(value) {
  if (!value || value.type !== 'dm3:set' || typeof value.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(value.id)) throw new Error('Comando DM3 inválido.');
  const { group, channel, parameter, value: amount } = value;
  if (!['InCh', 'St'].includes(group) || !Number.isInteger(channel) || channel < 1 || channel > (group === 'InCh' ? 16 : 1)) throw new Error('Canal DM3 inválido.');
  const path = parameter === 'level' ? 'Fader/Level' : parameter === 'pan' ? (group === 'St' ? 'Out/Balance' : 'ToSt/Pan') : parameter === 'on' ? 'Fader/On' : null;
  if (!path || !Number.isInteger(amount)) throw new Error('Parámetro DM3 inválido.');
  if (parameter === 'level' && amount !== -32768 && (amount < -13800 || amount > 1000)) throw new Error('Nivel DM3 fuera de rango.');
  if (parameter === 'pan' && (amount < -63 || amount > 63)) throw new Error('Pan DM3 fuera de rango.');
  if (parameter === 'on' && ![0, 1].includes(amount)) throw new Error('Estado DM3 inválido.');
  const address = `/yosc:req/set/MIXER:Current/${group}/${path}/${channel}/1`;
  const encoded = toBuffer({ address, args: [{ type: 'integer', value: amount }] });
  return { id: value.id, command: { group, channel, parameter, value: amount }, packet: Buffer.from(encoded.buffer, encoded.byteOffset, encoded.byteLength) };
}

export function privateIPv4(host) {
  if (typeof host !== 'string' || !/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  const octets = host.split('.').map(Number);
  if (octets.some(n => n > 255)) return false;
  return octets[0] === 10 || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) || (octets[0] === 192 && octets[1] === 168);
}

export function createDM3(config, { socketFactory = () => dgram.createSocket('udp4') } = {}) {
  const configured = config?.enabled === true && privateIPv4(config.host);
  const socket = configured ? socketFactory() : null;
  let stopped = false, failure = null;
  socket?.on('error', error => { failure = error; });
  return {
    configured,
    host: configured ? config.host : '',
    async send(parsed) {
      if (!socket || stopped) throw new Error('Configura y habilita la Yamaha DM3 en config.json del puente.');
      if (failure) { const error = failure; failure = null; throw error; }
      await new Promise((resolve, reject) => socket.send(parsed.packet, 49900, config.host, error => error ? reject(error) : resolve()));
      // Only confirms delivery to the operating system, not receipt by the console.
    },
    close() { stopped = true; try { socket?.close(); } catch {} },
  };
}