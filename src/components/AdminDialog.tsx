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
  const [email, setEmail] = useState('admin@cfa-musicas.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const login = useServerFn(loginAdmin), logout = useServerFn(logoutAdmin);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true); setError('');
    try {
      const result = await login({ data: { email, password } });
      setPassword('');
      if (!result.ok) { setError('No se pudo iniciar sesión. Revisa tu correo y contraseña.'); return; }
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
      {(error || auth.error) && <p className="form-error" role="alert" style={{color: 'var(--danger)', fontSize: '13px', margin: '10px 0', fontWeight: 600}}>{error || auth.error}</p>}
      {auth.loading ? <p className="account-note">Verificando acceso…</p> : auth.isAdmin ? <>
        <Button variant="source" size="source" className="primary-btn wide" onClick={onClose}>Volver al calendario</Button>
        <Button variant="source" size="source" className="account-link" disabled={busy} onClick={() => void signOut()}><LogOut className="icon" />Cerrar sesión</Button>
      </> : <form className="auth-form" onSubmit={submit}>
        <label htmlFor="admin-email">Correo electrónico</label>
        <input id="admin-email" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        <label htmlFor="admin-password">Contraseña</label>
        <input id="admin-password" type="password" autoComplete="current-password" value={password} placeholder="CFA_ADMIN_PASSWORD" required onChange={e => setPassword(e.target.value)} />
        <Button variant="source" size="source" className="primary-btn wide" disabled={busy} style={{marginTop: '12px'}}>{busy ? 'Iniciando sesión…' : 'Iniciar sesión'}</Button>
      </form>}
    </div>
  </div>;
}
