import { useId, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Eye, EyeOff, KeyRound, LogOut, Mail, X, Music2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useAdminAuth } from './AdminAuthProvider';
import { adminLoginSchema } from '@/lib/admin-login-validation';
import { musicianCredentials, musicianEmailSuffix } from '@/lib/musician-access';
import { AdminAccessBrand } from './AdminAccessBrand';
import './admin-access.css';

export function AdminDialog({ onClose, initialMode = 'admin', onVisit }: { onClose?: () => void; initialMode?: 'admin' | 'musician'; onVisit?: () => void } = {}) {
  const auth = useAdminAuth();
  const [mode, setMode] = useState(initialMode);
  const [code, setCode] = useState('');
  const [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [passwordShown, setPasswordShown] = useState(false);
  const fieldId = useId();
  const emailId = `${fieldId}-email`;
  const passwordId = `${fieldId}-password`;
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = adminLoginSchema.safeParse({ email, password });
    const credentials = mode === 'musician' ? musicianCredentials(code, password) : parsed.success ? parsed.data : null;
    if (!credentials) { setError(mode === 'musician' ? 'Ingresá tu código personal y contraseña.' : 'Ingresa un correo válido y tu contraseña.'); return; }
    setBusy(true); setError('');
    try {
      const { error } = await supabase.auth.signInWithPassword(credentials);
      if (error) { setError(mode === 'musician' ? 'No se pudo iniciar sesión. Revisá tus datos o consultá al Owner.' : 'No se pudo iniciar sesión. Revisa tu correo y contraseña.'); return; }
      setPassword('');
      setPasswordShown(false);
      await auth.refresh();
    } catch {
      setError('No se pudo completar el acceso. Intenta nuevamente.');
    } finally { setBusy(false); }
  }
  return <div className="login-card admin-account admin-double-panel">
    <div className="admin-access-grid">
      <AdminAccessBrand />
      <div className="admin-access-content">
        {onClose && <Button variant="source" size="source" type="button" className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" aria-hidden="true" /></Button>}
        <header className="admin-access-heading">
          <p className="admin-access-kicker">CFA MÚSICAS</p>
          <h1>Acceso a CFA Músicas</h1>
          {!auth.loading && !auth.email && <p className="admin-access-intro">{mode === 'musician' ? 'Ingresá con tu código personal y contraseña.' : 'Ingresá con la cuenta que usás en el ministerio.'}</p>}
        </header>
        {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
        {auth.loading ? <p className="account-note" role="status">Verificando acceso…</p> : auth.email ? <div className="admin-access-account">
          <p className="account-email">{auth.email.endsWith(musicianEmailSuffix) ? (auth.churches?.[0]?.displayName || auth.email.slice(0, -musicianEmailSuffix.length)) : auth.email}</p>
          {auth.musicianStatus === 'revoked' || auth.musicianStatus === 'suspended' ? <p className="account-note">Acceso no habilitado.</p> : auth.isSuperAdmin ? <p className="account-note">Owner del catálogo global.</p> : auth.isChurchAdmin ? <p className="account-note">Administrador de {auth.churches.find(church => church.id === auth.activeChurchId)?.name ?? 'tu iglesia'}.</p> : auth.churches.length ? <p className="account-note">Músico de {auth.churches.find(church => church.id === auth.activeChurchId)?.name ?? 'tu iglesia'}.</p> : <p className="account-note">Aún no perteneces a una iglesia.</p>}
          {!onClose && auth.multiTenantReady && auth.musicianStatus !== 'active' && <a className="account-link" href={`${import.meta.env.BASE_URL}iglesias`}>Administrar iglesias</a>}
          {!onClose && auth.musicianStatus !== 'suspended' && auth.musicianStatus !== 'revoked' && !auth.error && <Button variant="source" size="source" asChild className="primary-btn wide"><Link to="/">Volver al calendario</Link></Button>}
          <Button variant="source" size="source" className={`account-link admin-signout${onClose ? ' wide' : ''}`} onClick={async () => { await supabase.auth.signOut(); await auth.refresh(); }}><LogOut className="icon" />Cerrar sesión</Button>
        </div> : <form className="auth-form admin-access-form" onSubmit={submit} aria-busy={busy}>
          <div className="cfa-login-mode" role="group" aria-label="Tipo de acceso">
            <button type="button" aria-pressed={mode === 'musician'} onClick={() => { setMode('musician'); setError(''); setPassword(''); }}><Music2 size={16} /> Músico</button>
            <button type="button" aria-pressed={mode === 'admin'} onClick={() => { setMode('admin'); setError(''); setPassword(''); }}><ShieldCheck size={16} /> Administrador</button>
          </div>
          <div className="admin-access-field">
            <label htmlFor={emailId}>{mode === 'musician' ? 'Código personal' : 'Correo electrónico'}</label>
            <div className="admin-access-input">
              {mode === 'musician' ? <Music2 className="admin-field-icon" aria-hidden="true" /> : <Mail className="admin-field-icon" aria-hidden="true" />}
              {mode === 'musician' ? <input id={emailId} name="code" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
                maxLength={32} value={code} onChange={e => setCode(e.target.value)} required /> :
              <input id={emailId} name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
                maxLength={254} value={email} onChange={e => setEmail(e.target.value)} required />}
            </div>
          </div>
          <div className="admin-access-field">
            <label htmlFor={passwordId}>Contraseña</label>
            <div className="admin-access-input has-toggle">
              <KeyRound className="admin-field-icon" aria-hidden="true" />
              <input id={passwordId} name="password" type={passwordShown ? 'text' : 'password'} autoComplete="current-password"
                autoCapitalize="none" spellCheck={false} maxLength={1024} value={password} onChange={e => setPassword(e.target.value)} required />
              <button className="admin-password-toggle" type="button" aria-label={passwordShown ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={passwordShown} aria-controls={passwordId} onClick={() => setPasswordShown(shown => !shown)}>
                {passwordShown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </button>
            </div>
          </div>
          <Button variant="source" size="source" type="submit" className="primary-btn wide admin-access-submit" disabled={busy}>
            {busy ? 'Procesando…' : 'Iniciar sesión'}
          </Button>
          {onVisit && <button type="button" className="cfa-visit-button" onClick={onVisit}>Continuar como visitante · solo lectura</button>}
        </form>}
      </div>
    </div>
  </div>;
}
