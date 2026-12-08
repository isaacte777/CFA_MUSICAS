import { useState } from 'react';
import { Settings, HelpCircle, CheckCircle2, Sliders, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';

const MIXER_BRANDS = [
  { id: 'allen-heath', name: 'Allen&Heath', series: ['dLive', 'Avantis', 'Qu', 'GLD'] },
  { id: 'behringer', name: 'behringer', series: ['X32', 'WING', 'X-Air'] },
  { id: 'mackie', name: 'Mackie', series: ['DL32R', 'DL16S', 'Axis'] },
  { id: 'midas', name: 'MIDAS', series: ['M32', 'PRO Series'] },
  { id: 'presonus', name: 'PreSonus', series: ['StudioLive Series III', 'RM/RML'] },
  { id: 'qsc', name: 'QSC', series: ['TouchMix-8', 'TouchMix-16', 'TouchMix-30 Pro'] },
  { id: 'soundcraft', name: 'Soundcraft', series: ['Si Expression', 'Ui24R', 'Vi Series'] },
  { id: 'tascam', name: 'TASCAM', series: ['Model 12', 'Model 16', 'Model 24'] },
  { id: 'yamaha', name: 'Yamaha', series: ['CL/QL Series', 'TF Series', 'DM7', 'Rivage'] },
];

export function MixinConsolePanel() {
  const [selectedBrand, setSelectedBrand] = useState<typeof MIXER_BRANDS[0] | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  function handleSelectBrand(brand: typeof MIXER_BRANDS[0]) {
    setSelectedBrand(brand);
    setSelectedSeries(brand.series[0]);
    setStatusMessage(`Mezclador seleccionado: ${brand.name}. Configura tu serie o conexión.`);
  }

  function handleConnectMixer() {
    if (!selectedBrand || !selectedSeries) return;
    setStatusMessage(`Conectado a ${selectedBrand.name} (${selectedSeries}). Listo para sincronizar en red local.`);
  }

  return (
    <div style={{ background: '#121212', color: '#ffffff', padding: '24px', borderRadius: '16px', border: '1px solid #333', fontFamily: 'system-ui, sans-serif' }}>
      {/* App Header Bar resembling Mixing Station */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #262626', paddingBottom: '16px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {selectedBrand && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => { setSelectedBrand(null); setSelectedSeries(null); setStatusMessage(''); }}
              style={{ color: '#fff', padding: '6px 10px', background: '#222' }}
            >
              <ChevronLeft className="icon" /> Volver
            </Button>
          )}
          <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0, letterSpacing: '0.5px' }}>
            {selectedBrand ? selectedBrand.name : 'Mixing Station (CFA Edition)'}
          </h2>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <Button variant="ghost" size="sm" style={{ color: '#aaa', background: 'transparent' }} title="Configuración">
            <Settings className="icon" />
          </Button>
          <Button variant="ghost" size="sm" style={{ color: '#aaa', background: 'transparent' }} title="Ayuda">
            <HelpCircle className="icon" />
          </Button>
        </div>
      </div>

      {statusMessage && (
        <div style={{ background: 'rgba(14, 165, 233, 0.15)', border: '1px solid #0ea5e9', color: '#38bdf8', padding: '12px 16px', borderRadius: '8px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px' }}>
          <CheckCircle2 className="icon" style={{ flexShrink: 0 }} />
          <span>{statusMessage}</span>
        </div>
      )}

      {!selectedBrand ? (
        <>
          <div style={{ textAlign: 'center', marginBottom: '24px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 500, color: '#e5e7eb', margin: '0 0 6px 0' }}>Select your Mixer</h3>
            <p style={{ fontSize: '13px', color: '#9ca3af', margin: 0 }}>Elige la marca de tu consola de audio para iniciar la mezcla</p>
          </div>

          {/* Grid matching Mixing Station UI */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px' }}>
            {MIXER_BRANDS.map((brand) => (
              <button
                key={brand.id}
                onClick={() => handleSelectBrand(brand)}
                style={{
                  background: '#1e1e1e',
                  border: '1px solid #333',
                  borderRadius: '12px',
                  height: '90px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontSize: '16px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: '0 4px 6px rgba(0,0,0,0.3)',
                  padding: '12px',
                  textAlign: 'center',
                }}
                onMouseOver={(e) => { e.currentTarget.style.borderColor = '#0ea5e9'; e.currentTarget.style.background = '#252525'; }}
                onMouseOut={(e) => { e.currentTarget.style.borderColor = '#333'; e.currentTarget.style.background = '#1e1e1e'; }}
              >
                {brand.name}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ background: '#1a1a1a', border: '1px solid #333', padding: '20px', borderRadius: '12px' }}>
            <h4 style={{ fontSize: '16px', fontWeight: 600, margin: '0 0 12px 0', color: '#f3f4f6' }}>Series / Modelos Disponibles</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              {selectedBrand.series.map((series) => (
                <Button
                  key={series}
                  variant={selectedSeries === series ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedSeries(series)}
                  style={{
                    background: selectedSeries === series ? '#0284c7' : '#262626',
                    color: '#fff',
                    border: '1px solid #404040',
                  }}
                >
                  {series}
                </Button>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
              <Button onClick={handleConnectMixer} style={{ background: '#0284c7', color: '#fff', fontWeight: 600 }}>
                <Sliders className="icon" /> Conectar con {selectedBrand.name} ({selectedSeries})
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
