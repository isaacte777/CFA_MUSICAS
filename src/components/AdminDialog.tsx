import { useEffect, useState, type FormEvent } from 'react';
import { LockKeyhole, LogOut, Plus, Trash2, X } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from './AdminAuthProvider';
import { useDialog } from '@/lib/use-dialog';
import { supabase } from '@/integrations/supabase/client';
import { listAdminAccess, changeAdminAccess } from '@/lib/services.functions';

export function AdminDialog({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose);
  const auth = useAdminAuth();
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [admins, setAdmins] = useState<{ email: string }[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const getAccess = useServerFn(listAdminAccess), changeAccess = useServerFn(changeAdminAccess);
  async function loadAdmins() {
    try { setAdmins(await getAccess()); } catch { setError('No se pudieron cargar los administradores.'); }
  }
  useEffect(() => { if (auth.isAdmin) void loadAdmins(); }, [auth.isAdmin]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: new URL("reset-password", window.location.origin + import.meta.env.BASE_URL).href });
        if (error) throw error;
        setMessage('Si existe una cuenta con ese correo, recibirás un enlace para cambiar tu contraseña.');
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL } });
        if (error) throw error;
        setMessage('Revisa tu correo para confirmar tu cuenta. Solo los correos autorizados tendrán acceso de administrador.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        await auth.refresh();
      }
    } catch { setError(mode === 'login' ? 'No pudimos iniciar sesión. Revisa tu correo, contraseña y confirmación de cuenta.' : 'No se pudo completar la solicitud. Intenta nuevamente.'); }
    finally { setBusy(false); }
  }
  async function access(email: string, remove: boolean) {
    if (remove && !window.confirm(`¿Quitar el acceso de administrador a ${email}?`)) return;
    setBusy(true); setError(''); setMessage('');
    try { await changeAccess({ data: { email, remove } }); setNewEmail(''); await loadAdmins(); setMessage(remove ? 'Acceso eliminado.' : 'Correo autorizado. Puede crear su cuenta, verificar su correo y entrar con su contraseña.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cambiar el acceso.'); }
    finally { setBusy(false); }
  }
  return <div className="overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><div ref={ref} className="login-card admin-account" role="dialog" aria-modal="true" aria-labelledby="admin-title">
    <Button variant="source" size="source" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></Button>
    <div className="login-logo"><LockKeyhole className="icon" /></div>
    <h2 id="admin-title">{auth.isAdmin ? 'Administradores' : auth.email ? 'Tu cuenta' : mode === 'signup' ? 'Crear cuenta' : mode === 'reset' ? 'Recuperar contraseña' : 'Acceso de administrador'}</h2>
    {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
    {message && <p className="form-success" role="status">{message}</p>}
    {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.email ? <>
      <p className="account-email">{auth.email}</p>
      {auth.isAdmin ? <>
        <div className="admin-access-list">{admins.map(admin => <div className="admin-access-row" key={admin.email}><span>{admin.email}</span><Button variant="source" size="source" className="ed-icon danger" aria-label={`Quitar acceso a ${admin.email}`} title="Quitar acceso" disabled={busy || admin.email === auth.email.toLowerCase()} onClick={() => void access(admin.email, true)}><Trash2 /></Button></div>)}</div>
        <form className="admin-add-form" onSubmit={e => { e.preventDefault(); void access(newEmail.trim(), false); }}><label htmlFor="new-admin-email">Autorizar administrador</label><div className="admin-add-row"><input id="new-admin-email" type="email" required value={newEmail} placeholder="Correo electrónico" onChange={e => setNewEmail(e.target.value)} /><Button variant="source" size="source" className="primary-btn" aria-label="Autorizar correo" title="Autorizar correo" disabled={busy}><Plus /></Button></div></form>
        <Button variant="source" size="source" className="primary-btn wide" onClick={onClose}>Volver al calendario</Button>
      </> : <p className="account-note">Esta cuenta no tiene permiso de administrador. Solicita acceso al responsable del calendario.</p>}
      <Button variant="source" size="source" className="account-link" onClick={async () => { await supabase.auth.signOut(); setMessage(''); }}><LogOut className="icon" />Cerrar sesión</Button>
    </> : <>
      <form className="auth-form" onSubmit={submit}>
        <label htmlFor="admin-email">Correo electrónico</label><input id="admin-email" type="email" autoComplete="email" value={email} required onChange={e => setEmail(e.target.value)} />
        {mode !== 'reset' && <><label htmlFor="admin-password">Contraseña</label><input id="admin-password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 8 : undefined} value={password} required onChange={e => setPassword(e.target.value)} /></>}
        <Button variant="source" size="source" className="primary-btn wide" disabled={busy}>{busy ? 'Procesando…' : mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviar enlace'}</Button>
      </form>
      <div className="auth-links"><Button variant="source" size="source" className="account-link" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setMessage(''); setError(''); }}>{mode === 'login' ? 'Crear cuenta' : 'Volver al acceso'}</Button>{mode === 'login' && <Button variant="source" size="source" className="account-link" onClick={() => setMode('reset')}>Olvidé mi contraseña</Button>}</div>
    </>}
  </div></div>;
}