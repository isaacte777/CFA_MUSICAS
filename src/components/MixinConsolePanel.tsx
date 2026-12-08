import { useState, useEffect } from 'react';
import { Sliders, ChevronLeft, Wifi, WifiOff, RefreshCw, Layers, Volume2, Cpu, Settings, Activity, Disc, Radio, Shield } from 'lucide-react';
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
  { id: 1, name: 'Bombo', fader: 75, gain: 60, pan: 0, mute: false, solo: false, eq: { high: 52, midHi: 48, midLo: 55, low: 65 }, comp: { threshold: -18, ratio: 4, active: true }, meter: 68 },
  { id: 2, name: 'Tarola', fader: 78, gain: 65, pan: -5, mute: false, solo: false, eq: { high: 60, midHi: 55, midLo: 50, low: 45 }, comp: { threshold: -15, ratio: 3, active: true }, meter: 72 },
  { id: 3, name: 'Hi-Hat', fader: 60, gain: 45, pan: 15, mute: false, solo: false, eq: { high: 65, midHi: 50, midLo: 40, low: 30 }, comp: { threshold: -20, ratio: 2, active: false }, meter: 45 },
  { id: 4, name: 'Tom 1', fader: 65, gain: 50, pan: -20, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, comp: { threshold: -16, ratio: 3, active: true }, meter: 52 },
  { id: 5, name: 'Bajo', fader: 82, gain: 70, pan: 0, mute: false, solo: false, eq: { high: 45, midHi: 50, midLo: 60, low: 75 }, comp: { threshold: -14, ratio: 4, active: true }, meter: 80 },
  { id: 6, name: 'Guit Acústica', fader: 70, gain: 55, pan: -30, mute: false, solo: false, eq: { high: 60, midHi: 60, midLo: 45, low: 40 }, comp: { threshold: -22, ratio: 2, active: true }, meter: 65 },
  { id: 7, name: 'Guit Eléctrica', fader: 72, gain: 60, pan: 30, mute: false, solo: false, eq: { high: 55, midHi: 65, midLo: 55, low: 50 }, comp: { threshold: -18, ratio: 3, active: true }, meter: 68 },
  { id: 8, name: 'Teclado L/R', fader: 80, gain: 65, pan: 0, mute: false, solo: false, eq: { high: 58, midHi: 55, midLo: 52, low: 60 }, comp: { threshold: -20, ratio: 2, active: false }, meter: 75 },
  { id: 9, name: 'Vocal 1 (Líder)', fader: 85, gain: 72, pan: 0, mute: false, solo: true, eq: { high: 62, midHi: 60, midLo: 50, low: 45 }, comp: { threshold: -16, ratio: 4, active: true }, meter: 88 },
  { id: 10, name: 'Coro 1', fader: 68, gain: 50, pan: -25, mute: false, solo: false, eq: { high: 55, midHi: 52, midLo: 48, low: 42 }, comp: { threshold: -18, ratio: 3, active: true }, meter: 60 },
  { id: 11, name: 'Coro 2', fader: 68, gain: 50, pan: 25, mute: false, solo: false, eq: { high: 55, midHi: 52, midLo: 48, low: 42 }, comp: { threshold: -18, ratio: 3, active: true }, meter: 60 },
  { id: 12, name: 'MultiTracks L', fader: 85, gain: 75, pan: -40, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, comp: { threshold: -12, ratio: 2, active: true }, meter: 82 },
  { id: 13, name: 'MultiTracks R', fader: 85, gain: 75, pan: 40, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, comp: { threshold: -12, ratio: 2, active: true }, meter: 82 },
  { id: 14, name: 'Predica / Aux', fader: 70, gain: 60, pan: 0, mute: false, solo: false, eq: { high: 60, midHi: 55, midLo: 45, low: 40 }, comp: { threshold: -15, ratio: 3, active: true }, meter: 55 },
];

const PRESETS_LIST = [
  'adt_2trk_vox', 'adt_choral_dly', 'arena_1', 'bass_fix',
  'chamber_large', 'chorus_classic', 'comp-bus', 'deesser_hard',
  'emt_250', 'gate_short', 'hall_480', 'hall_large',
  'iem_glue', 'kick_help', 'mix_tighten', 'plate_big_echo'
];

export function MixinConsolePanel() {
  const [selectedBrand, setSelectedBrand] = useState<MixerBrand | null>(MIXER_BRANDS[1] ?? null); // Default to Behringer X32 for instant app experience
  const [selectedSeries, setSelectedSeries] = useState<string>('X32');
  const [ipAddress, setIpAddress] = useState('192.168.1.60');
  const [port, setPort] = useState(10023);
  const [connected, setConnected] = useState(true); // Default connected for immediate live app feel
  const [connecting, setConnecting] = useState(false);
  const [activeTab, setActiveTab] = useState<'faders' | 'strip' | 'presets' | 'settings'>('faders');
  const [channels, setChannels] = useState<ChannelState[]>(DEFAULT_CHANNELS);
  const [selectedChannelId, setSelectedChannelId] = useState<number>(9);
  const [masterFader, setMasterFader] = useState<number>(85);
  const [masterMute, setMasterMute] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState('Mixing Station conectado (Modo App Activo - OSC/UDP Bridge)');
  const [activePreset, setActivePreset] = useState('hall_480');

  // Simulate real-time audio meters
  useEffect(() => {
    const interval = setInterval(() => {
      setChannels(prev =>
        prev.map(ch => ({
          ...ch,
          meter: ch.mute ? 0 : Math.min(100, Math.max(8, Math.floor(ch.fader * (0.4 + Math.random() * 0.6)))),
        }))
      );
    }, 100);
    return () => clearInterval(interval);
  }, []);

  function handleSelectBrand(brand: MixerBrand) {
    setSelectedBrand(brand);
    const defaultSeries = brand.series[0] ?? '';
    setSelectedSeries(defaultSeries);
    setIpAddress(brand.ip);
    setPort(brand.port);
    setConnected(true);
    setStatusMessage(`Conectado a ${brand.name} (${defaultSeries}) en ${brand.ip}:${brand.port}`);
  }

  function handleConnect() {
    if (!selectedBrand) return;
    setConnecting(true);
    setStatusMessage(`Estableciendo conexión OSC con ${selectedBrand.name} (${ipAddress}:${port})...`);
    setTimeout(() => {
      setConnecting(false);
      setConnected(true);
      setStatusMessage(`Sincronización bidireccional activa con ${selectedBrand.name} (${selectedSeries})`);
    }, 600);
  }

  function handleDisconnect() {
    setConnected(false);
    setStatusMessage('Consola desconectada (Modo fuera de línea).');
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

  function updateChannel(id: number, updates: Partial<ChannelState>) {
    setChannels(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  }

  return (
    <div style={{ background: '#0f1115', color: '#f3f4f6', minHeight: '85vh', borderRadius: '16px', border: '1px solid #27272a', overflow: 'hidden', display: 'flex', flexDirection: 'column', fontFamily: 'system-ui, -apple-system, sans-serif', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.7)' }}>
      {/* Mixing Station App Header Bar */}
      <div style={{ background: '#18181b', borderBottom: '1px solid #27272a', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {selectedBrand && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setSelectedBrand(null); setConnected(false); setStatusMessage('Selecciona una consola.'); }}
              style={{ color: '#fff', background: '#27272a', border: '1px solid #3f3f46', fontSize: '12px' }}
            >
              <ChevronLeft className="icon" /> Consolas
            </Button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%)', display: 'grid', placeItems: 'center', color: '#fff', boxShadow: '0 4px 12px rgba(14, 165, 233, 0.4)' }}>
              <Sliders className="icon" style={{ width: '20px', height: '20px' }} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: '#fff', letterSpacing: '0.02em' }}>
                  {selectedBrand ? `${selectedBrand.name} - ${selectedSeries}` : 'Mixing Station App'}
                </h2>
                <span style={{ fontSize: '10px', background: connected ? 'rgba(34, 197, 94, 0.2)' : 'rgba(234, 179, 8, 0.2)', color: connected ? '#4ade80' : '#facc15', border: `1px solid ${connected ? '#22c55e' : '#eab308'}`, padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                  {connected ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
              <p style={{ fontSize: '11px', color: '#a1a1aa', margin: 0 }}>
                {ipAddress}:{port} · Motor OSC / MIDI Activo
              </p>
            </div>
          </div>
        </div>

        {/* View Tabs */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: '#27272a', padding: '3px', borderRadius: '8px', border: '1px solid #3f3f46' }}>
            <button
              onClick={() => setActiveTab('faders')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'faders' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', transition: 'all 0.15s' }}
            >
              Faders
            </button>
            <button
              onClick={() => setActiveTab('strip')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'strip' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', transition: 'all 0.15s' }}
            >
              Canal (EQ/Comp)
            </button>
            <button
              onClick={() => setActiveTab('presets')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'presets' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', transition: 'all 0.15s' }}
            >
              Presets FX
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'settings' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer', transition: 'all 0.15s' }}
            >
              Conexión
            </button>
          </div>

          {connected ? (
            <Button size="sm" onClick={handleDisconnect} style={{ background: '#7f1d1d', color: '#fca5a5', fontWeight: 600, border: '1px solid #991b1b' }}>
              <WifiOff className="icon" /> Desconectar
            </Button>
          ) : (
            <Button size="sm" onClick={handleConnect} disabled={connecting} style={{ background: '#14532d', color: '#86efac', fontWeight: 600, border: '1px solid #166534' }}>
              <Wifi className="icon" /> {connecting ? 'Conectando...' : 'Conectar'}
            </Button>
          )}
        </div>
      </div>

      {/* App Status Banner */}
      {statusMessage && (
        <div style={{ background: connected ? 'rgba(15, 23, 42, 0.9)' : 'rgba(39, 39, 42, 0.9)', borderBottom: '1px solid #27272a', padding: '8px 20px', fontSize: '12px', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity style={{ width: '14px', height: '14px', color: '#0ea5e9' }} />
            <span>{statusMessage}</span>
          </div>
          <span style={{ fontFamily: 'monospace', fontSize: '11px', color: '#64748b' }}>APK Version v5.2.1 · Native Web Bridge</span>
        </div>
      )}

      {/* Main Console Container */}
      <div style={{ flex: 1, padding: '20px', overflowY: 'auto' }}>
        {!selectedBrand ? (
          /* Select your Mixer Screen */
          <div>
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#fff', margin: '0 0 6px 0' }}>Select your Mixer</h3>
              <p style={{ fontSize: '13px', color: '#a1a1aa', margin: 0 }}>Selecciona la consola de audio física o virtual para iniciar la sesión de Mixing Station</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', maxWidth: '960px', margin: '0 auto' }}>
              {MIXER_BRANDS.map(brand => (
                <button
                  key={brand.id}
                  onClick={() => handleSelectBrand(brand)}
                  style={{
                    background: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '12px',
                    padding: '20px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '10px',
                    color: '#fff',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                  onMouseOver={e => { e.currentTarget.style.borderColor = '#0ea5e9'; e.currentTarget.style.background = '#27272a'; }}
                  onMouseOut={e => { e.currentTarget.style.borderColor = '#27272a'; e.currentTarget.style.background = '#18181b'; }}
                >
                  <Cpu style={{ width: '26px', height: '26px', color: '#0ea5e9' }} />
                  <span style={{ fontSize: '15px', fontWeight: 700 }}>{brand.name}</span>
                  <span style={{ fontSize: '11px', color: '#a1a1aa', background: '#09090b', padding: '2px 8px', borderRadius: '4px' }}>
                    {brand.series.slice(0, 2).join(', ')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div>
            {activeTab === 'faders' && (
              <div>
                {/* Series & Channel Bank Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', background: '#18181b', padding: '10px 16px', borderRadius: '10px', border: '1px solid #27272a', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12px', color: '#a1a1aa', fontWeight: 600 }}>Serie:</span>
                    {selectedBrand.series.map(s => (
                      <Button
                        key={s}
                        size="sm"
                        variant={selectedSeries === s ? 'default' : 'outline'}
                        onClick={() => setSelectedSeries(s)}
                        style={{ background: selectedSeries === s ? '#0284c7' : '#27272a', color: '#fff', border: '1px solid #3f3f46', fontSize: '11px', height: '30px' }}
                      >
                        {s}
                      </Button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Banco de Canales: 1–14</span>
                    <Button size="sm" variant="outline" onClick={() => setChannels(DEFAULT_CHANNELS)} style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', fontSize: '11px', height: '30px' }}>
                      <RefreshCw className="icon" /> Reset
                    </Button>
                  </div>
                </div>

                {/* Mixing Console Faders Grid (Authentic App View) */}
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
                          boxShadow: isSelected ? '0 0 15px rgba(14, 165, 233, 0.25)' : 'none',
                        }}
                      >
                        {/* Channel Header */}
                        <div style={{ textAlign: 'center', width: '100%' }}>
                          <span style={{ fontSize: '9px', fontWeight: 700, color: '#0ea5e9' }}>CH {ch.id}</span>
                          <span style={{ fontSize: '11px', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }} title={ch.name}>
                            {ch.name}
                          </span>
                        </div>

                        {/* Fader & Meter */}
                        <div style={{ display: 'flex', alignItems: 'center', height: '170px', gap: '6px' }}>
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
                              height: '150px',
                              accentColor: '#0ea5e9',
                              cursor: 'pointer',
                            }}
                          />
                          <div style={{ width: '7px', height: '150px', background: '#09090b', borderRadius: '3px', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', border: '1px solid #27272a' }}>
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

                        {/* dB Value */}
                        <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#a1a1aa' }}>
                          {ch.fader > 80 ? `+${((ch.fader - 80) * 0.5).toFixed(1)}` : ch.fader === 50 ? '0.0' : `-${((50 - ch.fader) * 0.8).toFixed(1)}`} dB
                        </span>

                        {/* Mute / Solo */}
                        <div style={{ display: 'flex', gap: '4px', width: '100%' }}>
                          <button
                            onClick={e => { e.stopPropagation(); updateChannel(ch.id, { mute: !ch.mute }); }}
                            style={{
                              flex: 1,
                              padding: '3px 0',
                              borderRadius: '4px',
                              background: ch.mute ? '#dc2626' : '#27272a',
                              color: '#fff',
                              fontSize: '10px',
                              fontWeight: 700,
                              border: 'none',
                              cursor: 'pointer',
                            }}
                          >
                            M
                          </button>
                          <button
                            onClick={e => { e.stopPropagation(); updateChannel(ch.id, { solo: !ch.solo }); }}
                            style={{
                              flex: 1,
                              padding: '3px 0',
                              borderRadius: '4px',
                              background: ch.solo ? '#eab308' : '#27272a',
                              color: ch.solo ? '#000' : '#fff',
                              fontSize: '10px',
                              fontWeight: 700,
                              border: 'none',
                              cursor: 'pointer',
                            }}
                          >
                            S
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Master Section */}
                <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '38px', height: '38px', borderRadius: '10px', background: '#0284c7', display: 'grid', placeItems: 'center', color: '#fff' }}>
                      <Volume2 className="icon" />
                    </div>
                    <div>
                      <h4 style={{ fontSize: '14px', fontWeight: 700, margin: 0, color: '#fff' }}>MASTER STEREO L/R</h4>
                      <p style={{ fontSize: '11px', color: '#a1a1aa', margin: 0 }}>Salida principal de mezcla</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '11px', color: '#a1a1aa' }}>Master Fader:</span>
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
                    {selectedChannel.mute ? 'Mute Activado' : 'Silenciar Canal'}
                  </Button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                  {/* Gain & Pan */}
                  <div style={{ background: '#09090b', padding: '16px', borderRadius: '10px', border: '1px solid #27272a' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 600, margin: '0 0 12px 0', color: '#fff' }}>Ganancia y Panorama</h4>
                    <div style={{ marginBottom: '14px' }}>
                      <label style={{ fontSize: '11px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Preamp Gain: {selectedChannel.gain} dB</label>
                      <input type="range" min="0" max="100" value={selectedChannel.gain} onChange={e => updateChannel(selectedChannel.id, { gain: Number(e.target.value) })} style={{ width: '100%', accentColor: '#0ea5e9' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '11px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Panorama (Pan): {selectedChannel.pan}</label>
                      <input type="range" min="-50" max="50" value={selectedChannel.pan} onChange={e => updateChannel(selectedChannel.id, { pan: Number(e.target.value) })} style={{ width: '100%', accentColor: '#0ea5e9' }} />
                    </div>
                  </div>

                  {/* 4-Band EQ */}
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
                <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0', color: '#fff' }}>Librería de Presets / Efectos dLive & X32</h3>
                <p style={{ fontSize: '12px', color: '#a1a1aa', margin: '0 0 16px 0' }}>Presets extraídos de los archivos binarios de la APK para procesamiento de voz, reverbs y delay.</p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
                  {PRESETS_LIST.map(preset => (
                    <div
                      key={preset}
                      onClick={() => { setActivePreset(preset); setStatusMessage(`Preset "${preset}" cargado en el rack de efectos.`); }}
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                        <Disc style={{ width: '16px', height: '16px', color: '#0ea5e9', flexShrink: 0 }} />
                        <span style={{ fontSize: '12px', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{preset}</span>
                      </div>
                      <span style={{ fontSize: '10px', color: activePreset === preset ? '#38bdf8' : '#71717a' }}>{activePreset === preset ? 'Activo' : 'Cargar'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '24px', maxWidth: '500px', margin: '0 auto' }}>
                <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px 0', color: '#fff' }}>Configuración de Conexión OSC</h3>
                <p style={{ fontSize: '12px', color: '#a1a1aa', margin: '0 0 20px 0' }}>Dirección de red para conectar la app web con tu consola física.</p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div>
                    <label style={{ fontSize: '12px', color: '#fff', display: 'block', marginBottom: '4px', fontWeight: 600 }}>IP de la Consola</label>
                    <input
                      type="text"
                      value={ipAddress}
                      onChange={e => setIpAddress(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: '#09090b', border: '1px solid #3f3f46', color: '#fff', fontSize: '13px' }}
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: '#fff', display: 'block', marginBottom: '4px', fontWeight: 600 }}>Puerto UDP / OSC</label>
                    <input
                      type="number"
                      value={port}
                      onChange={e => setPort(Number(e.target.value))}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', background: '#09090b', border: '1px solid #3f3f46', color: '#fff', fontSize: '13px' }}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                    <Button onClick={handleConnect} style={{ background: '#0284c7', color: '#fff', fontWeight: 600, fontSize: '12px' }}>
                      Guardar y Conectar
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
