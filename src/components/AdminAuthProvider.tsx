import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { tenantContext } from '@/lib/tenant.functions';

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
  async function refresh() {
    let email = '';
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setState({ ...emptyState, loading: false });
        return;
      }
      email = user.email ?? '';
      const result = await status();
      const savedId = window.localStorage.getItem('cfa-active-church');
      const activeChurch = result.churches.find(church => church.id === savedId) ?? result.churches[0] ?? null;
      if (activeChurch) window.localStorage.setItem('cfa-active-church', activeChurch.id);
      setState({
        ...result,
        email,
        isChurchAdmin: activeChurch?.role === 'church_admin',
        activeChurchId: activeChurch?.id ?? null,
        loading: false,
        error: '',
      });
    } catch {
      setState({ ...emptyState, email, loading: false, error: 'No se pudo verificar tu acceso. Intenta nuevamente.' });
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
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) return;
      if (event !== 'SIGNED_OUT') void queryClient.invalidateQueries();
      setTimeout(() => void refresh(), 0);
    });
    return () => {
      window.removeEventListener('online', reconnect);
      subscription.unsubscribe();
    };
  }, []);
  return <AuthContext.Provider value={{ ...state, setActiveChurch, refresh }}>{children}</AuthContext.Provider>;
}
export const useAdminAuth = () => useContext(AuthContext);
