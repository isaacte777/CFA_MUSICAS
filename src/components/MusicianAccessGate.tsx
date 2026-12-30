import { useEffect, useState, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { MusicianActivityTracker } from '@/lib/musician-activity';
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
  if (canEnter) return <>{auth.musicianStatus==='active' && <ActivityNotice key={auth.email} account={auth.email}/>}{children}</>;
  return <main className="cfa-main-login"><AdminDialog initialMode="musician" /></main>;
}

function ActivityNotice({account}:{account:string}) {
 const key='cfa-activity-notice-v1:'+account;
 const [informed,setInformed]=useState(()=>{try{return localStorage.getItem(key)==='yes'}catch{return false}});
 if(informed)return <MusicianActivityTracker/>;
 return <aside className="activity-first-use" aria-label="Información sobre actividad">
   <div><strong>Información de uso</strong><p>El Owner puede consultar tu tiempo activo, sesiones, secciones y canciones abiertas dentro de CFA. No registramos audio, pantalla ni otras aplicaciones.</p></div>
   <button type="button" onClick={()=>{try{localStorage.setItem(key,'yes')}catch{}setInformed(true)}}>Entendido</button>
 </aside>;
}
