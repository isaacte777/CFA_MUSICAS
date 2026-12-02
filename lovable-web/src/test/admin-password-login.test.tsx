import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  refresh: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signInWithPassword: mocks.signInWithPassword, signOut: vi.fn() } },
}));
vi.mock('@/components/AdminAuthProvider', () => ({
  useAdminAuth: () => ({ email: '', isAdmin: false, loading: false, error: '', refresh: mocks.refresh }),
}));

import { AdminDialog } from '@/components/AdminDialog';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Administrator authentication boundary', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.refresh.mockResolvedValue(undefined);
  });

  it('stays locked when the authentication service is unreachable', async () => {
    mocks.signInWithPassword.mockRejectedValue(new Error('network down'));
    const onClose = vi.fn();
    render(<AdminDialog onClose={onClose} />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@example.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'test-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await waitFor(() => expect(mocks.signInWithPassword).toHaveBeenCalledTimes(1));
    expect(onClose).not.toHaveBeenCalled();
    expect(localStorage.getItem('cfa_admin_unlocked')).toBeNull();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it('shows an error for a wrong password and stays signed out', async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: {}, error: new Error('invalid') });
    render(<AdminDialog onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@example.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo iniciar sesión'));
    expect(localStorage.getItem('cfa_admin_unlocked')).toBeNull();
  });

  it('never reveals the password value in the field', () => {
    render(<AdminDialog onClose={vi.fn()} />);
    const field = screen.getByLabelText('Contraseña') as HTMLInputElement;
    expect(field.type).toBe('password');
    expect(field.placeholder).not.toMatch(/CFA_ADMIN_PASSWORD|cfa2026/i);
  });
});
