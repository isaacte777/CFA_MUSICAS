import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminModalHost } from '@/components/AdminModalHost';
import { APP_BACK_EVENT } from '@/lib/app-back-navigation';

const mocks = vi.hoisted(() => ({
  auth: {
    email: '',
    isAdmin: false,
    isChurchAdmin: false,
    isSuperAdmin: false,
    multiTenantReady: false,
    churches: [] as { id: string; name: string }[],
    activeChurchId: null as string | null,
    loading: false,
    error: '',
    refresh: vi.fn(),
    setActiveChurch: vi.fn(),
  },
}));

vi.mock('@/components/AdminAuthProvider', () => ({ useAdminAuth: () => mocks.auth }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { signOut: vi.fn() } } }));
vi.mock('@/components/AnnouncementManager', () => ({
  AnnouncementManager: () => <h2 id="announcement-manager-title">Centro de avisos</h2>,
}));

function renderHost() {
  return render(
    <AdminModalHost>
      <a className="admin-btn" href="/admin">Administrar</a>
      <a className="admin-btn message-btn" href="/admin">Dejar mensaje</a>
    </AdminModalHost>,
  );
}

describe('Admin modal host', () => {
  beforeEach(() => {
    Object.assign(mocks.auth, {
      email: '',
      isAdmin: false,
      isChurchAdmin: false,
      isSuperAdmin: false,
      multiTenantReady: false,
      churches: [],
      activeChurchId: null,
      loading: false,
      error: '',
    });
  });

  afterEach(cleanup);

  it('opens the announcements panel separately for a Super Admin', () => {
    mocks.auth.isSuperAdmin = true;
    renderHost();

    fireEvent.click(screen.getByRole('link', { name: 'Dejar mensaje' }));

    expect(screen.getByRole('dialog', { name: 'Centro de avisos' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Acceso de administrador' })).not.toBeInTheDocument();
  });

  it('keeps the announcements editor out of the admin dialog and leaves sign-out there', () => {
    Object.assign(mocks.auth, { email: 'admin@example.test', isAdmin: true, isSuperAdmin: true });
    renderHost();

    fireEvent.click(screen.getByRole('link', { name: 'Administrar' }));

    expect(screen.getByRole('dialog', { name: 'Acceso de administrador' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    expect(screen.queryByText('Centro de avisos')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Administrar iglesias' })).not.toBeInTheDocument();
  });

  it('does not open the announcements panel for non-Super Admins', () => {
    renderHost();

    fireEvent.click(screen.getByRole('link', { name: 'Dejar mensaje' }));

    expect(screen.queryByRole('dialog', { name: 'Centro de avisos' })).not.toBeInTheDocument();
  });

  it('closes the active dialog before navigating back', () => {
    renderHost();
    fireEvent.click(screen.getByRole('link', { name: 'Administrar' }));

    const backEvent = new Event(APP_BACK_EVENT, { cancelable: true });
    act(() => window.dispatchEvent(backEvent));

    expect(backEvent.defaultPrevented).toBe(true);
    expect(screen.queryByRole('dialog', { name: 'Acceso de administrador' })).not.toBeInTheDocument();
  });
});
