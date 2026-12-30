import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { tenantContext } from '@/lib/tenant.functions';
import { checkMusicianStatus, type MusicianStatus } from '@/lib/musician-access';
import { MUSICIAN_BACKGROUND_TIMEOUT, musicianSessionExpired, readSessionStamp, writeSessionStamp, sessionIdentity } from '@/lib/musician-session';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export type ChurchOption = {
  id: string;
  name: string;
  slug: string;
  role: 'church_admin' | 'musician';
  displayName: string;
  instrument: string;
  voice: string;
};

type AuthState = {
  email: string;
  musicianStatus: MusicianStatus;
  isAdmin: boolean;
  canEditCreativeLyrics: boolean;
  isChurchAdmin: boolean;
  isSuperAdmin: boolean;
  multiTenantReady: boolean;
  churches: ChurchOption[];
  activeChurchId: string | null;
  setActiveChurch: (id: string) => void;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
};

const emptyState = {
  email: '',
  musicianStatus: 'signed_out' as MusicianStatus,
  isAdmin: false,
  canEditCreativeLyrics: false,
  isChurchAdmin: false,
  isSuperAdmin: false,
  multiTenantReady: false,
  churches: [] as ChurchOption[],
  activeChurchId: null as string | null,
  loading: true,
  error: '',
};
const AuthContext = createContext<AuthState>({ ...emptyState, setActiveChurch: () => {}, refresh: async () => {} });

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(emptyState);
  const status = useServerFn(tenantContext);
  const queryClient = useQueryClient();
  const refreshVersion = useRef(0);
  const managedSession=useRef<string|null>(null);
  const hiddenSince=useRef<number|null>(null);
  const nativeActive=useRef(true);
  const timeoutRef=useRef<number|null>(null);
  function cancelBackgroundTimer() {
    if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);
    timeoutRef.current=null;
  }
  function expireMusicianSession(id:string) {
    writeSessionStamp(id,{lastActive:Date.now(),expired:true});
    managedSession.current=null;hiddenSince.current=null;cancelBackgroundTimer();
    refreshVersion.current++;
    queryClient.clear();
    setState({...emptyState,loading:false,error:'Tu sesión venció. Volvé a ingresar tu contraseña.'});
    void supabase.auth.signOut({scope:'local'}).catch(()=>{});
  }
  function isExpired(id:string) { return musicianSessionExpired(Date.now(),readSessionStamp(id)); }
  function foreground() {
    const id=managedSession.current;
    if(!id||document.visibilityState!=='visible'||!nativeActive.current)return;
    if(isExpired(id)){expireMusicianSession(id);return;}
    hiddenSince.current=null;cancelBackgroundTimer();writeSessionStamp(id,{lastActive:Date.now()});
  }
  function background() {
    const id=managedSession.current;
    if(!id || hiddenSince.current!==null)return;
    if(isExpired(id)){expireMusicianSession(id);return;}
    hiddenSince.current=Date.now();writeSessionStamp(id,{lastActive:Date.now()});
    cancelBackgroundTimer();
    timeoutRef.current=window.setTimeout(()=>{
      if(managedSession.current===id&&isExpired(id))expireMusicianSession(id);
    },MUSICIAN_BACKGROUND_TIMEOUT);
  }
  async function refresh() {
    const version = ++refreshVersion.current;
    let email = '';
    function apply(value: typeof emptyState) {
      if (version === refreshVersion.current) setState(value);
    }
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (version === refreshVersion.current) {queryClient.clear();managedSession.current=null;hiddenSince.current=null;cancelBackgroundTimer();}
        apply({ ...emptyState, loading: false });
        return;
      }
      email = user.email ?? '';
      const musicianStatus = await checkMusicianStatus();
      if (musicianStatus !== 'legacy' && musicianStatus !== 'active') {
        if (version === refreshVersion.current) {queryClient.clear();managedSession.current=null;hiddenSince.current=null;cancelBackgroundTimer();}
        apply({ ...emptyState, email, musicianStatus, loading: false,
          error: musicianStatus === 'suspended' ? 'Tu acceso está suspendido. Consultá al Owner.' : 'Tu acceso ya no está habilitado. Consultá al Owner.' });
        return;
      }
      if(musicianStatus==='active'){
        const {data:{session}}=await supabase.auth.getSession();
        if(!session){apply({...emptyState,loading:false});return;}
        const id=sessionIdentity(session.access_token,user.id);
        if(version!==refreshVersion.current)return;
        if(isExpired(id)){expireMusicianSession(id);return;}
        managedSession.current=id;
        // A newly established session gets a fresh stamp. No expired session
        // is allowed to mount the private site before the check above.
        if(!readSessionStamp(id))writeSessionStamp(id,{lastActive:Date.now()});
        if(document.visibilityState==='visible'&&nativeActive.current)foreground();
      } else { managedSession.current=null;hiddenSince.current=null;cancelBackgroundTimer(); }
      const result = await status();
      const savedId = window.localStorage.getItem('cfa-active-church');
      const activeChurch = result.churches.find(church => church.id === savedId) ?? result.churches[0] ?? null;
      if (version !== refreshVersion.current) return;
      if (activeChurch) window.localStorage.setItem('cfa-active-church', activeChurch.id);
      apply({
        ...result,
        email,
        musicianStatus,
        isChurchAdmin: activeChurch?.role === 'church_admin',
        activeChurchId: activeChurch?.id ?? null,
        loading: false,
        error: '',
      });
    } catch {
      if (version === refreshVersion.current) queryClient.clear();
      apply({ ...emptyState, email, loading: false, error: 'No se pudo verificar tu acceso. Intenta nuevamente.' });
    }
  }
  function setActiveChurch(id: string) {
    const membership = state.churches.find(church => church.id === id);
    if (!membership) throw new Error('No tienes acceso a esa iglesia.');
    window.localStorage.setItem('cfa-active-church', id);
    setState(current => ({
      ...current,
      activeChurchId: id,
      isChurchAdmin: membership.role === 'church_admin',
      isAdmin: membership.role === 'church_admin' || current.isSuperAdmin,
    }));
    void queryClient.invalidateQueries();
  }
  useEffect(() => {
    void refresh();
    function reconnect() { foreground();void refresh(); }
    function visibility(){if(document.visibilityState==='hidden')background();else foreground();}
    function receiveStamp(event:StorageEvent){const id=managedSession.current;if(id&&event.key==='cfa-musician-session-v1:'+id&&readSessionStamp(id)?.expired)expireMusicianSession(id);}
    window.addEventListener('pagehide',background);
    window.addEventListener('pageshow',foreground);
    window.addEventListener('storage',receiveStamp);
    document.addEventListener('visibilitychange',visibility);
    const heartbeat=window.setInterval(foreground,15_000);
    let nativeListener: {remove:()=>Promise<void>}|null=null;
    let stopped=false;
    if(Capacitor.isNativePlatform())void App.addListener('appStateChange',({isActive})=>{
      nativeActive.current=isActive;
      if(isActive){foreground();void refresh();}else background();
    }).then(listener=>{if(stopped)void listener.remove();else nativeListener=listener;});
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    // Revocation must also be reflected while the app is already open.
    const refreshTimer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) return;
      if (event === 'SIGNED_OUT') {
        queryClient.clear();
        managedSession.current=null;hiddenSince.current=null;cancelBackgroundTimer();
        setState({ ...emptyState, loading: false });
        if ('caches' in window) void window.caches.delete('cfa-public-lists-v1').catch(()=>{});
      }
      else void queryClient.invalidateQueries();
      setTimeout(() => void refresh(), 0);
    });
    return () => {
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', reconnect);
      window.clearInterval(refreshTimer);window.clearInterval(heartbeat);cancelBackgroundTimer();
      window.removeEventListener('pagehide',background);window.removeEventListener('pageshow',foreground);
      window.removeEventListener('storage',receiveStamp);document.removeEventListener('visibilitychange',visibility);
      stopped=true;if(nativeListener)void nativeListener.remove();
      refreshVersion.current++;
      subscription.unsubscribe();
    };
  }, []);
  return <AuthContext.Provider value={{ ...state, setActiveChurch, refresh }}>{children}</AuthContext.Provider>;
}
export const useAdminAuth = () => useContext(AuthContext);
