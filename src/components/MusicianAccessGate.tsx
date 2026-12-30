import { useEffect, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { MusicianActivityTracker, useActivityAcknowledgement } from '@/lib/musician-activity';
import { AdminDialog } from './AdminDialog';
import { useAdminAuth } from './AdminAuthProvider';
export function MusicianAccessGate({ children }: {children:ReactNode}) {
  const auth = useAdminAuth();
  const location = useRouterState({ select: state => state.location.pathname });
  useEffect(() => {
    try { sessionStorage.removeItem('cfa-readonly-visitor'); } catch { /* storage disabled */ }
    // The previously public lists are no longer available offline.
    if ('caches' in window) void window.caches.delete('cfa-public-lists-v1').catch(()=>{});
  }, []);
  if (/\/reset-password\/?$/.test(location)) return <>{children}</>;
  const canEnter = !auth.loading && !auth.error && auth.email &&
    (auth.musicianStatus === 'active' || auth.musicianStatus === 'legacy');
  if (canEnter) return <>{auth.musicianStatus==='active' && <ActivityIfAcknowledged key={auth.email} account={auth.email}/>}{children}</>;
  return <main className="cfa-main-login"><AdminDialog initialMode="musician" /></main>;
}

function ActivityIfAcknowledged({account}:{account:string}) {
 const [informed]=useActivityAcknowledgement(account);
 return informed?<MusicianActivityTracker/>:null;
}
