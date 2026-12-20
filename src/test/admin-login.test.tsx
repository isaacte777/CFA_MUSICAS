import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';
import { AdminDialog } from '@/components/AdminDialog';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

vi.mock('@/components/AdminAuthProvider', () => ({
  useAdminAuth: () => ({ email: '', isAdmin: false, loading: false, error: '', refresh: vi.fn() }),
}));

describe('Administrator sign-in', () => {
  beforeEach(() => vi.clearAllMocks());

  it('offers only sign-in: no account creation, first visit or password recovery', () => {
    const { container } = render(<AdminDialog onClose={vi.fn()} />);
    expect(screen.getByRole('img', { name: 'CFA Artes' })).toHaveAttribute('src', `${import.meta.env.BASE_URL}cfa-logo.png`);
    expect(container.querySelectorAll('input')).toHaveLength(2);
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('autocomplete', 'email');
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.queryByRole('button', { name: /crear cuenta/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Primera visita' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /olvidé mi contraseña/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Volver al calendario' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled();
  });

  it('leaves just one brand image and the decorative staff in the left panel', () => {
    const { container } = render(<AdminDialog onClose={vi.fn()} />);
    const brand = container.querySelector('.admin-access-brand');
    expect(brand?.querySelectorAll('img')).toHaveLength(1);
    expect(brand?.textContent?.trim()).toBe('');
    expect(brand?.querySelector('.admin-brand-staff')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('heading', { name: 'Acceso a CFA Músicas' })).toBeInTheDocument();
  });

  it('shows the password only on request and keeps the same value when hiding it again', () => {
    render(<AdminDialog onClose={vi.fn()} />);
    const field = screen.getByLabelText('Contraseña');
    expect(field).toHaveAttribute('type', 'password');
    fireEvent.change(field, { target: { value: 'test-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(field).toHaveAttribute('type', 'text');
    expect(field).toHaveValue('test-password');
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(field).toHaveAttribute('type', 'password');
    expect(field).toHaveValue('test-password');
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('signs in with the supplied email and password', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: { id: 'admin-user' } as User, session: { access_token: 'test-token' } as Session },
      error: null,
    });
    render(<AdminDialog onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Correo electrónico'), { target: { value: 'admin@cfa-musicas.local' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'test-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    await waitFor(() => expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'admin@cfa-musicas.local', password: 'test-password' }));
  });
});
