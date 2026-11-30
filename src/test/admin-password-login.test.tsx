import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn().mockResolvedValue({ error: null }),
  refresh: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signInWithPassword: mocks.signInWithPassword } },
}));
vi.mock('@/components/AdminAuthProvider', () => ({
  useAdminAuth: () => ({ email: '', isAdmin: false, loading: false, error: '', refresh: mocks.refresh }),
}));
vi.mock('@/lib/services.functions', () => ({ listAdminAccess: vi.fn(), changeAdminAccess: vi.fn() }));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));

import { AdminDialog } from '@/components/AdminDialog';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Password-only administrator access', () => {
  it('authenticates with the entered email and password', async () => {
    render(<AdminDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@example.com' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'test-password-only' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: 'admin@example.com', password: 'test-password-only',
    }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
  });

  it('does not attempt sign-in without a password', () => {
    render(<AdminDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });
});