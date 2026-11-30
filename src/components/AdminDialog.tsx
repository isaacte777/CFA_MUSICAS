import { useState, type FormEvent } from 'react';
import { LockKeyhole, LogOut, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from './AdminAuthProvider';
import { useDialog } from '@/lib/use-dialog';

export function AdminDialog({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose), auth = useAdminAuth();
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      setPassword('');
      await auth.refresh();
      onClose();
    } catch {
      setError('No se pudo iniciar sesión. Revisa tu correo y contraseña.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    setBusy(false);
    if (error) {
      setError('No se pudo cerrar sesión. Intenta nuevamente.');
      return;
    }
    await auth.refresh();
    onClose();
  }

  return <div className="overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className="login-card admin-account" role="dialog" aria-modal="true" aria-labelledby="admin-title">
      <Button variant="source" size="source" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></Button>
      <div className="login-logo"><LockKeyhole className="icon" /></div>
      <h2 id="admin-title">{auth.email ? auth.isAdmin ? 'Administrador' : 'Mi cuenta' : 'Acceso de administrador'}</h2>
      {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
      {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.email ? <>
        <p className="account-email">{auth.email}</p>
        {!auth.isAdmin && <p className="account-note">Esta cuenta no tiene acceso administrativo.</p>}
        <Button variant="source" size="source" className="primary-btn wide" onClick={onClose}>Volver al calendario</Button>
        <Button variant="source" size="source" className="account-link" disabled={busy} onClick={() => void signOut()}><LogOut className="icon" />Cerrar sesión</Button>
      </> : <form className="auth-form" onSubmit={submit}>
        <label htmlFor="admin-email">Correo electrónico</label>
        <input id="admin-email" type="email" autoComplete="email" value={email} required onChange={e => setEmail(e.target.value)} />
        <label htmlFor="admin-password">Contraseña</label>
        <input id="admin-password" type="password" autoComplete="current-password" value={password} required onChange={e => setPassword(e.target.value)} />
        <Button variant="source" size="source" className="primary-btn wide" disabled={busy}>{busy ? 'Iniciando…' : 'Iniciar sesión'}</Button>
      </form>}
    </div>
  </div>;
}
