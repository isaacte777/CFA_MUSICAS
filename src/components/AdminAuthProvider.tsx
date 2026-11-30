import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { adminStatus } from '@/lib/admin.functions';

type AuthState = { email: string; isAdmin: boolean; loading: boolean; error: string; refresh: () => Promise<void> };
const AuthContext = createContext<AuthState>({ email: '', isAdmin: false, loading: true, error: '', refresh: async () => {} });
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ email: '', isAdmin: false, loading: true, error: '' });
  const status = useServerFn(adminStatus);
  async function refresh() {
    try {
      const result = await status();
      setState({ ...result, email: '', loading: false, error: '' });
    } catch { setState({ email: '', isAdmin: false, loading: false, error: 'No se pudo verificar tu acceso. Intenta nuevamente.' }); }
  }
  useEffect(() => {
    void refresh();
  }, []);
  return <AuthContext.Provider value={{ ...state, refresh }}>{children}</AuthContext.Provider>;
}
export const useAdminAuth = () => useContext(AuthContext);