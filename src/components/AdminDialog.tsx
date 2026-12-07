import { useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { LockKeyhole, LogOut, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from './AdminAuthProvider';
import { AnnouncementManager } from './AnnouncementManager';
import { adminLoginSchema } from '@/lib/admin-login-validation';

export function AdminDialog({ onClose }: { onClose?: () => void } = {}) {
  const auth = useAdminAuth();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [registering, setRegistering] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = adminLoginSchema.safeParse({ email, password });
    if (!parsed.success) { setError('Ingresa un correo válido y tu contraseña.'); return; }
    if (registering && parsed.data.password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return; }
    setBusy(true); setError('');
    setNotice('');
    try {
      if (registering) {
        const { data, error } = await supabase.auth.signUp({
          ...parsed.data,
          options: { emailRedirectTo: window.location.href },
        });
        if (error) { setError('No se pudo crear la cuenta. Revisa el correo e intenta nuevamente.'); return; }
        if (!data.session) {
          setNotice('Cuenta creada. Confirma tu correo desde el enlace enviado para continuar.');
          setPassword('');
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword(parsed.data);
        if (error) { setError('No se pudo iniciar sesión. Revisa tu correo y contraseña.'); return; }
      }
      setPassword('');
      await auth.refresh();
    } catch {
      setError('No se pudo completar el acceso. Intenta nuevamente.');
    } finally { setBusy(false); }
  }
  return <div className="login-card admin-account">
    {onClose && <Button variant="source" size="source" type="button" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></Button>}
    <div className="login-logo"><LockKeyhole className="icon" /></div>
    <h1>Acceso a CFA Músicas</h1>
    {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
    {notice && <p className="account-note" role="status">{notice}</p>}
    {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.email ? <>
      <p className="account-email">{auth.email}</p>
      {auth.isSuperAdmin ? <p className="account-note">Super Admin del catálogo global.</p> : auth.isChurchAdmin ? <p className="account-note">Administrador de {auth.churches.find(church => church.id === auth.activeChurchId)?.name ?? 'tu iglesia'}.</p> : auth.churches.length ? <p className="account-note">Músico de {auth.churches.find(church => church.id === auth.activeChurchId)?.name ?? 'tu iglesia'}.</p> : <p className="account-note">Aún no perteneces a una iglesia.</p>}
      {auth.isSuperAdmin && <AnnouncementManager />}
      {auth.multiTenantReady && <a className="account-link" href={`${import.meta.env.BASE_URL}iglesias`}>Administrar iglesias</a>}
      {onClose ? <Button variant="source" size="source" className="primary-btn wide" onClick={onClose}>Volver al calendario</Button> : <Button variant="source" size="source" asChild className="primary-btn wide"><Link to="/">Volver al calendario</Link></Button>}
      <Button variant="source" size="source" className="account-link" onClick={async () => { await supabase.auth.signOut(); await auth.refresh(); }}><LogOut className="icon" />Cerrar sesión</Button>
    </> : <form className="auth-form" onSubmit={submit}>
      <label htmlFor="admin-email">Correo electrónico</label>
      <input id="admin-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={e => setEmail(e.target.value)} required />
      <label htmlFor="admin-password">Contraseña</label>
      <input id="admin-password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} maxLength={1024} value={password} onChange={e => setPassword(e.target.value)} required />
      <Button variant="source" size="source" className="primary-btn wide" disabled={busy}>{busy ? 'Procesando…' : registering ? 'Crear cuenta' : 'Iniciar sesión'}</Button>
      <Button variant="source" size="source" type="button" className="account-link" onClick={() => { setRegistering(value => !value); setError(''); setNotice(''); }}>
        {registering ? 'Ya tengo una cuenta' : 'Crear una cuenta'}
      </Button>
    </form>}
  </div>;
}