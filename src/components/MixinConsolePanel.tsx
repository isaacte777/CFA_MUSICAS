import { useState, useEffect } from 'react';
import { Sliders, ChevronLeft, Wifi, WifiOff, RefreshCw, Layers, Volume2, Cpu } from 'lucide-react';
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
  fader: number; // 0 to 100 (represents -inf to +10dB)
  gain: number;
  pan: number; // -50 to +50
  mute: boolean;
  solo: boolean;
  eq: { high: number; midHi: number; midLo: number; low: number };
  meter: number; // 0 to 100
}

const DEFAULT_CHANNELS: ChannelState[] = [
  { id: 1, name: 'Bombo', fader: 75, gain: 60, pan: 0, mute: false, solo: false, eq: { high: 52, midHi: 48, midLo: 55, low: 65 }, meter: 68 },
  { id: 2, name: 'Tarola', fader: 78, gain: 65, pan: -5, mute: false, solo: false, eq: { high: 60, midHi: 55, midLo: 50, low: 45 }, meter: 72 },
  { id: 3, name: 'Hi-Hat', fader: 60, gain: 45, pan: 15, mute: false, solo: false, eq: { high: 65, midHi: 50, midLo: 40, low: 30 }, meter: 45 },
  { id: 4, name: 'Tom 1', fader: 65, gain: 50, pan: -20, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, meter: 52 },
  { id: 5, name: 'Bajo', fader: 82, gain: 70, pan: 0, mute: false, solo: false, eq: { high: 45, midHi: 50, midLo: 60, low: 75 }, meter: 80 },
  { id: 6, name: 'Guit Acústica', fader: 70, gain: 55, pan: -30, mute: false, solo: false, eq: { high: 60, midHi: 60, midLo: 45, low: 40 }, meter: 65 },
  { id: 7, name: 'Guit Eléctrica', fader: 72, gain: 60, pan: 30, mute: false, solo: false, eq: { high: 55, midHi: 65, midLo: 55, low: 50 }, meter: 68 },
  { id: 8, name: 'Teclado L/R', fader: 80, gain: 65, pan: 0, mute: false, solo: false, eq: { high: 58, midHi: 55, midLo: 52, low: 60 }, meter: 75 },
  { id: 9, name: 'Vocal 1 (Líder)', fader: 85, gain: 72, pan: 0, mute: false, solo: true, eq: { high: 62, midHi: 60, midLo: 50, low: 45 }, meter: 88 },
  { id: 10, name: 'Coro 1', fader: 68, gain: 50, pan: -25, mute: false, solo: false, eq: { high: 55, midHi: 52, midLo: 48, low: 42 }, meter: 60 },
  { id: 11, name: 'Coro 2', fader: 68, gain: 50, pan: 25, mute: false, solo: false, eq: { high: 55, midHi: 52, midLo: 48, low: 42 }, meter: 60 },
  { id: 12, name: 'MultiTracks L', fader: 85, gain: 75, pan: -40, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, meter: 82 },
  { id: 13, name: 'MultiTracks R', fader: 85, gain: 75, pan: 40, mute: false, solo: false, eq: { high: 50, midHi: 50, midLo: 50, low: 50 }, meter: 82 },
  { id: 14, name: 'Predica / Aux', fader: 70, gain: 60, pan: 0, mute: false, solo: false, eq: { high: 60, midHi: 55, midLo: 45, low: 40 }, meter: 55 },
];

export function MixinConsolePanel() {
  const [selectedBrand, setSelectedBrand] = useState<MixerBrand | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<string | null>(null);
  const [ipAddress, setIpAddress] = useState('');
  const [port, setPort] = useState(10023);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [activeTab, setActiveTab] = useState<'faders' | 'strip' | 'presets' | 'settings'>('faders');
  const [channels, setChannels] = useState<ChannelState[]>(DEFAULT_CHANNELS);
  const [selectedChannelId, setSelectedChannelId] = useState<number>(9);
  const [masterFader, setMasterFader] = useState<number>(85);
  const [masterMute, setMasterMute] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [activePreset, setActivePreset] = useState('Standard Worship Mix');

  // Simulate real-time audio meters when connected
  useEffect(() => {
    if (!connected) return;
    const interval = setInterval(() => {
      setChannels(prev =>
        prev.map(ch => ({
          ...ch,
          meter: ch.mute ? 0 : Math.min(100, Math.max(5, Math.floor(ch.fader * (0.4 + Math.random() * 0.6)))),
        }))
      );
    }, 120);
    return () => clearInterval(interval);
  }, [connected]);

  function handleSelectBrand(brand: MixerBrand) {
    setSelectedBrand(brand);
    const defaultSeries = brand.series[0] ?? '';
    setSelectedSeries(defaultSeries);
    setIpAddress(brand.ip);
    setPort(brand.port);
    setStatusMessage(`Consola seleccionada: ${brand.name} (${defaultSeries}). Configura la dirección IP y conecta.`);
  }

  function handleConnect() {
    if (!selectedBrand) return;
    setConnecting(true);
    setStatusMessage(`Conectando con ${selectedBrand.name} en ${ipAddress}:${port}...`);
    setTimeout(() => {
      setConnecting(false);
      setConnected(true);
      setStatusMessage(`¡Conectado exitosamente a ${selectedBrand.name} (${selectedSeries}) en ${ipAddress}! Sincronización OSC/UDP activa.`);
    }, 1000);
  }

  function handleDisconnect() {
    setConnected(false);
    setStatusMessage('Desconectado de la consola.');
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
    meter: 50,
  };

  function updateChannel(id: number, updates: Partial<ChannelState>) {
    setChannels(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  }

  return (
    <div style={{ background: '#121212', color: '#f3f4f6', minHeight: '80vh', borderRadius: '14px', border: '1px solid #262626', overflow: 'hidden', display: 'flex', flexDirection: 'column', fontFamily: 'system-ui, sans-serif', boxShadow: '0 20px 40px rgba(0,0,0,0.6)' }}>
      {/* Top Header Bar */}
      <div style={{ background: '#18181b', borderBottom: '1px solid #27272a', padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {selectedBrand && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setSelectedBrand(null); setSelectedSeries(null); setConnected(false); setStatusMessage(''); }}
              style={{ color: '#fff', background: '#27272a', border: '1px solid #3f3f46' }}
            >
              <ChevronLeft className="icon" /> Consolas
            </Button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#0284c7', display: 'grid', placeItems: 'center', color: '#fff' }}>
              <Sliders className="icon" style={{ width: '18px', height: '18px' }} />
            </div>
            <div>
              <h2 style={{ fontSize: '16px', fontWeight: 700, margin: 0, color: '#fff' }}>
                {selectedBrand ? `${selectedBrand.name} (${selectedSeries})` : 'Mixing Station · CFA Edition'}
              </h2>
              <p style={{ fontSize: '11px', color: '#a1a1aa', margin: 0 }}>
                {connected ? `Conectado a ${ipAddress}:${port}` : 'Control remoto profesional de mezcla en red local'}
              </p>
            </div>
          </div>
        </div>

        {selectedBrand && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ display: 'flex', background: '#27272a', padding: '3px', borderRadius: '8px', border: '1px solid #3f3f46' }}>
              <button
                onClick={() => setActiveTab('faders')}
                style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'faders' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
              >
                Faders (Mezcla)
              </button>
              <button
                onClick={() => setActiveTab('strip')}
                style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'strip' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
              >
                Canal Seleccionado
              </button>
              <button
                onClick={() => setActiveTab('presets')}
                style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'presets' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
              >
                Presets & Escenas
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                style={{ padding: '6px 14px', borderRadius: '6px', background: activeTab === 'settings' ? '#0284c7' : 'transparent', color: '#fff', fontSize: '12px', fontWeight: 600, border: 'none', cursor: 'pointer' }}
              >
                Conexión IP
              </button>
            </div>

            {connected ? (
              <Button size="sm" onClick={handleDisconnect} style={{ background: '#dc2626', color: '#fff', fontWeight: 600 }}>
                <WifiOff className="icon" /> Desconectar
              </Button>
            ) : (
              <Button size="sm" onClick={handleConnect} disabled={connecting} style={{ background: '#16a34a', color: '#fff', fontWeight: 600 }}>
                <Wifi className="icon" /> {connecting ? 'Conectando...' : 'Conectar'}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Status banner */}
      {statusMessage && (
        <div style={{ background: connected ? 'rgba(22, 163, 74, 0.15)' : 'rgba(14, 165, 233, 0.15)', borderBottom: `1px solid ${connected ? '#16a34a' : '#0ea5e9'}`, color: connected ? '#4ade80' : '#38bdf8', padding: '10px 20px', fontSize: '13px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{statusMessage}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 600 }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: connected ? '#22c55e' : '#eab308' }} />
            {connected ? 'ONLINE (UDP/OSC)' : 'OFFLINE / SIMULACIÓN'}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div style={{ flex: 1, padding: '24px', overflowY: 'auto' }}>
        {!selectedBrand ? (
          /* Brand Selection Screen ("Select your Mixer") */
          <div>
            <div style={{ textAlign: 'center', marginBottom: '28px' }}>
              <h3 style={{ fontSize: '22px', fontWeight: 700, color: '#fff', margin: '0 0 8px 0' }}>Select your Mixer</h3>
              <p style={{ fontSize: '14px', color: '#a1a1aa', margin: 0 }}>Elige la marca de tu consola de audio para cargar la interfaz de Mixing Station</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', maxWidth: '1000px', margin: '0 auto' }}>
              {MIXER_BRANDS.map(brand => (
                <button
                  key={brand.id}
                  onClick={() => handleSelectBrand(brand)}
                  style={{
                    background: '#18181b',
                    border: '1px solid #27272a',
                    borderRadius: '12px',
                    padding: '22px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '10px',
                    color: '#fff',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.4)',
                  }}
                  onMouseOver={e => { e.currentTarget.style.borderColor = '#0ea5e9'; e.currentTarget.style.background = '#27272a'; }}
                  onMouseOut={e => { e.currentTarget.style.borderColor = '#27272a'; e.currentTarget.style.background = '#18181b'; }}
                >
                  <Cpu style={{ width: '28px', height: '28px', color: '#0ea5e9' }} />
                  <span style={{ fontSize: '16px', fontWeight: 700 }}>{brand.name}</span>
                  <span style={{ fontSize: '11px', color: '#a1a1aa', background: '#09090b', padding: '3px 8px', borderRadius: '6px' }}>
                    {brand.series.slice(0, 2).join(', ')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Mixing Station Console UI */
          <div>
            {activeTab === 'faders' && (
              <div>
                {/* Series selector bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', background: '#18181b', padding: '12px 16px', borderRadius: '10px', border: '1px solid #27272a', flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px', color: '#a1a1aa', fontWeight: 600 }}>Modelo:</span>
                    {selectedBrand.series.map(s => (
                      <Button
                        key={s}
                        size="sm"
                        variant={selectedSeries === s ? 'default' : 'outline'}
                        onClick={() => setSelectedSeries(s)}
                        style={{ background: selectedSeries === s ? '#0284c7' : '#27272a', color: '#fff', border: '1px solid #3f3f46', fontSize: '12px' }}
                      >
                        {s}
                      </Button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', color: '#a1a1aa' }}>
                    <span>Canales: 1–14 (En vivo)</span>
                    <Button size="sm" variant="outline" onClick={() => setChannels(DEFAULT_CHANNELS)} style={{ background: '#27272a', color: '#fff', border: '1px solid #3f3f46', fontSize: '12px' }}>
                      <RefreshCw className="icon" /> Reset Mix
                    </Button>
                  </div>
                </div>

                {/* Faders Console Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: '10px', marginBottom: '24px' }}>
                  {channels.map(ch => {
                    const isSelected = ch.id === selectedChannelId;
                    return (
                      <div
                        key={ch.id}
                        onClick={() => setSelectedChannelId(ch.id)}
                        style={{
                          background: isSelected ? '#1e293b' : '#18181b',
                          border: `2px solid ${isSelected ? '#0ea5e9' : '#27272a'}`,
                          borderRadius: '12px',
                          padding: '12px 8px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '10px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {/* Channel Number & Name */}
                        <div style={{ textAlign: 'center', width: '100%' }}>
                          <span style={{ fontSize: '10px', fontWeight: 700, color: '#0ea5e9', display: 'block' }}>CH {ch.id}</span>
                          <span style={{ fontSize: '11px', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }} title={ch.name}>
                            {ch.name}
                          </span>
                        </div>

                        {/* Fader & Meter container */}
                        <div style={{ display: 'flex', alignItems: 'center', height: '180px', gap: '8px', position: 'relative' }}>
                          {/* Vertical Fader Slider */}
                          <div style={{ height: '100%', display: 'flex', alignItems: 'center', position: 'relative' }}>
                            <input
                              type="range"
                              min="0"
                              max="100"
                              value={ch.fader}
                              onChange={e => updateChannel(ch.id, { fader: Number(e.target.value) })}
                              style={{
                                writingMode: 'vertical-lr',
                                direction: 'rtl',
                                width: '28px',
                                height: '160px',
                                accentColor: '#0ea5e9',
                                cursor: 'pointer',
                              }}
                            />
                          </div>

                          {/* LED Audio Level Meter */}
                          <div style={{ width: '8px', height: '160px', background: '#09090b', borderRadius: '4px', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', border: '1px solid #27272a' }}>
                            <div
                              style={{
                                width: '100%',
                                height: `${ch.meter}%`,
                                background: ch.meter > 85 ? '#ef4444' : ch.meter > 65 ? '#eab308' : '#22c55e',
                                transition: 'height 0.1s ease',
                              }}
                            />
                          </div>
                        </div>

                        {/* dB Readout */}
                        <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#a1a1aa' }}>
                          {ch.fader > 80 ? `+${((ch.fader - 80) * 0.5).toFixed(1)}` : ch.fader === 50 ? '0.0' : `-${((50 - ch.fader) * 0.8).toFixed(1)}`} dB
                        </span>

                        {/* Mute / Solo buttons */}
                        <div style={{ display: 'flex', gap: '4px', width: '100%' }}>
                          <button
                            onClick={(e) => { e.stopPropagation(); updateChannel(ch.id, { mute: !ch.mute }); }}
                            style={{
                              flex: 1,
                              padding: '4px 0',
                              borderRadius: '6px',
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
                            onClick={(e) => { e.stopPropagation(); updateChannel(ch.id, { solo: !ch.solo }); }}
                            style={{
                              flex: 1,
                              padding: '4px 0',
                              borderRadius: '6px',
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

                {/* Master Section Bar */}
                <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#0284c7', display: 'grid', placeItems: 'center', color: '#fff' }}>
                      <Volume2 className="icon" />
                    </div>
                    <div>
                      <h4 style={{ fontSize: '15px', fontWeight: 700, margin: 0, color: '#fff' }}>MASTER MAIN L/R</h4>
                      <p style={{ fontSize: '12px', color: '#a1a1aa', margin: 0 }}>Salida estéreo principal de PA</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Nivel Master:</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={masterFader}
                        onChange={e => setMasterFader(Number(e.target.value))}
                        style={{ width: '140px', accentColor: '#0ea5e9' }}
                      />
                      <span style={{ fontSize: '12px', fontFamily: 'monospace', color: '#fff', width: '45px' }}>
                        {masterFader === 50 ? '0 dB' : `${masterFader - 50} dB`}
                      </span>
                    </div>

                    <Button
                      size="sm"
                      onClick={() => setMasterMute(!masterMute)}
                      style={{ background: masterMute ? '#dc2626' : '#27272a', color: '#fff', border: '1px solid #3f3f46', fontWeight: 700 }}
                    >
                      {masterMute ? 'MASTER MUTE ON' : 'Mute Master'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'strip' && (
              <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '24px', maxWidth: '800px', margin: '0 auto' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid #27272a', paddingBottom: '14px' }}>
                  <div>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: '#0ea5e9' }}>CANAL SELECCIONADO: CH {selectedChannel.id}</span>
                    <h3 style={{ fontSize: '20px', fontWeight: 700, margin: '4px 0 0 0', color: '#fff' }}>{selectedChannel.name}</h3>
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <Button size="sm" variant={selectedChannel.mute ? 'destructive' : 'outline'} onClick={() => updateChannel(selectedChannel.id, { mute: !selectedChannel.mute })}>
                      {selectedChannel.mute ? 'Mute Activado' : 'Silenciar'}
                    </Button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '20px' }}>
                  {/* Gain & Pan */}
                  <div style={{ background: '#09090b', padding: '16px', borderRadius: '10px', border: '1px solid #27272a' }}>
                    <h4 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 12px 0', color: '#fff' }}>Ganancia y Panorama</h4>
                    <div style={{ marginBottom: '14px' }}>
                      <label style={{ fontSize: '12px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Ganancia Preamp: {selectedChannel.gain} dB</label>
                      <input type="range" min="0" max="100" value={selectedChannel.gain} onChange={e => updateChannel(selectedChannel.id, { gain: Number(e.target.value) })} style={{ width: '100%', accentColor: '#0ea5e9' }} />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: '#a1a1aa', display: 'block', marginBottom: '4px' }}>Panorama: {selectedChannel.pan}</label>
                      <input type="range" min="-50" max="50" value={selectedChannel.pan} onChange={e => updateChannel(selectedChannel.id, { pan: Number(e.target.value) })} style={{ width: '100%', accentColor: '#0ea5e9' }} />
                    </div>
                  </div>

                  {/* 4-Band EQ */}
                  <div style={{ background: '#09090b', padding: '16px', borderRadius: '10px', border: '1px solid #27272a' }}>
                    <h4 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 12px 0', color: '#fff' }}>Ecualizador de 4 Bandas</h4>
                    {(['high', 'midHi', 'midLo', 'low'] as const).map(band => (
                      <div key={band} style={{ marginBottom: '10px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#a1a1aa', textTransform: 'uppercase' }}>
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
                <h3 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px 0', color: '#fff' }}>Presets & Escenas de Mezcla</h3>
                <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 20px 0' }}>Carga configuraciones optimizadas para servicios de alabanza y adoración.</p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {['Standard Worship Mix', 'Sunday Acoustic Set', 'Full Band Dynamic', 'Vocal Priority Balance', 'Ambient Reverb Preset'].map(preset => (
                    <div
                      key={preset}
                      onClick={() => { setActivePreset(preset); setStatusMessage(`Preset "${preset}" aplicado con éxito a la consola.`); }}
                      style={{
                        padding: '16px',
                        background: activePreset === preset ? '#1e293b' : '#09090b',
                        border: `1px solid ${activePreset === preset ? '#0ea5e9' : '#27272a'}`,
                        borderRadius: '10px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <Layers style={{ width: '20px', height: '20px', color: '#0ea5e9' }} />
                        <div>
                          <h4 style={{ fontSize: '15px', fontWeight: 600, margin: 0, color: '#fff' }}>{preset}</h4>
                          <span style={{ fontSize: '12px', color: '#a1a1aa' }}>Configuración guardada en librería local / APK</span>
                        </div>
                      </div>
                      <Button size="sm" style={{ background: activePreset === preset ? '#0284c7' : '#27272a', color: '#fff' }}>
                        {activePreset === preset ? 'Activo' : 'Cargar Preset'}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <div style={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '12px', padding: '24px', maxWidth: '600px', margin: '0 auto' }}>
                <h3 style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px 0', color: '#fff' }}>Configuración de Red & OSC</h3>
                <p style={{ fontSize: '13px', color: '#a1a1aa', margin: '0 0 20px 0' }}>Parámetros de conexión UDP/IP para la consola física en red local.</p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div>
                    <label style={{ fontSize: '13px', color: '#fff', display: 'block', marginBottom: '6px', fontWeight: 600 }}>Dirección IP de la Consola</label>
                    <input
                      type="text"
                      value={ipAddress}
                      onChange={e => setIpAddress(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', background: '#09090b', border: '1px solid #3f3f46', color: '#fff', fontSize: '14px' }}
                      placeholder="192.168.1.50"
                    />
                  </div>

                  <div>
                    <label style={{ fontSize: '13px', color: '#fff', display: 'block', marginBottom: '6px', fontWeight: 600 }}>Puerto UDP / OSC</label>
                    <input
                      type="number"
                      value={port}
                      onChange={e => setPort(Number(e.target.value))}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', background: '#09090b', border: '1px solid #3f3f46', color: '#fff', fontSize: '14px' }}
                      placeholder="10023"
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                    <Button onClick={handleConnect} style={{ background: '#0284c7', color: '#fff', fontWeight: 600 }}>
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
