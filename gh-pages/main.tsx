import { StrictMode, Suspense, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminAuthProvider } from '@/components/AdminAuthProvider';
import { Route as IndexRoute } from '@/routes/index';
import { Route as ResetRoute } from '@/routes/reset-password';
import '@/styles.css';

const pickPage = (route: unknown) => (route as { options: { component: ComponentType } }).options.component;
const isReset = window.location.pathname.replace(/\/$/, '').endsWith('/reset-password');
const Page = pickPage(isReset ? ResetRoute : IndexRoute);
const queryClient = new QueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AdminAuthProvider>
        <Suspense fallback={<p className="hint" style={{ padding: '2rem', textAlign: 'center' }}>Cargando calendario…</p>}><Page /></Suspense>
      </AdminAuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
