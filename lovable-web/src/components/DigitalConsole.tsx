import { useState } from 'react';
import { AudioLines, Drum, Guitar, Mic2, Piano, PlugZap, Settings2, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useDM3Bridge } from '@/hooks/use-dm3-bridge';
import { dm3Key, type DM3Command } from '@/lib/dm3-console';
import './digital-console.css';
const channels = [
  { name: 'Drums', icon: Drum, family: 'rhythm' }, { name: 'Perc', icon: Drum, family: 'rhythm' },
  { name: 'Bass', icon: Guitar, family: 'strings' }, { name: 'A.Gt', icon: Guitar, family: 'strings' },
  { name: 'E.Gt', icon: Guitar, family: 'strings' }, { name: 'Keys L', icon: Piano, family: 'keys' },
  { name: 'Keys R', icon: Piano, family: 'keys' }, { name: 'Voz', icon: Mic2, family: 'voice' },
  ...Array.from({ length: 8 }, (_, i) => ({ name: `CH ${i + 9}`, icon: Mic2, family: 'voice' })),
  { name: 'Master', icon: Volume2, family: 'master' },
] as const;
/** Official DM3 OSC is send-only. Rehearsal is isolated; real values are last sends, not desk readings. */
export function DigitalConsole() {
  const bridge = useDM3Bridge();
  const [url, setUrl] = useState(bridge.defaultUrl);
  const [token, setToken] = useState('');
  const [armed, setArmed] = useState(false);
  const [bank, setBank] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, number>>({});
  const [demo, setDemo] = useState(false);
  const [mode, setMode] = useState<'fader' | 'pan'>('fader');
  const [settings, setSettings] = useState(false);
  const [levels, setLevels] = useState(channels.map(() => -12));
  const [pans, setPans] = useState(channels.map(() => 0));
  const [muted, setMuted] = useState(channels.map(() => false));
  const [solo, setSolo] = useState(channels.map(() => false));
  const reset = () => {
    setDemo(false); setLevels(channels.map(() => -12)); setPans(channels.map(() => 0));
    setMuted(channels.map(() => false)); setSolo(channels.map(() => false));
  };
  const connected = bridge.status === 'connected' && bridge.configured;
  const enabled = connected && armed && !demo;
  const commandFor = (index: number, parameter: DM3Command['parameter'], value: number): DM3Command => ({ group: index === 16 ? 'St' : 'InCh', channel: index === 16 ? 1 : index + 1, parameter, value });
  const indexes = [...Array.from({ length: 8 }, (_, i) => bank * 8 + i), 16];
  return <section className="dc-console" aria-label="Consola digital">
    <div className="dc-toolbar">
      <div className="dc-mode" aria-label="Vista de consola">
        <Button variant={mode === 'fader' ? 'default' : 'outline'} onClick={() => setMode('fader')} aria-pressed={mode === 'fader'}><SlidersHorizontal size={17} />Fader</Button>
        <Button variant={mode === 'pan' ? 'default' : 'outline'} onClick={() => setMode('pan')} aria-pressed={mode === 'pan'}><AudioLines size={17} />Pan</Button>
      </div>
      <span className="dc-state"><span className="pb-status-dot" />{demo ? 'ENSAYO · SIN ENVÍO' : enabled ? 'ENVÍO OSC · SIN TELEMETRÍA' : connected ? 'PUENTE LISTO · ENVÍO BLOQUEADO' : 'SIN CONEXIÓN'}</span>
      <div className="dc-scene"><span>YAMAHA DM3</span><strong>{demo ? 'Ensayo local' : bridge.host || 'Sin conexión'}</strong></div>
      <Button variant="outline" size="icon" title="Conexión de consola" aria-label="Conexión de consola" onClick={() => setSettings(!settings)} aria-expanded={settings}><Settings2 size={19} /></Button>
    </div>
    {settings && <div className="dc-settings">
      <strong>Yamaha DM3 · OSC / UDP 49900</strong>
      <form className="dc-connection" onSubmit={event => { event.preventDefault(); setArmed(false); setDrafts({}); bridge.connect(url, token); }}>
        <label>Dirección del puente<input aria-label="Dirección del puente DM3" type="url" value={url} onChange={e => setUrl(e.target.value)} required /></label>
        <label>Código de emparejamiento<input aria-label="Código de emparejamiento DM3" type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} required /></label>
        <Button type="submit" disabled={demo || bridge.status === 'connecting'}><PlugZap size={16} />{bridge.status === 'connected' ? 'Reconectar' : 'Conectar puente'}</Button>
        {bridge.status !== 'disconnected' && <Button type="button" variant="outline" onClick={() => { setArmed(false); setDrafts({}); bridge.disconnect(); }}><X size={16} />Desconectar</Button>}
      </form>
      <p>El destino se configura en el ordenador: <code>console.enabled: true</code> y <code>console.host</code> con la IP de “For Mixer Control”. No usa las conexiones Dante ni MIDI.</p>
      <p>OSC no confirma la recepción ni devuelve los niveles reales. Los cambios hechos en la consola no aparecen aquí. Comprueba el audio y la DM3 antes del servicio.</p>
      {connected && !demo && <label className="dc-arm"><input type="checkbox" checked={armed} onChange={e => { setArmed(e.target.checked); setDrafts({}); }} />Habilitar envío de cambios a la DM3</label>}
      <p role="status" aria-live="polite">{bridge.message}</p>
    </div>}
    <div className="dc-banks" aria-label="Banco de entradas">
      <Button variant={bank === 0 ? 'default' : 'outline'} size="sm" aria-pressed={bank === 0} onClick={() => setBank(0)}>CH 1–8</Button>
      <Button variant={bank === 1 ? 'default' : 'outline'} size="sm" aria-pressed={bank === 1} onClick={() => setBank(1)}>CH 9–16</Button>
      <span>{demo ? 'Ensayo' : 'Últimos envíos · no niveles reales'}</span>
    </div>
    <div className="dc-bank" role="group" aria-label="Canales de mezcla">
      {indexes.map(index => {
        const channel = channels[index]; if (!channel) return null;
        const name = index === 16 ? 'Master' : demo ? channel.name : `CH ${String(index + 1).padStart(2, '0')}`;
        const Icon = channel.icon;
        const key = dm3Key(commandFor(index, mode === 'fader' ? 'level' : 'pan', 0));
        const last = bridge.sent[key];
        const realValue = last === undefined ? undefined : mode === 'fader' ? last === -32768 ? -71 : last / 100 : last;
        const value = demo ? mode === 'fader' ? levels[index] ?? -12 : pans[index] ?? 0 : drafts[key] ?? realValue ?? (mode === 'fader' ? -71 : 0);
        const display = demo ? value : realValue;
        const isMuted = demo ? muted[index] : bridge.sent[dm3Key(commandFor(index, 'on', 0))] === 0;
        return <article key={index} className={`dc-strip dc-${channel.family} ${isMuted ? 'dc-muted' : ''}`}>
          <div className="dc-strip-top"><span>{index === 16 ? 'ST 1' : `CH ${String(index + 1).padStart(2, '0')}`}</span><Icon size={18} /></div>
          <output className="dc-value">{display === undefined ? '—' : mode === 'fader' ? `${display <= (demo ? -60 : -71) ? '−∞' : display.toFixed(1)} dB` : display === 0 ? 'C' : `${display < 0 ? 'L' : 'R'} ${Math.abs(display)}`}</output>
          <div className="dc-fader-area">
            <div className="dc-scale" aria-hidden="true">{(mode === 'fader' ? ['+10', '0', '−10', '−20', '−40', '−∞'] : ['R', '25', 'C', '25', 'L']).map((mark, i) => <span key={i}>{mark}</span>)}</div>
            <Slider className="dc-fader" orientation="vertical" min={mode === 'fader' ? demo ? -60 : -71 : -63} max={mode === 'fader' ? 10 : 63} step={1} value={[value]} disabled={!demo && !enabled} aria-label={`${mode === 'fader' ? 'Nivel' : 'Pan'} ${name}`} onValueChange={values => {
              const next = values[0]; if (next === undefined) return;
              if (!demo) { if (enabled) setDrafts(current => ({ ...current, [key]: next })); return; }
              if (mode === 'fader') setLevels(current => current.map((entry, i) => i === index ? next : entry));
              else setPans(current => current.map((entry, i) => i === index ? next : entry));
            }} onValueCommit={values => {
              const next = values[0]; if (next === undefined || demo || !enabled) return;
              bridge.send(commandFor(index, mode === 'fader' ? 'level' : 'pan', mode === 'fader' ? next <= -71 ? -32768 : Math.round(next * 100) : next));
              setDrafts(current => { const copy = { ...current }; delete copy[key]; return copy; });
            }} />
          </div>
          <div className="dc-strip-actions">
            <Button variant="outline" size="sm" disabled={!demo && !enabled} title={`Silenciar ${name}`} aria-label={`Silenciar ${name}`} aria-pressed={isMuted ?? false} onClick={() => demo ? setMuted(current => current.map((entry, i) => i === index ? !entry : entry)) : bridge.send(commandFor(index, 'on', 0))}><VolumeX size={15} /></Button>
            {demo ? <Button variant="outline" size="sm" aria-label={`Solo ${name}`} aria-pressed={solo[index] ?? false} onClick={() => setSolo(current => current.map((entry, i) => i === index ? !entry : entry))}>S</Button> : <Button variant="outline" size="sm" disabled={!enabled} title={`Activar ${name}`} aria-label={`Activar ${name}`} onClick={() => bridge.send(commandFor(index, 'on', 1))}><Volume2 size={15} /></Button>}
          </div>
          <div className="dc-channel-name">{name}</div>
        </article>;
      })}
    </div>
    <div className="dc-footer"><span>{demo ? 'Ensayo local · No controla audio ni envía comandos.' : bridge.message || 'DM3 desconectada · Niveles no disponibles.'}</span><Button variant="outline" size="sm" aria-pressed={demo} onClick={() => { setArmed(false); setDrafts({}); if (demo) reset(); else { bridge.disconnect(); setDemo(true); } }}>{demo ? 'Salir del ensayo' : 'Ensayar mezcla'}</Button></div>
  </section>;
}
