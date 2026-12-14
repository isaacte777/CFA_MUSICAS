import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, KeyRound, LogOut, Mail, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from './AdminAuthProvider';
import { adminLoginSchema } from '@/lib/admin-login-validation';
import { cfaLogoUrl } from '@/lib/brand';

function AccountBrand() {
  const wave = (
    <svg className="account-wave" viewBox="0 0 70 38" fill="none" aria-hidden="true">
      <path d="M2 18v2m6-5v8m6-6v4m6-10v16m6-13v10m6-18v26m6-14v2m6-9v16m6-25v34m6-22v10m6-15v20m6-12v4"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
  return <div className="account-brand">
    {wave}
    <img src={cfaLogoUrl} alt="CFA Artes" width={104} height={104} />
    {wave}
  </div>;
}

export function AdminDialog({ onClose }: { onClose?: () => void } = {}) {
  const auth = useAdminAuth();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = adminLoginSchema.safeParse({ email, password });
    if (!parsed.success) { setError('Ingresa un correo válido y tu contraseña.'); return; }
    setBusy(true); setError('');
    try {
      const { error } = await supabase.auth.signInWithPassword(parsed.data);
      if (error) { setError('No se pudo iniciar sesión. Revisa tu correo y contraseña.'); return; }
      setPassword('');
      await auth.refresh();
    } catch {
      setError('No se pudo completar el acceso. Intenta nuevamente.');
    } finally { setBusy(false); }
  }
  return <div className="login-card admin-account">
    {onClose && <Button variant="source" size="source" type="button" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></Button>}
    <AccountBrand />
    <h1>Acceso a CFA Músicas</h1>
    {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
    {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.email ? <>
      <p className="account-email">{auth.email}</p>
      {auth.isSuperAdmin ? <p className="account-note">Super Admin del catálogo global.</p> : auth.isChurchAdmin ? <p className="account-note">Administrador de {auth.churches.find(church => church.id === auth.activeChurchId)?.name ?? 'tu iglesia'}.</p> : auth.churches.length ? <p className="account-note">Músico de {auth.churches.find(church => church.id === auth.activeChurchId)?.name ?? 'tu iglesia'}.</p> : <p className="account-note">Aún no perteneces a una iglesia.</p>}
      {!onClose && auth.multiTenantReady && <a className="account-link" href={`${import.meta.env.BASE_URL}iglesias`}>Administrar iglesias</a>}
      {!onClose && <Button variant="source" size="source" asChild className="primary-btn wide"><Link to="/">Volver al calendario</Link></Button>}
      <Button variant="source" size="source" className={`account-link admin-signout${onClose ? ' wide' : ''}`} onClick={async () => { await supabase.auth.signOut(); await auth.refresh(); }}><LogOut className="icon" />Cerrar sesión</Button>
    </> : <form className="auth-form" onSubmit={submit}>
      <label htmlFor="admin-email">
        Correo electrónico
        <span className="input-with-icon">
          <Mail className="icon" aria-hidden="true" />
          <input id="admin-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} required />
        </span>
      </label>
      <label htmlFor="admin-password">
        Contraseña
        <span className="input-with-icon">
          <KeyRound className="icon" aria-hidden="true" />
          <input id="admin-password" type="password" autoComplete="current-password" maxLength={1024} value={password} onChange={e => setPassword(e.target.value)} required />
        </span>
      </label>
      <Button variant="source" size="source" type="submit" className="primary-btn wide" disabled={busy}>
        {busy ? 'Procesando…' : 'Iniciar sesión'}
        {!busy && <ArrowRight className="icon" aria-hidden="true" />}
      </Button>
    </form>}
  </div>;
}
