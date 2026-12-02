import type { ReactNode } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { Button } from '@/components/ui/button';

/** Only mounts the local MIDI connection after Cloud has verified the admin role. */
export function PlaybackAccess({ children }: { children: ReactNode }) {
  const auth = useAdminAuth();
  if (auth.loading) return <div className="pb-access" role="status"><ShieldCheck className="pb-access-icon" /><h2>Verificando acceso…</h2></div>;
  if (auth.isAdmin && !auth.error) return children;
  return (
    <section className="pb-access" aria-labelledby="playback-access-title">
      <LockKeyhole className="pb-access-icon" />
      <h2 id="playback-access-title">Acceso de administrador</h2>
      <p>{auth.error || (auth.email ? 'Tu cuenta no tiene permisos para acceder a Playback.' : 'Playback está disponible solo para administradores.')}</p>
      {auth.error ? <Button onClick={() => void auth.refresh()}>Volver a verificar</Button> : <Button asChild><a href={`${import.meta.env.BASE_URL}admin`}>Iniciar sesión como administrador</a></Button>}
    </section>
  );
}