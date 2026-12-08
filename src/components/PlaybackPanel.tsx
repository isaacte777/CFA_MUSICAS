import { Download, ShieldCheck } from 'lucide-react';
import { PlaybackAccess } from '@/components/PlaybackAccess';
import { PlaybackControl } from '@/components/PlaybackControl';
import { MixinConsolePanel } from '@/components/MixinConsolePanel';
import { Button } from '@/components/ui/button';
import bridgePackage from '@/assets/cfa-playback-bridge.zip.asset.json';
import '@/components/playback-control.css';

export function PlaybackPanel({ inline = false }: { inline?: boolean }) {
  return (
    <PlaybackAccess
      musicianChildren={
        <>
          {!inline && (
            <div className="pb-page-intro">
              <div>
                <p className="pb-eyebrow">CFA ARTES · SECUENCIAS</p>
                <h2>Control de Playback</h2>
              </div>
            </div>
          )}
          <PlaybackControl mode="musician" />
          <MixinConsolePanel />
        </>
      }
    >
      <>
        {!inline && (
          <div className="pb-page-intro">
            <div>
              <p className="pb-eyebrow">CFA ARTES · SECUENCIAS</p>
              <h2>Playback</h2>
              <p>Secuencias.com / MultiTracks · Network MIDI</p>
            </div>
            <span className="pb-admin-badge"><ShieldCheck className="icon" />Administrador</span>
          </div>
        )}

        <PlaybackControl mode="admin" />
        <MixinConsolePanel />

        {!inline && (
          <details className="pb-guide">
            <summary>Conectar con Playback</summary>
            <div className="pb-guide-actions">
              <Button asChild variant="outline">
                <a href={bridgePackage.url} download><Download className="icon" />Descargar puente Node.js</a>
              </Button>
            </div>
            <ol>
              <li><strong>PC/Mac + iPhone/iPad en la misma red.</strong> Descomprime el puente, instala Node.js 20 o superior y ejecuta <code>npm install</code> y <code>npm start</code> dentro de la carpeta. Lee el código local de <code>pairing.txt</code>; no lo compartas.</li>
              <li><strong>Network MIDI / rtpMIDI.</strong> En Mac: Configuración de Audio MIDI → Estudio MIDI → Red, activa una sesión y conecta el iPhone/iPad. En Windows: crea la sesión en rtpMIDI. En <code>config.json</code>, usa <code>virtualPort: false</code> y el nombre exacto de esa sesión como salida. Reinicia el puente. Un puerto virtual requiere una ruta MIDI adicional hacia la sesión.</li>
              <li><strong>Conecta el sitio al puente.</strong> Añade el origen exacto del sitio a <code>allowedOrigins</code>. Desde este sitio HTTPS necesitas <code>wss://nombre-o-IP:8787</code> y un certificado confiable; el README incluye los pasos. Ingresa la dirección y el código de emparejamiento, y pulsa Conectar. Autoriza el acceso a la red local si el navegador lo solicita.</li>
              <li><strong>MIDI Learn en Playback.</strong> Activa MIDI In y MIDI Learn si tu versión/plan lo permite. Selecciona la acción, ajusta canal (1–16), nota/CC y velocidad/valor en Mapeo MIDI, y pulsa su botón. Repite para transporte y secciones. Los valores editados se envían en cada comando; no tienes que copiarlos al puente.</li>
              <li><strong>Comprueba la llegada.</strong> Usa Modo prueba y un monitor MIDI. “MIDI enviado” confirma la salida del ordenador, no la recepción por el iPhone/iPad. Si la red se corta, reconecta sin repetir comandos anteriores.</li>
            </ol>
            <p className="pb-hint">El puente controla Playback; no reproduce canciones ni controla los faders de la consola de mezclas.</p>
          </details>
        )}
      </>
    </PlaybackAccess>
  );
}
