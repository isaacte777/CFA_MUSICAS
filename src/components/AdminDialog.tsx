import { useEffect, useState, type FormEvent } from 'react';
import { LockKeyhole, LogOut, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from './AdminAuthProvider';

export function AdminDialog({ onClose }: { onClose: () => void }) {
  const auth = useAdminAuth();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get('email') ?? '');
    const password = String(values.get('password') ?? '');
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      form.reset();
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
    <div className="login-card admin-account" role="dialog" aria-modal="true" aria-labelledby="admin-title">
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
        <input id="admin-email" name="email" type="email" autoComplete="email" required />
        <label htmlFor="admin-password">Contraseña</label>
        <input id="admin-password" name="password" type="password" autoComplete="current-password" required />
        <Button variant="source" size="source" className="primary-btn wide" disabled={busy}>{busy ? 'Iniciando…' : 'Iniciar sesión'}</Button>
      </form>}
    </div>
  </div>;
}
