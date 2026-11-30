import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { adminStatus } from '@/lib/admin.functions';

type AuthState = { email: string; isAdmin: boolean; loading: boolean; error: string; refresh: () => Promise<void> };
const AuthContext = createContext<AuthState>({ email: '', isAdmin: false, loading: true, error: '', refresh: async () => {} });

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ email: '', isAdmin: false, loading: true, error: '' });
  const status = useServerFn(adminStatus);

  async function refresh() {
    const isLocalUnlocked = typeof window !== 'undefined' && localStorage.getItem('cfa_admin_unlocked') === 'true';
    if (isLocalUnlocked) {
      setState({ email: 'admin@cfa-musicas.local', isAdmin: true, loading: false, error: '' });
      return;
    }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setState({ email: '', isAdmin: false, loading: false, error: '' });
      return;
    }
    try {
      const result = await status();
      setState({ ...result, email: user.email ?? '', loading: false, error: '' });
    } catch {
      setState({ email: user.email ?? '', isAdmin: false, loading: false, error: 'No se pudo verificar tu acceso. Intenta nuevamente.' });
    }
  }

  useEffect(() => {
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) setTimeout(() => void refresh(), 0);
    });
    return () => subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={{ ...state, refresh }}>{children}</AuthContext.Provider>;
}

export const useAdminAuth = () => useContext(AuthContext);
