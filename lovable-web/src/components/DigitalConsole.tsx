import { useState } from 'react';
import { AudioLines, Drum, Guitar, Mic2, Piano, Settings2, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import './digital-console.css';
const channels = [
  { name: 'Drums', icon: Drum, family: 'rhythm' }, { name: 'Perc', icon: Drum, family: 'rhythm' },
  { name: 'Bass', icon: Guitar, family: 'strings' }, { name: 'A.Gt', icon: Guitar, family: 'strings' },
  { name: 'E.Gt', icon: Guitar, family: 'strings' }, { name: 'Keys L', icon: Piano, family: 'keys' },
  { name: 'Keys R', icon: Piano, family: 'keys' }, { name: 'Voz', icon: Mic2, family: 'voice' },
  { name: 'Master', icon: Volume2, family: 'master' },
] as const;
/** Isolated rehearsal until the hardware protocol is known; no fake telemetry or hardware writes. */
export function DigitalConsole() {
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
  return <section className="dc-console" aria-label="Consola digital">
    <div className="dc-toolbar">
      <div className="dc-mode" aria-label="Vista de consola">
        <Button variant={mode === 'fader' ? 'default' : 'outline'} onClick={() => setMode('fader')} aria-pressed={mode === 'fader'}><SlidersHorizontal size={17} />Fader</Button>
        <Button variant={mode === 'pan' ? 'default' : 'outline'} onClick={() => setMode('pan')} aria-pressed={mode === 'pan'}><AudioLines size={17} />Pan</Button>
      </div>
      <span className="dc-state"><span className="pb-status-dot" />{demo ? 'ENSAYO · SIN ENVÍO' : 'SIN CONSOLA'}</span>
      <div className="dc-scene"><span>MEZCLA</span><strong>{demo ? 'Ensayo local' : 'Sin conexión'}</strong></div>
      <Button variant="outline" size="icon" title="Conexión de consola" aria-label="Conexión de consola" onClick={() => setSettings(!settings)} aria-expanded={settings}><Settings2 size={19} /></Button>
    </div>
    {settings && <div className="dc-settings" role="status"><strong>Consola pendiente de configurar</strong><p>Se necesita la marca y el modelo para conectar sus canales y recibir sus niveles reales. El puente de Playback no controla una consola de mezclas.</p></div>}
    <div className="dc-bank" role="group" aria-label="Canales de mezcla">
      {channels.map((channel, index) => {
        const Icon = channel.icon, level = levels[index] ?? -12, pan = pans[index] ?? 0;
        return <article key={channel.name} className={`dc-strip dc-${channel.family} ${muted[index] ? 'dc-muted' : ''}`}>
          <div className="dc-strip-top"><span>{index === 8 ? 'MAIN' : `CH ${String(index + 1).padStart(2, '0')}`}</span><Icon size={18} /></div>
          <output className="dc-value">{!demo ? '—' : mode === 'fader' ? `${level <= -60 ? '−∞' : level.toFixed(1)} dB` : pan === 0 ? 'C' : `${pan < 0 ? 'L' : 'R'} ${Math.abs(pan)}`}</output>
          <div className="dc-fader-area">
            <div className="dc-scale" aria-hidden="true">{(mode === 'fader' ? ['+10', '0', '−10', '−20', '−40', '−∞'] : ['R', '25', 'C', '25', 'L']).map((mark, i) => <span key={i}>{mark}</span>)}</div>
            <Slider className="dc-fader" orientation="vertical" min={mode === 'fader' ? -60 : -50} max={mode === 'fader' ? 10 : 50} step={1} value={[mode === 'fader' ? level : pan]} disabled={!demo} aria-label={`${mode === 'fader' ? 'Nivel' : 'Pan'} ${channel.name}`} onValueChange={values => {
              const value = values[0]; if (value === undefined || !demo) return;
              if (mode === 'fader') setLevels(current => current.map((entry, i) => i === index ? value : entry));
              else setPans(current => current.map((entry, i) => i === index ? value : entry));
            }} />
          </div>
          <div className="dc-strip-actions">
            <Button variant="outline" size="sm" disabled={!demo} aria-label={`Silenciar ${channel.name}`} aria-pressed={muted[index] ?? false} onClick={() => setMuted(current => current.map((entry, i) => i === index ? !entry : entry))}><VolumeX size={15} /></Button>
            <Button variant="outline" size="sm" disabled={!demo} aria-label={`Solo ${channel.name}`} aria-pressed={solo[index] ?? false} onClick={() => setSolo(current => current.map((entry, i) => i === index ? !entry : entry))}>S</Button>
          </div>
          <div className="dc-channel-name">{channel.name}</div>
        </article>;
      })}
    </div>
    <div className="dc-footer"><span>{demo ? 'Ensayo local · No controla audio ni envía comandos.' : 'Consola desconectada · Niveles no disponibles.'}</span><Button variant="outline" size="sm" aria-pressed={demo} onClick={() => demo ? reset() : setDemo(true)}>{demo ? 'Salir del ensayo' : 'Ensayar mezcla'}</Button></div>
  </section>;
}
