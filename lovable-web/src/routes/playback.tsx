import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { CalendarDays, Download, Library, LockKeyhole, Music2, PlugZap, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlaybackControl } from '@/components/PlaybackControl';
import { DigitalConsole } from '@/components/DigitalConsole';
import { PlaybackAccess } from '@/components/PlaybackAccess';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import logo from '@/assets/cfa-logo.png.asset.json';
import '@/components/playback-control.css';
import bridgePackage from '@/assets/cfa-dm3-playback-bridge.zip.asset.json';

/**
 * Página del apartado de Control de Playback.
 * Permite al equipo de alabanza enviar comandos de transporte y secciones
 * a la app Playback (Secuencias.com / MultiTracks) en el iPhone/iPad, a
 * través del puente local que traduce eventos a mensajes MIDI.
 */
export const Route = createFileRoute('/playback')({
  head: () => ({
    meta: [
      { title: 'CFA Músicas · Consola y Playback' },
      {
        name: 'description',
        content:
          'Consola de mezcla y control de Playback para el ministerio CFA Artes Caacupé.',
      },
      { property: 'og:title', content: 'CFA Músicas · Consola y Playback' },
      { property: 'og:type', content: 'website' },
      { property: 'og:description', content: 'Consola de mezcla y control de secuencias para CFA Artes Caacupé.' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: PlaybackPage,
});

function PlaybackPage() {
  const [view, setView] = useState<'console' | 'playback'>('console');
  const auth = useAdminAuth();
  const allowed = auth.isAdmin && !auth.loading && !auth.error;
  return (
    <div className="pb-page">
      <header className="app-header pb-site-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-logo"><img src={logo.url} alt="CFA Artes" className="logo-img" /></div>
            <div className="brand-text">
              <h1>CFA ARTES</h1>
              <p>Calendario de Ministerio · Artes Caacupé</p>
            </div>
          </div>
          <nav className="main-nav" aria-label="Secciones">
            <Button asChild variant="source" size="source" className="nav-btn"><Link to="/"><CalendarDays className="icon" />Calendario</Link></Button>
            {allowed && <>
              <Button asChild variant="source" size="source" className="nav-btn"><Link to="/repertorio"><Library className="icon" />Repertorio</Link></Button>
              <Button asChild variant="source" size="source" className="nav-btn active"><Link to="/playback" aria-current="page"><PlugZap className="icon" />Playback</Link></Button>
            </>}
          </nav>
          <div className="header-actions"><Button asChild variant="source" size="source" className={`admin-btn ${allowed ? 'is-admin' : ''}`}><a href={`${import.meta.env.BASE_URL}admin`}><LockKeyhole className="icon" /><span className="admin-label-full">{allowed ? 'Administradores' : 'Administrar'}</span><span className="admin-label-short">Admin</span></a></Button></div>
        </div>
      </header>

      <main className="pb-page-main">
        <PlaybackAccess>
        <div className="pb-page-intro">
          <div>
            <p className="pb-eyebrow">CFA ARTES · SECUENCIAS</p>
            <h2>Playback</h2>
            <p>Yamaha DM3 · Secuencias · Control en vivo</p>
          </div>
          <span className="pb-admin-badge"><ShieldCheck className="icon" />Administrador</span>
        </div>

        <div className="pb-view-tabs" aria-label="Panel de audio">
          <Button variant={view === 'console' ? 'default' : 'outline'} aria-pressed={view === 'console'} onClick={() => setView('console')}>Consola digital</Button>
          <Button variant={view === 'playback' ? 'default' : 'outline'} aria-pressed={view === 'playback'} onClick={() => setView('playback')}>Playback MIDI</Button>
        </div>
        {view === 'console' ? <DigitalConsole /> : <PlaybackControl />}

        <div className="pb-guide-actions"><Button asChild variant="outline"><a href={bridgePackage.url} download><Download className="icon" />Descargar puente DM3 + Playback</a></Button></div>
        <details className="pb-guide">
          <summary>Conectar con Playback</summary>
          <div className="pb-guide-actions"><Button asChild variant="outline"><a href={bridgePackage.url} download><Download className="icon" />Descargar puente Node.js</a></Button></div>
          <ol>
            <li><strong>PC/Mac + iPhone/iPad en la misma red.</strong> Descomprime el puente, instala Node.js 20 o superior y ejecuta <code>npm install</code> y <code>npm start</code> dentro de la carpeta. Lee el código local de <code>pairing.txt</code>; no lo compartas.</li>
            <li><strong>Network MIDI / rtpMIDI.</strong> En Mac: Configuración de Audio MIDI → Estudio MIDI → Red, activa una sesión y conecta el iPhone/iPad. En Windows: crea la sesión en rtpMIDI. En <code>config.json</code>, usa <code>virtualPort: false</code> y el nombre exacto de esa sesión como salida. Reinicia el puente. Un puerto virtual requiere una ruta MIDI adicional hacia la sesión.</li>
            <li><strong>Conecta el sitio al puente.</strong> Añade el origen exacto del sitio a <code>allowedOrigins</code>. Desde este sitio HTTPS necesitas <code>wss://nombre-o-IP:8787</code> y un certificado confiable; el README incluye los pasos. Ingresa la dirección y el código de emparejamiento, y pulsa Conectar. Autoriza el acceso a la red local si el navegador lo solicita.</li>
            <li><strong>MIDI Learn en Playback.</strong> Activa MIDI In y MIDI Learn si tu versión/plan lo permite. Selecciona la acción, ajusta canal (1–16), nota/CC y velocidad/valor en Mapeo MIDI, y pulsa su botón. Repite para transporte y secciones. Los valores editados se envían en cada comando; no tienes que copiarlos al puente.</li>
            <li><strong>Comprueba la llegada.</strong> Usa Modo prueba y un monitor MIDI. “MIDI enviado” confirma la salida del ordenador, no la recepción por el iPhone/iPad. Si la red se corta, reconecta sin repetir comandos anteriores.</li>
          </ol>
          <p className="pb-hint">Playback usa MIDI. La Yamaha DM3 usa el adaptador OSC del mismo puente, con configuración independiente.</p>
        </details>
        <div className="pb-page-foot">
          <Button variant="outline" size="sm" asChild>
            <Link to="/repertorio">Ver repertorio de canciones</Link>
          </Button>
        </div>
        </PlaybackAccess>
      </main>
      <footer className="app-footer"><div className="footer-mark"><Music2 className="icon" /></div><p>CFA ARTES · Ministerio de alabanza y adoración</p></footer>
    </div>
  );
}
