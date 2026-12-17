import { createFileRoute, Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { AdminDialog } from '@/components/AdminDialog';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { acceptChurchInvitation } from '@/lib/tenant.functions';

export const Route = createFileRoute('/invitacion')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search['token'] === 'string' ? search['token'] : '',
  }),
  head: () => ({ meta: [
    { title: 'CFA Músicas · Invitación' },
    { name: 'description', content: 'Invitaciones para unirte al equipo de tu iglesia en CFA Músicas.' },
    { property: 'og:title', content: 'CFA Músicas · Invitación' },
    { property: 'og:description', content: 'Invitaciones para unirte al equipo de tu iglesia en CFA Músicas.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: InvitationPage,
});

function InvitationPage() {
  const { token } = Route.useSearch();
  const auth = useAdminAuth();
  const { email, multiTenantReady, refresh } = auth;
  const accept = useServerFn(acceptChurchInvitation);
  const attempted = useRef(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !email || !multiTenantReady || attempted.current) return;
    attempted.current = true;
    setError('');
    void accept({ data: { token } }).then(async ({ churchId }) => {
      window.localStorage.setItem('cfa-active-church', churchId);
      await refresh();
      setMessage('Invitación aceptada. Ya tienes acceso a la iglesia.');
      window.setTimeout(() => window.location.assign(`${import.meta.env.BASE_URL}iglesias`), 900);
    }).catch(cause => {
      setError(cause instanceof Error ? cause.message : 'No se pudo aceptar la invitación.');
      attempted.current = false;
    });
  }, [accept, email, multiTenantReady, refresh, token]);

  if (!token) return <main className="church-page"><section className="church-card"><h1>Enlace incompleto</h1><p>El enlace no incluye un código de invitación válido.</p><Link to="/" className="account-link">Volver al calendario</Link></section></main>;
  if (!email) return <main className="church-page">
    <section className="church-card invitation-intro"><Mail className="icon" /><h1>Invitación a una iglesia</h1><p>Inicia sesión o crea una cuenta con el mismo correo al que fue enviada la invitación.</p></section>
    <AdminDialog />
    <Link to="/" className="account-link">Volver al calendario</Link>
  </main>;

  return <main className="church-page invitation-state">
    {error ? <section className="church-card"><h1>No se pudo aceptar la invitación</h1><p className="church-feedback error" role="alert">{error}</p><p>Verifica que iniciaste sesión con el correo invitado y que el enlace no haya vencido.</p></section>
      : <section className="church-card"><CheckCircle2 className="icon" /><h1>{message || (multiTenantReady ? 'Aceptando invitación…' : 'Preparando el acceso…')}</h1><p>Cuenta: {email}</p></section>}
    <Link to="/" className="account-link">Volver al calendario</Link>
  </main>;
}
