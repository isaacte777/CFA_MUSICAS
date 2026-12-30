import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { MusicianActivityTracker, useActivityAcknowledgement } from '@/lib/musician-activity';
import { AdminDialog } from './AdminDialog';
import { useAdminAuth } from './AdminAuthProvider';
import { musicianDisplayName } from './MusicianProfileLink';
import { X } from 'lucide-react';
import './musician-profile.css';
export function MusicianAccessGate({ children }: {children:ReactNode}) {
  const auth = useAdminAuth();
  const signedOut=useRef(false);
  const [welcome,setWelcome]=useState('');
  useEffect(()=>{
    if(auth.loading)return;
    if(auth.musicianStatus!=='active'){
      signedOut.current=auth.musicianStatus==='signed_out'&&!auth.email;
      setWelcome('');return;
    }
    if(signedOut.current){
      signedOut.current=false;
      setWelcome(musicianDisplayName(auth).split(/\s+/)[0]);
    }
  },[auth.loading,auth.musicianStatus,auth.email]);
  useEffect(()=>{
    if(!welcome)return;
    const timer=window.setTimeout(()=>setWelcome(''),3000);
    return()=>window.clearTimeout(timer);
  },[welcome]);
  const location = useRouterState({ select: state => state.location.pathname });
  useEffect(() => {
    try { sessionStorage.removeItem('cfa-readonly-visitor'); } catch { /* storage disabled */ }
    // The previously public lists are no longer available offline.
    if ('caches' in window) void window.caches.delete('cfa-public-lists-v1').catch(()=>{});
  }, []);
  if (/\/reset-password\/?$/.test(location)) return <>{children}</>;
  const canEnter = !auth.loading && !auth.error && auth.email &&
    (auth.musicianStatus === 'active' || auth.musicianStatus === 'legacy');
  if (canEnter) return <>{auth.musicianStatus==='active' && <ActivityIfAcknowledged key={auth.email} account={auth.email}/>}{children}{auth.musicianStatus==='active'&&welcome&&<div className="musician-welcome-toast" role="status"><span>Bienvenido, {welcome}</span><button type="button" aria-label="Cerrar bienvenida" onClick={()=>setWelcome('')}><X size={16}/></button></div>}</>;
  return <main className="cfa-main-login"><AdminDialog initialMode="musician" /></main>;
}

function ActivityIfAcknowledged({account}:{account:string}) {
 const [informed]=useActivityAcknowledgement(account);
 return informed?<MusicianActivityTracker/>:null;
}
