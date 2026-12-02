import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, Download, PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlaybackControl } from '@/components/PlaybackControl';
import '@/components/playback-control.css';
import bridgePackage from '@/assets/cfa-playback-bridge.zip.asset.json';

/**
 * Página del apartado de Control de Playback.
 * Permite al equipo de alabanza enviar comandos de transporte y secciones
 * a la app Playback (Secuencias.com / MultiTracks) en el iPhone/iPad, a
 * través del puente local que traduce eventos a mensajes MIDI.
 */
export const Route = createFileRoute('/playback')({
  head: () => ({
    meta: [
      { title: 'CFA Músicas · Control de Playback' },
      {
        name: 'description',
        content:
          'Panel web para controlar la app Playback (Secuencias.com) por MIDI en red local desde el equipo de alabanza.',
      },
      { property: 'og:title', content: 'CFA Músicas · Control de Playback' },
      { property: 'og:type', content: 'website' },
      { property: 'og:description', content: 'Control de transporte y secciones de Playback por MIDI para CFA Artes Caacupé.' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: PlaybackPage,
});

function PlaybackPage() {
  return (
    <div className="pb-page">
      <header className="pb-page-header">
        <div className="pb-page-inner">
          <Link to="/" className="ghost-btn" aria-label="Volver al calendario">
            <ArrowLeft className="icon" />Calendario
          </Link>
          <div className="brand">
            <div className="brand-text">
              <h1>CFA ARTES</h1>
              <p>Control de Playback · MIDI en red</p>
            </div>
          </div>
        </div>
      </header>

      <main className="pb-page-main">
        <div className="pb-page-intro">
          <PlugZap className="pb-page-intro-icon" />
          <div>
            <h2>Control de Playback</h2>
            <p>
              Envío de comandos de transporte y disparadores de sección a la app
              <strong> Playback</strong> (Secuencias.com / MultiTracks) en el iPhone o iPad, mediante un
              puente local que traduce los eventos a mensajes MIDI por Network MIDI / RTP-MIDI.
            </p>
            <p className="pb-page-warn">
              El puente local debe estar levantado en una PC o Mac de la misma red Wi-Fi, y el iPhone/iPad
              enlazado por Network MIDI. Si el indicador muestra <strong>Desconectado</strong>, revisa el
              puente y la conexión de red.
            </p>
          </div>
        </div>

        <PlaybackControl />

        <section className="pb-guide" aria-labelledby="playback-guide-title">
          <h2 id="playback-guide-title">Conectar con Playback</h2>
          <div className="pb-guide-actions"><Button asChild variant="outline"><a href={bridgePackage.url} download><Download className="icon" />Descargar puente Node.js</a></Button></div>
          <ol>
            <li><strong>PC/Mac + iPhone/iPad en la misma red.</strong> Descomprime el puente, instala Node.js 20 o superior y ejecuta <code>npm install</code> y <code>npm start</code> dentro de la carpeta. Lee el código local de <code>pairing.txt</code>; no lo compartas.</li>
            <li><strong>Network MIDI / rtpMIDI.</strong> En Mac: Configuración de Audio MIDI → Estudio MIDI → Red, activa una sesión y conecta el iPhone/iPad. En Windows: crea la sesión en rtpMIDI. En <code>config.json</code>, usa <code>virtualPort: false</code> y el nombre exacto de esa sesión como salida. Reinicia el puente. Un puerto virtual requiere una ruta MIDI adicional hacia la sesión.</li>
            <li><strong>Conecta el sitio al puente.</strong> Añade el origen exacto del sitio a <code>allowedOrigins</code>. Desde este sitio HTTPS necesitas <code>wss://nombre-o-IP:8787</code> y un certificado confiable; el README incluye los pasos. Ingresa la dirección y el código de emparejamiento, y pulsa Conectar. Autoriza el acceso a la red local si el navegador lo solicita.</li>
            <li><strong>MIDI Learn en Playback.</strong> Activa MIDI In y MIDI Learn si tu versión/plan lo permite. Selecciona la acción, ajusta canal (1–16), nota/CC y velocidad/valor en Mapeo MIDI, y pulsa su botón. Repite para transporte y secciones. Los valores editados se envían en cada comando; no tienes que copiarlos al puente.</li>
            <li><strong>Comprueba la llegada.</strong> Usa Modo prueba y un monitor MIDI. “MIDI enviado” confirma la salida del ordenador, no la recepción por el iPhone/iPad. Si la red se corta, reconecta sin repetir comandos anteriores.</li>
          </ol>
          <p className="pb-hint">El puente controla Playback; no reproduce canciones ni controla los faders de la consola de mezclas.</p>
        </section>
        <div className="pb-page-foot">
          <Button variant="outline" size="sm" asChild>
            <Link to="/repertorio">Ver repertorio de canciones</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
