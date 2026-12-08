import { useState } from 'react';
import { Sliders, Palette, FileText, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

const CONSOLE_MODELS = [
  { id: '0', name: 'Consola Principal (Modelo 0)' },
  { id: '1', name: 'Consola Auxiliar / Monitores (Modelo 1)' },
  { id: '2', name: 'Stagebox Remoto (Modelo 2)' },
  { id: '3', name: 'Mezcla de Transmisión / Streaming (Modelo 3)' },
  { id: '4', name: 'Rack de Efectos DSP (Modelo 4)' },
];

const THEMES = [
  { id: 'default', name: 'Predeterminado (CFA)' },
  { id: 'avantis', name: 'Avantis (Console Style)' },
  { id: 'bubble', name: 'Bubble UI' },
  { id: 'solarized-dark', name: 'Solarized Dark' },
  { id: 'high-contrast', name: 'Alto Contraste' },
];

const PRESETS = [
  { category: 'dLive', name: 'Voces Principal (adt_2trk_vox)', path: 'presets/dlive/adt_2trk_vox.bin' },
  { category: 'dLive', name: 'Coros / Choral Delay (adt_choral_dly)', path: 'presets/dlive/adt_choral_dly.bin' },
  { category: 'dLive', name: 'Arena Reverb 1 (arena_1)', path: 'presets/dlive/arena_1.bin' },
  { category: 'dLive', name: 'Arena Reverb 2 (arena_2)', path: 'presets/dlive/arena_2.bin' },
  { category: 'dLive', name: 'Corrección de Bajo (bass_fix)', path: 'presets/dlive/bass_fix.bin' },
];

export function MixinConsolePanel() {
  const [selectedModel, setSelectedModel] = useState('0');
  const [selectedTheme, setSelectedTheme] = useState('default');
  const [activePreset, setActivePreset] = useState<string | null>(null);
  const [appliedMessage, setAppliedMessage] = useState('');

  function applyModel(modelId: string, modelName: string) {
    setSelectedModel(modelId);
    setAppliedMessage(`Modelo seleccionado: ${modelName}. Configuración cargada en el puente MIDI.`);
  }

  function applyTheme(themeId: string, themeName: string) {
    setSelectedTheme(themeId);
    setAppliedMessage(`Tema visual aplicado: ${themeName}.`);
  }

  function loadPreset(presetName: string) {
    setActivePreset(presetName);
    setAppliedMessage(`Preset de consola cargado: ${presetName}. Listo para sincronizar.`);
  }

  return (
    <section className="pb-group" aria-labelledby="mixin-console-title">
      <div className="pb-head-title" style={{ marginBottom: '16px' }}>
        <Sliders className="pb-head-icon" />
        <div>
          <h3 id="mixin-console-title" className="pb-group-title" style={{ fontSize: '18px', margin: 0 }}>
            Control de Consola y Presets (Mixin / Mixing Station)
          </h3>
          <p className="pb-head-sub">Funciones avanzadas de mezcla y perfiles integradas para administradores y músicos.</p>
        </div>
      </div>

      {appliedMessage && (
        <div className="pb-hint" style={{ background: 'rgba(14, 165, 233, 0.1)', border: '1px solid #0ea5e9', padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 className="icon" style={{ color: '#0ea5e9' }} />
          <span>{appliedMessage}</span>
        </div>
      )}

      {/* Modelos de Consola */}
      <div style={{ marginBottom: '20px' }}>
        <h4 className="pb-group-title" style={{ fontSize: '14px', marginBottom: '8px' }}>Modelos de Consola Disponibles</h4>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '10px' }}>
          {CONSOLE_MODELS.map((m) => (
            <Button
              key={m.id}
              variant={selectedModel === m.id ? 'default' : 'outline'}
              size="sm"
              onClick={() => applyModel(m.id, m.name)}
              style={{ justifyContent: 'flex-start', textAlign: 'left', height: 'auto', padding: '10px' }}
            >
              <Sliders className="icon" style={{ marginRight: '8px', flexShrink: 0 }} />
              <span style={{ whiteSpace: 'normal' }}>{m.name}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Temas Visuales */}
      <div style={{ marginBottom: '20px' }}>
        <h4 className="pb-group-title" style={{ fontSize: '14px', marginBottom: '8px' }}>Temas de Interfaz (Mixin UI)</h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {THEMES.map((t) => (
            <Button
              key={t.id}
              variant={selectedTheme === t.id ? 'default' : 'outline'}
              size="sm"
              onClick={() => applyTheme(t.id, t.name)}
            >
              <Palette className="icon" />
              {t.name}
            </Button>
          ))}
        </div>
      </div>

      {/* Presets de Procesamiento */}
      <div>
        <h4 className="pb-group-title" style={{ fontSize: '14px', marginBottom: '8px' }}>Presets de DSP y Canales</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {PRESETS.map((p) => (
            <div key={p.path} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', padding: '10px 14px', borderRadius: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText className="icon" style={{ opacity: 0.7 }} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '14px' }}>{p.name}</div>
                  <div style={{ fontSize: '12px', opacity: 0.6 }}>Categoría: {p.category} · {p.path}</div>
                </div>
              </div>
              <Button
                variant={activePreset === p.name ? 'default' : 'outline'}
                size="sm"
                onClick={() => loadPreset(p.name)}
              >
                {activePreset === p.name ? 'Cargado' : 'Cargar Preset'}
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
