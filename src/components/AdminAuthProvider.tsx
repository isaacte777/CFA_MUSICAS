import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { tenantContext } from '@/lib/tenant.functions';
import { checkMusicianStatus, type MusicianStatus } from '@/lib/musician-access';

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
  async function refresh() {
    const version = ++refreshVersion.current;
    let email = '';
    function apply(value: typeof emptyState) {
      if (version === refreshVersion.current) setState(value);
    }
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        apply({ ...emptyState, loading: false });
        return;
      }
      email = user.email ?? '';
      const musicianStatus = await checkMusicianStatus();
      if (musicianStatus !== 'legacy' && musicianStatus !== 'active') {
        if (version === refreshVersion.current) queryClient.clear();
        apply({ ...emptyState, email, musicianStatus, loading: false,
          error: musicianStatus === 'suspended' ? 'Tu acceso está suspendido. Consultá al Owner.' : 'Tu acceso ya no está habilitado. Consultá al Owner.' });
        return;
      }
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
    function reconnect() { void refresh(); }
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    // Revocation must also be reflected while the app is already open.
    const refreshTimer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) return;
      if (event === 'SIGNED_OUT') queryClient.clear();
      else void queryClient.invalidateQueries();
      setTimeout(() => void refresh(), 0);
    });
    return () => {
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', reconnect);
      window.clearInterval(refreshTimer);
      refreshVersion.current++;
      subscription.unsubscribe();
    };
  }, []);
  return <AuthContext.Provider value={{ ...state, setActiveChurch, refresh }}>{children}</AuthContext.Provider>;
}
export const useAdminAuth = () => useContext(AuthContext);
