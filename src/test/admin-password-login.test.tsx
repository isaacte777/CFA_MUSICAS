import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loginAdmin: vi.fn().mockResolvedValue({ ok: true }),
  refresh: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/admin.functions', () => ({ loginAdmin: mocks.loginAdmin, logoutAdmin: vi.fn() }));
vi.mock('@/components/AdminAuthProvider', () => ({
  useAdminAuth: () => ({ email: '', isAdmin: false, loading: false, error: '', refresh: mocks.refresh }),
}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));

import { AdminDialog } from '@/components/AdminDialog';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Password-only administrator access', () => {
  it('authenticates using only the entered password', async () => {
    render(<AdminDialog onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'test-password-only' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(mocks.loginAdmin).toHaveBeenCalledWith({
      data: { password: 'test-password-only' },
    }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
  });

  it('does not attempt sign-in without a password', () => {
    render(<AdminDialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(mocks.loginAdmin).not.toHaveBeenCalled();
  });
});