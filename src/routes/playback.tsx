import { MusicianProfileLink } from '@/components/MusicianProfileLink';
import { useEffect } from 'react';
import { setActivitySection } from '@/lib/musician-activity';
import { createFileRoute, Link } from '@tanstack/react-router';
import { CalendarDays, Library, LockKeyhole, Music2, PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlaybackPanel } from '@/components/PlaybackPanel';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { cfaLogoUrl } from '@/lib/brand';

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
  useEffect(()=>setActivitySection('Playback'),[]);
  const auth = useAdminAuth();
  const allowed = auth.isAdmin && !auth.loading && !auth.error;
  return (
    <div className="pb-page">
      <header className="app-header pb-site-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-logo"><img src={cfaLogoUrl} alt="CFA Artes" className="logo-img" /></div>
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
          <div className="header-actions">{auth.musicianStatus==='active'?<MusicianProfileLink/>:<Button asChild variant="source" size="source" className={`admin-btn ${allowed ? 'is-admin' : ''}`}><a href={`${import.meta.env.BASE_URL}admin`}><LockKeyhole className="icon" /><span className="admin-label-full">{allowed ? 'Administradores' : 'Administrar'}</span><span className="admin-label-short">Admin</span></a></Button>}</div>
        </div>
      </header>

      <main className="pb-page-main">
        <PlaybackPanel />
        <div className="pb-page-foot">
          <Button variant="outline" size="sm" asChild>
            <Link to="/repertorio">Ver repertorio de canciones</Link>
          </Button>
        </div>
      </main>
      <footer className="app-footer"><div className="footer-mark"><Music2 className="icon" /></div><p>CFA ARTES · Ministerio de alabanza y adoración</p></footer>
    </div>
  );
}
