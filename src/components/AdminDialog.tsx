import { useState, type FormEvent } from 'react';
import { LockKeyhole, LogOut, X } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from './AdminAuthProvider';
import { useDialog } from '@/lib/use-dialog';
import { loginAdmin, logoutAdmin } from '@/lib/admin.functions';

export function AdminDialog({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose);
  const auth = useAdminAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = useServerFn(loginAdmin), logout = useServerFn(logoutAdmin);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true); setError('');
    try {
      const result = await login({ data: { password } });
      setPassword('');
      if (!result.ok) { setError('Contraseña incorrecta.'); return; }
      await auth.refresh();
      onClose();
    } catch { setError('No se pudo iniciar sesión. Intenta nuevamente.'); }
    finally { setBusy(false); }
  }
  async function signOut() {
    setBusy(true); setError('');
    try { await logout(); await auth.refresh(); onClose(); }
    catch { setError('No se pudo cerrar sesión. Intenta nuevamente.'); }
    finally { setBusy(false); }
  }
  return <div className="overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} className="login-card admin-account" role="dialog" aria-modal="true" aria-labelledby="admin-title">
      <Button variant="source" size="source" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></Button>
      <div className="login-logo"><LockKeyhole className="icon" /></div>
      <h2 id="admin-title">{auth.isAdmin ? 'Administrador' : 'Acceso de administrador'}</h2>
      {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
      {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.isAdmin ? <>
        <Button variant="source" size="source" className="primary-btn wide" onClick={onClose}>Volver al calendario</Button>
        <Button variant="source" size="source" className="account-link" disabled={busy} onClick={() => void signOut()}><LogOut className="icon" />Cerrar sesión</Button>
      </> : <form className="auth-form" onSubmit={submit}>
        <label htmlFor="admin-password">Contraseña</label>
        <input id="admin-password" type="password" autoComplete="current-password" value={password} required onChange={e => setPassword(e.target.value)} />
        <Button variant="source" size="source" className="primary-btn wide" disabled={busy}>{busy ? 'Procesando…' : 'Entrar'}</Button>
      </form>}
    </div>
  </div>;
}
