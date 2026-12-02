import { useState, type FormEvent, type ReactNode } from 'react';
import { KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

/** Admin controls require verified auth; musicians require a server-verified PIN. */
export function PlaybackAccess({ children, musicianChildren }: { children: ReactNode; musicianChildren?: ReactNode }) {
  const auth = useAdminAuth();
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [hasMusicianAccess, setHasMusicianAccess] = useState(false);

  if (auth.loading) return <div className="pb-access" role="status"><ShieldCheck className="pb-access-icon" /><h2>Verificando acceso…</h2></div>;
  if (auth.isAdmin && !auth.error) return children;
  if (hasMusicianAccess && musicianChildren) return musicianChildren;

  async function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPinError('');
    if (!/^\d{7}$/.test(pin)) {
      setPinError('Ingresa el código de 7 dígitos.');
      return;
    }

    setVerifyingPin(true);
    try {
      const { data, error } = await supabase.rpc('verify_playback_pin_public', { p_pin: pin });
      if (error) throw error;
      if (data !== true) {
        setPinError('Código incorrecto o acceso temporalmente bloqueado.');
        return;
      }
      setPin('');
      setHasMusicianAccess(true);
    } catch {
      setPinError('No se pudo validar el código. Intenta nuevamente.');
    } finally {
      setVerifyingPin(false);
    }
  }

  return (
    <section className="pb-access" aria-labelledby="playback-access-title">
      <LockKeyhole className="pb-access-icon" />
      <h2 id="playback-access-title">Acceso a Playback</h2>
      <p>{auth.error || (auth.email ? 'Tu cuenta no tiene permisos de administrador. También puedes ingresar como músico con un código.' : 'Inicia sesión como administrador o ingresa el código de músico.')}</p>
      {auth.error && <Button onClick={() => void auth.refresh()}>Volver a verificar administrador</Button>}
      {!auth.error && <Button asChild><a href={`${import.meta.env.BASE_URL}admin`}>Iniciar sesión como administrador</a></Button>}
      <form className="pb-access-form" onSubmit={submitPin}>
        <label htmlFor="playback-access-pin">Código de acceso para músicos</label>
        <div className="pb-access-pin-row">
          <input
            id="playback-access-pin"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{7}"
            maxLength={7}
            value={pin}
            onChange={event => setPin(event.target.value.replace(/\D/g, '').slice(0, 7))}
            aria-describedby={pinError ? 'playback-access-error' : undefined}
            required
          />
          <Button type="submit" disabled={verifyingPin || pin.length !== 7}>
            <KeyRound className="icon" />{verifyingPin ? 'Verificando…' : 'Ingresar código'}
          </Button>
        </div>
        {pinError && <p id="playback-access-error" className="pb-access-error" role="alert">{pinError}</p>}
      </form>
    </section>
  );
}