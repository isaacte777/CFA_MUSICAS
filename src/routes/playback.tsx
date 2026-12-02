import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlaybackControl } from '@/components/PlaybackControl';
import '@/components/playback-control.css';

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

        <div className="pb-page-foot">
          <Button variant="outline" size="sm" asChild>
            <Link to="/repertorio">Ver repertorio de canciones</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
