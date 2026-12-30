import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { routeTree } from '@/routeTree.gen';
import { AdminAuthProvider } from '@/components/AdminAuthProvider';
import { AdminDialog } from '@/components/AdminDialog';
import { NativeBackButtonHandler } from '@/components/NativeBackButtonHandler';
import '@/styles.css';
import '@/responsive.css';

// The static document already owns html/head/body; keep the SSR shell out of this React root.
routeTree.options.shellComponent = ({ children }: { children: ReactNode }) => children;
const queryClient = new QueryClient();
const router = createRouter({
  routeTree,
  context: { queryClient },
  basepath: import.meta.env.BASE_URL.replace(/\/$/, ''),
  scrollRestoration: true,
  defaultPreloadStaleTime: 0,
});
const root = document.getElementById('root');
if (root) {
  if (window.location.pathname.replace(/\/$/, '').endsWith('/admin')) {
    createRoot(root).render(<QueryClientProvider client={queryClient}><AdminAuthProvider><NativeBackButtonHandler /><main className="cfa-main-login"><AdminDialog onClose={() => {
        const home = import.meta.env.BASE_URL;
        const referrer = document.referrer ? new URL(document.referrer) : null;
        if (referrer?.origin === window.location.origin && referrer.pathname.startsWith(home) && window.history.length > 1) window.history.back();
        else window.location.replace(home);
      }} /></main></AdminAuthProvider></QueryClientProvider>);
  } else {
    createRoot(root).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
  }
}
