import { useState, type ReactNode } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { AdminDialog } from './AdminDialog';
import { useAdminAuth } from './AdminAuthProvider';
const visitKey = 'cfa-readonly-visitor';
export function MusicianAccessGate({ children }: {children:ReactNode}) {
  const auth = useAdminAuth();
  const location = useRouterState({ select: state => state.location.pathname });
  const [visitor, setVisitor] = useState(() => {
    try { return sessionStorage.getItem(visitKey) === 'true'; } catch { return false; }
  });
  // Existing email invitation/password recovery routes must stay reachable.
  if (/\/(invitacion|reset-password)\/?$/.test(location)) return <>{children}</>;
  const canEnter = !auth.loading && !auth.error && auth.email &&
    (auth.musicianStatus === 'active' || auth.musicianStatus === 'legacy');
  if (canEnter || (!auth.loading && !auth.email && !auth.error && visitor)) return <>{children}</>;
  return <main className="cfa-main-login"><AdminDialog initialMode="musician" onVisit={() => {
    try { sessionStorage.setItem(visitKey,'true'); } catch { /* session only */ }
    setVisitor(true);
  }} /></main>;
}
