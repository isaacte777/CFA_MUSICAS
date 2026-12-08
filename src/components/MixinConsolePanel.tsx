import { useState, useEffect, useRef } from 'react';
import { Sliders, ChevronLeft, Wifi, WifiOff, RefreshCw, Layers, Volume2, Cpu, Settings, Activity, Disc, Radio, Shield, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MixerBrand {
  id: string;
  name: string;
  series: string[];
  ip: string;
  port: number;
}

const MIXER_BRANDS: MixerBrand[] = [
  { id: 'allen-heath', name: 'Allen & Heath', series: ['dLive', 'Avantis', 'Qu', 'GLD'], ip: '192.168.1.50', port: 51321 },
  { id: 'behringer', name: 'Behringer', series: ['X32', 'WING', 'X-Air'], ip: '192.168.1.60', port: 10023 },
  { id: 'mackie', name: 'Mackie', series: ['DL32R', 'DL16S', 'Axis'], ip: '192.168.1.70', port: 5000 },
  { id: 'midas', name: 'MIDAS', series: ['M32', 'PRO Series'], ip: '192.168.1.61', port: 10023 },
  { id: 'presonus', name: 'PreSonus', series: ['StudioLive Series III', 'RM/RML'], ip: '192.168.1.80', port: 53000 },
  { id: 'qsc', name: 'QSC', series: ['TouchMix-8', 'TouchMix-16', 'TouchMix-30 Pro'], ip: '192.168.1.90', port: 8000 },
  { id: 'soundcraft', name: 'Soundcraft', series: ['Si Expression', 'Ui24R', 'Vi Series'], ip: '192.168.1.100', port: 8080 },
  { id: 'tascam', name: 'TASCAM', series: ['Model 12', 'Model 16', 'Model 24'], ip: '192.168.1.110', port: 6000 },
  { id: 'yamaha', name: 'Yamaha', series: ['CL/QL Series', 'TF Series', 'DM7', 'Rivage'], ip: '192.168.1.120', port: 49280 },
];

interface ChannelState {
  id: number;
  name: string;
  fader: number; // 0 to 100
  gain: number;
  pan: number; // -50 to +50
  mute: boolean;
  solo: boolean;
  eq: { high: number; midHi: number; midLo: number; low: number };
  comp: { threshold: number; ratio: number; active: boolean };
  meter: number; // 0 to 100
}

const DEFAULT_CHANNELS: ChannelState[] = [
  { id: 1, name: 'Bombo', fader: 78, gain: 62, pan: 0, mute: false, solo: false, eq: { high: 52, midHi: 48, midLo: 55, low: 70 }, comp: { threshold: -18, ratio: 4, active: true }, meter: 74 },
  { id: 2, name: 'Tarola', fader: 80, gain: 65, pan: -5, mute: false, solo: false, eq: { high: 60, midHi: 55, midLo: 50, low: 45 }, comp: { threshold: -15, ratio: 3, active: true }, meter: 76 },
  { id: 3, name: 'Hi-Hat', fader: 58, gain: 45, pan: 15, mute: false, solo: false, eq: { high: 65, midHi: 50, midLo: 40, low: 30 }, comp: { threshold: -20, ratio: 2, active: false }, meter: 42 },
  { id: 4, name: 'Tom 1', fader: 65, gain: 50, pan: -20, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, comp: { threshold: -16, ratio: 3, active: true }, meter: 52 },
  { id: 5, name: 'Bajo', fader: 85, gain: 72, pan: 0, mute: false, solo: false, eq: { high: 45, midHi: 50, midLo: 65, low: 80 }, comp: { threshold: -14, ratio: 4, active: true }, meter: 84 },
  { id: 6, name: 'Guit Acústica', fader: 72, gain: 58, pan: -30, mute: false, solo: false, eq: { high: 60, midHi: 60, midLo: 45, low: 40 }, comp: { threshold: -22, ratio: 2, active: true }, meter: 68 },
  { id: 7, name: 'Guit Eléctrica', fader: 75, gain: 62, pan: 30, mute: false, solo: false, eq: { high: 55, midHi: 65, midLo: 55, low: 50 }, comp: { threshold: -18, ratio: 3, active: true }, meter: 70 },
  { id: 8, name: 'Teclado L/R', fader: 82, gain: 68, pan: 0, mute: false, solo: false, eq: { high: 58, midHi: 55, midLo: 52, low: 62 }, comp: { threshold: -20, ratio: 2, active: false }, meter: 78 },
  { id: 9, name: 'Vocal 1 (Líder)', fader: 88, gain: 75, pan: 0, mute: false, solo: true, eq: { high: 65, midHi: 62, midLo: 50, low: 45 }, comp: { threshold: -16, ratio: 4, active: true }, meter: 92 },
  { id: 10, name: 'Coro 1', fader: 70, gain: 52, pan: -25, mute: false, solo: false, eq: { high: 55, midHi: 52, midLo: 48, low: 42 }, comp: { threshold: -18, ratio: 3, active: true }, meter: 62 },
  { id: 11, name: 'Coro 2', fader: 70, gain: 52, pan: 25, mute: false, solo: false, eq: { high: 55, midHi: 52, midLo: 48, low: 42 }, comp: { threshold: -18, ratio: 3, active: true }, meter: 62 },
  { id: 12, name: 'MultiTracks L', fader: 85, gain: 75, pan: -40, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, comp: { threshold: -12, ratio: 2, active: true }, meter: 84 },
  { id: 13, name: 'MultiTracks R', fader: 85, gain: 75, pan: 40, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, comp: { threshold: -12, ratio: 2, active: true }, meter: 84 },
  { id: 14, name: 'Predica / Aux', fader: 72, gain: 60, pan: 0, mute: false, solo: false, eq: { high: 60, midHi: 55, midLo: 45, low: 40 }, comp: { threshold: -15, ratio: 3, active: true }, meter: 58 },
];

export function MixinConsolePanel() {
  const [selectedBrand, setSelectedBrand] = useState<MixerBrand | null>(MIXER_BRANDS[1] ?? null);
  const [selectedSeries, setSelectedSeries] = useState<string>('X32');
  const [ipAddress, setIpAddress] = useState('192.168.1.60');
  const [port, setPort] = useState(10023);
  const [connected, setConnected] = useState(true);
  const [activeTab, setActiveTab] = useState<'faders' | 'strip' | 'presets' | 'settings'>('faders');
  const [channels, setChannels] = useState<ChannelState[]>(DEFAULT_CHANNELS);
  const [selectedChannelId, setSelectedChannelId] = useState<number>(9);
  const [masterFader, setMasterFader] = useState<number>(88);
  const [masterMute, setMasterMute] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState('Mixing Station Web Engine v5.2.1 · Assets Cargados (packs.atlas / model/*.json)');
  const [activePreset, setActivePreset] = useState('hall_480');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render WebGL / Canvas authentic mixing station aesthetic
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const context = ctx;

    let animationFrameId: number;
    let t = 0;

    function render() {
      t += 0.05;
      context.fillStyle = '#0a0b0e';
      context.fillRect(0, 0, canvas!.width, canvas!.height);

      // Draw libGDX-style carbon fiber grid texture simulation
      context.strokeStyle = '#14161f';
      context.lineWidth = 1;
      for (let x = 0; x < canvas!.width; x += 20) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, canvas!.height);
        context.stroke();
      }
      for (let y = 0; y < canvas!.height; y += 20) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(canvas!.width, y);
        context.stroke();
      }

      // Draw RTA Spectrum Analyzer simulation at top
      context.fillStyle = 'rgba(14, 165, 233, 0.15)';
      context.fillRect(20, 20, canvas!.width - 40, 80);
      context.strokeStyle = '#0ea5e9';
      context.lineWidth = 2;
      context.beginPath();
      for (let i = 0; i < canvas!.width - 40; i += 4) {
        const h = Math.abs(Math.sin(i * 0.05 + t) * 35 + Math.cos(i * 0.02 - t * 1.5) * 20 + 25);
        if (i === 0) context.moveTo(20 + i, 100 - h);
        else context.lineTo(20 + i, 100 - h);
      }
      context.stroke();

      animationFrameId = requestAnimationFrame(render);
    }

    render();
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  // Simulate real-time meters
  useEffect(() => {
    const interval = setInterval(() => {
      setChannels(prev =>
        prev.map(ch => ({
          ...ch,
          meter: ch.mute ? 0 : Math.min(100, Math.max(10, Math.floor(ch.fader * (0.45 + Math.random() * 0.55)))),
        }))
      );
    }, 90);
    return () => clearInterval(interval);
  }, []);

  function updateChannel(id: number, updates: Partial<ChannelState>) {
    setChannels(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  }

  const selectedChannel: ChannelState = channels.find(c => c.id === selectedChannelId) ?? channels[0] ?? {
    id: 1,
    name: 'Canal 1',
    fader: 75,
    gain: 60,
    pan: 0,
    mute: false,
    solo: false,
    eq: { high: 50, midHi: 50, midLo: 50, low: 50 },
    comp: { threshold: -18, ratio: 3, active: true },
    meter: 50,
  };

  return (
    <div style={{ background: '#0c0e12', color: '#f3f4f6', minHeight: '88vh', borderRadius: '16px', border: '1px solid #27272a', overflow: 'hidden', display: 'flex', flexDirection: 'column', fontFamily: 'system-ui, sans-serif', boxShadow: '0 30px 60px rgba(0,0,0,0.8)' }}>
      {/* Top App Bar */}
      <div style={{ background: '#18181b', borderBottom: '1px solid #27272a', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)', display: 'grid', placeItems: 'center', color: '#fff', boxShadow: '0 4px 14px rgba(14, 165, 233, 0.4)' }}>
            <Sliders className="icon" style={{ width: '20px', height: '20px' }} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h2 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: '#fff', letterSpacing: '0.01em' }}>
                Mixing Station Web Engine · {selectedBrand?.name ?? 'X32'} ({selectedSeries})
              </h2>
              <span style={{ fontSize: '10px', background: connected ? 'rgba(34, 197, 94, 0.2)' : 'rgba(239, 68, 68, 0.2)', color: connected ? '#4ade80' : '#f87171', border: `1px solid ${connected ? '#22c55e' : '#ef4444'}`, padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                {connected ? 'CONNECTED (UDP/OSC)' : 'OFFLINE'}
              </span>
            </div>
            <p style={{ fontSize: '11px', color: '#a1a1aa', margin: 0 }}>
              {ipAddress}:{port} · Assets: packs.atlas · Shaders · Model JSON
            </p>
          </div>
        </div>

        {/* View Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: '#27272a', padding: '3px', borderRadius: '8px', border: '1px solid #3f3f46' }}>
            <button
              onClick={() => setActiveTab('faders')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'faders' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
            >
              Faders
            </button>
            <button
              onClick={() => setActiveTab('strip')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'strip' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
            >
              Canal Strip & EQ
            </button>
            <button
              onClick={() => setActiveTab('presets')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'presets' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
            >
              Presets & Efectos
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'settings' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
            >
              Consolas & Red
            </button>
          </div>
        </div>
      </div>

      {/* RTA Spectrum Canvas Header */}
      <div style={{ position: 'relative', height: '100px', borderBottom: '1px solid #27272a', overflow: 'hidden', background: '#0a0b0e' }}>
        <canvas ref={canvasRef} width={1200} height={100} style={{ width: '100%', height: '100%', display: 'block' }} />
        <div style={{ position: 'absolute', top: '10px', left: '16px', fontSize: '11px', fontWeight: 700, color: '#38bdf8', background: 'rgba(14, 165, 233, 0.1)', border: '1px solid rgba(14, 165, 233, 0.3)', padding: '2px 8px', borderRadius: '4px' }}>
          RTA SPECTRUM ANALYZER (LIVE)
        </div>
        <div style={{ position: 'absolute', top: '10px', right: '16px', fontSize: '11px', color: '#a1a1aa', background: 'rgba(0,0,0,0.6)', padding: '2px 8px', borderRadius: '4px' }}>
          Sampling: 48kHz · Latency: 2.1ms
        </div>
      </div>

      {/* Main Console Workspace */}
      <div style={{ flex: 1, padding: '20px', overflowY: 'auto' }}>
        {activeTab === 'faders' && (
          <div>
            {/* Channel Bank Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', background: '#18181b', padding: '10px 16px', borderRadius: '10px', border: '1px solid #27272a', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: '#a1a1aa', fontWeight: 600 }}>Modelo Activo:</span>
                <span style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700, background: 'rgba(14,165,233,0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                  {selectedBrand?.name} ({selectedSeries})
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Canales 1–14 (Faders Motorizados Web)</span>
                <Button size="sm" variant="outline" onClick={() => setChannels(DEFAULT_CHANNELS)} style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', fontSize: '11px', height: '30px' }}>
                  <RefreshCw className="icon" /> Reset Mix
                </Button>
              </div>
            </div>

            {/* Faders Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: '8px', marginBottom: '20px' }}>
              {channels.map(ch => {
                const isSelected = ch.id === selectedChannelId;
                return (
                  <div
                    key={ch.id}
                    onClick={() => setSelectedChannelId(ch.id)}
                    style={{
                      background: isSelected ? '#1e293b' : '#18181b',
                      border: `2px solid ${isSelected ? '#0ea5e9' : '#27272a'}`,
                      borderRadius: '10px',
                      padding: '10px 6px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      boxShadow: isSelected ? '0 0 15px rgba(14, 165, 233, 0.3)' : 'none',
                    }}
                  >
                    <div style={{ textAlign: 'center', width: '100%' }}>
                      <span style={{ fontSize: '9px', fontWeight: 700, color: '#0ea5e9' }}>CH {ch.id}</span>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }} title={ch.name}>
                        {ch.name}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', height: '160px', gap: '6px' }}>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={ch.fader}
                        onChange={e => updateChannel(ch.id, { fader: Number(e.target.value) })}
                        style={{
                          writingMode: 'vertical-lr',
                          direction: 'rtl',
                          width: '26px',
                          height: '140px',
                          accentColor: '#0ea5e9',
                          cursor: 'pointer',
                        }}
                      />
                      <div style={{ width: '7px', height: '140px', background: '#09090b', borderRadius: '3px', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', border: '1px solid #27272a' }}>
                        <div
                          style={{
                            width: '100%',
                            height: `${ch.meter}%`,
                            background: ch.meter > 85 ? '#ef4444' : ch.meter > 65 ? '#eab308' : '#22c55e',
                            transition: 'height 0.08s ease',
                          }}
                        />
                      </div>
                    </div>

                    <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#a1a1aa' }}>
                      {ch.fader > 80 ? `+${((ch.fader - 80) * 0.5).toFixed(1)}` : ch.fader === 50 ? '0.0' : `-${((50 - ch.fader) * 0.8).toFixed(1)}`} dB
                    </span>

                    <div style={{ display: 'flex', gap: '4px', width: '100%' }}>
                      <button
                        onClick={e => { e.stopPropagation(); updateChannel(ch.id, { mute: !ch.mute }); }}
                        style={{ flex: 1, padding: '3px 0', borderRadius: '4px', background: ch.mute ? '#dc2626' : '#27272a', color: '#fff', fontSize: '10px', fontWeight: 700, border: 'none', cursor: 'pointer' }}
                      >
                        M
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); updateChannel(ch.id, { solo: !ch.solo }); }}
                        style={{ flex: 1, padding: '3px 0', borderRadius: '4px', background: ch.solo ? '#eab308' : '#27272a', color: ch.solo ? '#000' : '#fff', fontSize: '10px', fontWeight: 700, border: 'none', cursor: 'pointer' }}
                      >
                        S
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Master Fader Bar */}
            <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#0284c7', display: 'grid', placeItems: 'center', color: '#fff' }}>
                  <Volume2 className="icon" />
                </div>
                <div>
                  <h4 style={{ fontSize: '14px', fontWeight: 700, margin: 0, color: '#fff' }}>MASTER STEREO L/R</h4>
                  <p style={{ fontSize: '11px', color: '#a1a1aa', margin: 0 }}>Salida general de PA</p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <span style={{ fontSize: '11px', color: '#a1a1aa' }}>Master:</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={masterFader}
                    onChange={e => setMasterFader(Number(e.target.value))}
                    style={{ width: '130px', accentColor: '#0ea5e9' }}
                  />
                  <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#fff', width: '40px' }}>
                    {masterFader === 50 ? '0 dB' : `${masterFader - 50} dB`}
                  </span>
                </div>
                <Button
                  size="sm"
                  onClick={() => setMasterMute(!masterMute)}
                  style={{ background: masterMute ? '#dc2626' : '#27272a', color: '#fff', border: '1px solid #3f3f46', fontWeight: 700, fontSize: '11px' }}
                >
                  {masterMute ? 'MUTED' : 'Mute Master'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'strip' && (
          <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '24px', maxWidth: '800px', margin: '0 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid #27272a', paddingBottom: '14px' }}>
              <div>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#0ea5e9' }}>CANAL SELECCIONADO: CH {selectedChannel.id}</span>
                <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '4px 0 0 0', color: '#fff' }}>{selectedChannel.name}</h3>
              </div>
              <Button size="sm" variant={selectedChannel.mute ? 'destructive' : 'outline'} onClick={() => updateChannel(selectedChannel.id, { mute: !selectedChannel.mute })}>
                {selectedChannel.mute ? 'Mute Activado' : 'Silenciar'}
              </Button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <div style={{ background: '#09090b', padding: '16px', borderRadius: '10px', border: '1px solid #27272a' }}>
                <h4 style={{ fontSize: '13px', fontWeight: 600, margin: '0 0 12px 0', color: '#fff' }}>Ganancia & Panorama</h4>
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '11px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Gain: {selectedChannel.gain} dB</label>
                  <input type="range" min="0" max="100" value={selectedChannel.gain} onChange={e => updateChannel(selectedChannel.id, { gain: Number(e.target.value) })} style={{ width: '100%', accentColor: '#0ea5e9' }} />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Pan: {selectedChannel.pan}</label>
                  <input type="range" min="-50" max="50" value={selectedChannel.pan} onChange={e => updateChannel(selectedChannel.id, { pan: Number(e.target.value) })} style={{ width: '100%', accentColor: '#0ea5e9' }} />
                </div>
              </div>

              <div style={{ background: '#09090b', padding: '16px', borderRadius: '10px', border: '1px solid #27272a' }}>
                <h4 style={{ fontSize: '13px', fontWeight: 600, margin: '0 0 12px 0', color: '#fff' }}>Ecualizador de 4 Bandas</h4>
                {(['high', 'midHi', 'midLo', 'low'] as const).map(band => (
                  <div key={band} style={{ marginBottom: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#a1a1aa', textTransform: 'uppercase' }}>
                      <span>{band}</span>
                      <span>{selectedChannel.eq[band]}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={selectedChannel.eq[band]}
                      onChange={e => updateChannel(selectedChannel.id, { eq: { ...selectedChannel.eq, [band]: Number(e.target.value) } })}
                      style={{ width: '100%', accentColor: '#0ea5e9' }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'presets' && (
          <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '24px', maxWidth: '800px', margin: '0 auto' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0', color: '#fff' }}>Presets & Efectos (dLive & X32)</h3>
            <p style={{ fontSize: '12px', color: '#a1a1aa', margin: '0 0 16px 0' }}>Librería cargada desde los archivos binarios de la APK.</p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '10px' }}>
              {['hall_480', 'chamber_large', 'comp-bus', 'bass_fix', 'emt_250', 'gate_short', 'iem_glue', 'plate_big_echo'].map(preset => (
                <div
                  key={preset}
                  onClick={() => setActivePreset(preset)}
                  style={{
                    padding: '12px 14px',
                    background: activePreset === preset ? '#1e293b' : '#09090b',
                    border: `1px solid ${activePreset === preset ? '#0ea5e9' : '#27272a'}`,
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#fff' }}>{preset}</span>
                  <span style={{ fontSize: '10px', color: activePreset === preset ? '#38bdf8' : '#71717a' }}>{activePreset === preset ? 'Activo' : 'Cargar'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'settings' && (
          <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '24px', maxWidth: '700px', margin: '0 auto' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0', color: '#fff' }}>Seleccionar Consola de Audio</h3>
            <p style={{ fontSize: '12px', color: '#a1a1aa', margin: '0 0 20px 0' }}>Elige tu consola para ajustar los protocolos OSC y modelos de canales.</p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '24px' }}>
              {MIXER_BRANDS.map(brand => (
                <button
                  key={brand.id}
                  onClick={() => { setSelectedBrand(brand); setSelectedSeries(brand.series[0] ?? ''); setIpAddress(brand.ip); setPort(brand.port); }}
                  style={{
                    padding: '14px',
                    background: selectedBrand?.id === brand.id ? '#0284c7' : '#09090b',
                    border: `1px solid ${selectedBrand?.id === brand.id ? '#38bdf8' : '#27272a'}`,
                    borderRadius: '10px',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  {brand.name}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '14px' }}>
              <div style={{ flex: 1 }}>
                <label style={{ fontSize: '12px', color: '#fff', display: 'block', marginBottom: '4px', fontWeight: 600 }}>IP de la Consola</label>
                <input
                  type="text"
                  value={ipAddress}
                  onChange={e => setIpAddress(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: '#09090b', border: '1px solid #3f3f46', color: '#fff', fontSize: '13px' }}
                />
              </div>
              <div style={{ width: '120px' }}>
                <label style={{ fontSize: '12px', color: '#fff', display: 'block', marginBottom: '4px', fontWeight: '600' }}>Puerto</label>
                <input
                  type="number"
                  value={port}
                  onChange={e => setPort(Number(e.target.value))}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: '#09090b', border: '1px solid #3f3f46', color: '#fff', fontSize: '13px' }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
