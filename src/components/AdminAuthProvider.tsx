import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { adminStatus } from '@/lib/services.functions';

type AuthState = { email: string; isAdmin: boolean; loading: boolean; error: string; refresh: () => Promise<void> };
const AuthContext = createContext<AuthState>({ email: '', isAdmin: false, loading: true, error: '', refresh: async () => {} });
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ email: '', isAdmin: false, loading: true, error: '' });
  const status = useServerFn(adminStatus);
  const queryClient = useQueryClient();
  async function refresh() {
    try {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) { setState({ email: '', isAdmin: false, loading: false, error: '' }); return; }
      const result = await status();
      setState({ ...result, loading: false, error: '' });
    } catch { setState({ email: '', isAdmin: false, loading: false, error: 'No se pudo verificar tu acceso. Intenta nuevamente.' }); }
  }
  useEffect(() => {
    void refresh();
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) return;
      if (event === 'SIGNED_OUT') { setState({ email: '', isAdmin: false, loading: false, error: '' }); queryClient.removeQueries({ queryKey: ['admin-access'] }); }
      else { setTimeout(() => { void refresh(); }, 0); }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return <AuthContext.Provider value={{ ...state, refresh }}>{children}</AuthContext.Provider>;
}
export const useAdminAuth = () => useContext(AuthContext);