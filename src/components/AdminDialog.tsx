import { useEffect, useState, type FormEvent } from 'react';
import { LockKeyhole, LogOut, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from './AdminAuthProvider';

/** Local static access password: always works, even offline / without Supabase. */
const LOCAL_ADMIN_PASSWORDS = new Set(['cfa2026', 'CFA_ADMIN_PASSWORD']);
const DEFAULT_ADMIN_EMAIL = 'admin@cfa-musicas.local';

export function AdminDialog({ onClose }: { onClose: () => void }) {
  const auth = useAdminAuth();
  const [email, setEmail] = useState(DEFAULT_ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
    setBusy(true);
    setError('');
    // Local static password first: guaranteed to work even if Supabase is unreachable.
    if (LOCAL_ADMIN_PASSWORDS.has(password)) {
      localStorage.setItem('cfa_admin_unlocked', 'true');
      await auth.refresh();
      onClose();
      setBusy(false);
      return;
    }
    try {
      const { error: sbError } = await supabase.auth.signInWithPassword({ email, password });
      if (sbError) throw sbError;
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
    await supabase.auth.signOut();
    localStorage.removeItem('cfa_admin_unlocked');
    setBusy(false);
    await auth.refresh();
    onClose();
  }

  const isUnlockedLocal = typeof window !== 'undefined' && localStorage.getItem('cfa_admin_unlocked') === 'true';

  return <div className="overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="login-card admin-account" role="dialog" aria-modal="true" aria-labelledby="admin-title">
      <Button variant="source" size="source" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></Button>
      <div className="login-logo"><LockKeyhole className="icon" /></div>
      <h2 id="admin-title">{auth.email || isUnlockedLocal ? 'Administrador' : 'Acceso de administrador'}</h2>
      {(error || auth.error) && <p className="form-error" role="alert" style={{color: 'var(--danger)', fontSize: '13px', margin: '10px 0', fontWeight: 600}}>{error || auth.error}</p>}
      {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.email || isUnlockedLocal ? <>
        <p className="account-email">{auth.email || 'admin@cfa-musicas.local'}</p>
        <Button variant="source" size="source" className="primary-btn wide" onClick={onClose}>Volver al calendario</Button>
        <Button variant="source" size="source" className="account-link" disabled={busy} onClick={() => void signOut()}><LogOut className="icon" /></Button>
      </> : <form className="auth-form" onSubmit={submit}>
        <label htmlFor="admin-email">Correo electrónico</label>
        <input id="admin-email" name="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
        <label htmlFor="admin-password">Contraseña</label>
        <input id="admin-password" name="password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required />
        <Button variant="source" size="source" className="primary-btn wide" disabled={busy} style={{marginTop: '12px'}}>{busy ? 'Iniciando sesión…' : 'Iniciar sesión'}</Button>
      </form>}
    </div>
  </div>;
}
