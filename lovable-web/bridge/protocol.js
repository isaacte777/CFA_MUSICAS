export const CONTROLS = ['play','pause','previous','next','fadeOut','section1','section2','section3','section4'];
export function assignment(value) {
  if (!value || typeof value !== 'object' || !['note','cc','cc-toggle','program'].includes(value.kind)) throw new Error('Tipo MIDI inválido.');
  for (const [key,max] of [['channel',15],['number',127],['velocity',127]]) {
    if (!Number.isInteger(value[key]) || value[key] < 0 || value[key] > max) throw new Error(`${key} fuera de rango.`);
  }
  return { channel:value.channel, kind:value.kind, number:value.number, velocity:value.velocity };
}
export function command(value, defaults) {
  if (!value || typeof value !== 'object' || typeof value.id !== 'string' || value.id.length > 80) throw new Error('Comando inválido.');
  if (value.type === 'trigger' && CONTROLS.includes(value.control)) return { id:value.id, control:value.control, assignment:assignment(value.assignment ?? defaults[value.control]) };
  if (value.type === 'midi') return { id:value.id, control:'test', assignment:assignment(value) };
  throw new Error('Control desconocido.');
}
export function midiBytes(value, on = true) {
  const a = assignment(value);
  if (a.kind === 'program') return [0xc0+a.channel,a.number];
  return [((a.kind === 'note') ? (on ? 0x90 : 0x80) : 0xb0)+a.channel,a.number,on ? a.velocity : 0];
}
export function createMidiSender(output, schedule = setTimeout, onFailure = () => {}) {
  const toggles = new Map();
  return value => {
    const a = assignment(value), key = `${a.channel}:${a.number}`;
    const on = a.kind !== 'cc-toggle' || !toggles.get(key);
    const bytes = midiBytes(a,on);
    output.sendMessage(bytes);
    if (a.kind === 'cc-toggle') toggles.set(key,on);
    if (a.kind === 'note') schedule(() => { try { output.sendMessage(midiBytes(a,false)); } catch (error) { onFailure(error); } },100);
    return bytes;
  };
}
