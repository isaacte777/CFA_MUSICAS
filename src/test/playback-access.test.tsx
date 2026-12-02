import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { PlaybackAccess } from '@/components/PlaybackAccess';
import { AdminModalHost } from '@/components/AdminModalHost';

const mocks = vi.hoisted(() => ({ auth: { email: '', isAdmin: false, loading: false, error: '', refresh: vi.fn() }, mount: vi.fn(), disconnect: vi.fn(), verifyPin: vi.fn() }));
vi.mock('@/components/AdminAuthProvider', () => ({ useAdminAuth: () => mocks.auth }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.verifyPin } }));
function LocalConnection() {
  useEffect(() => { mocks.mount(); return mocks.disconnect; }, []);
  return null;
}
describe('Playback access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    sessionStorage.clear();
    Object.assign(mocks.auth, { email: '', isAdmin: false, loading: false, error: '' });
    mocks.verifyPin.mockResolvedValue({ data: false, error: null });
  });
  afterEach(() => {
    cleanup();
    sessionStorage.clear();
    vi.useRealTimers();
  });
  it('does not start Playback for a signed-out visitor', () => {
    render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).not.toHaveBeenCalled();
  });
  it('opens administrator sign-in in a modal from Playback access', () => {
    render(
      <AdminModalHost>
        <PlaybackAccess><LocalConnection /></PlaybackAccess>
      </AdminModalHost>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Iniciar sesión como administrador' }));
    expect(screen.getByRole('dialog', { name: 'Acceso de administrador' })).toBeInTheDocument();
  });
  it('does not start Playback for a signed-in non-administrator', () => {
    mocks.auth.email = 'member@example.test';
    render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).not.toHaveBeenCalled();
  });
  it('mounts only the musician panel after server verification accepts the PIN', async () => {
    mocks.verifyPin.mockResolvedValue({ data: true, error: null });
    render(
      <PlaybackAccess musicianChildren={<LocalConnection />}>
        <p>Configuración de administrador</p>
      </PlaybackAccess>,
    );
    fireEvent.change(screen.getByLabelText('Código de acceso para músicos'), { target: { value: '1234567' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar código' }));
    await waitFor(() => expect(mocks.mount).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Configuración de administrador')).not.toBeInTheDocument();
    expect(mocks.verifyPin).toHaveBeenCalledWith('verify_playback_pin_public', { p_pin: '1234567' });
    expect(Number(sessionStorage.getItem('cfa-playback-musician-session-v1'))).toBeGreaterThan(0);
  });
  it('restores an unexpired musician session from this tab', () => {
    sessionStorage.setItem('cfa-playback-musician-session-v1', String(Date.now()));
    render(
      <PlaybackAccess musicianChildren={<p>Controles de músico</p>}>
        <p>Configuración de administrador</p>
      </PlaybackAccess>,
    );
    expect(screen.getByText('Controles de músico')).toBeInTheDocument();
    expect(mocks.verifyPin).not.toHaveBeenCalled();
  });
  it('closes the musician session after 15 minutes without activity', () => {
    vi.useFakeTimers();
    sessionStorage.setItem('cfa-playback-musician-session-v1', String(Date.now()));
    render(
      <PlaybackAccess musicianChildren={<p>Controles de músico</p>}>
        <p>Configuración de administrador</p>
      </PlaybackAccess>,
    );
    expect(screen.getByText('Controles de músico')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(15 * 60 * 1000));

    expect(screen.queryByText('Controles de músico')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('15 minutos de inactividad');
    expect(sessionStorage.getItem('cfa-playback-musician-session-v1')).toBeNull();
  });
  it('renews the inactivity timeout when the musician interacts', () => {
    vi.useFakeTimers();
    sessionStorage.setItem('cfa-playback-musician-session-v1', String(Date.now()));
    render(
      <PlaybackAccess musicianChildren={<p>Controles de músico</p>}>
        <p>Configuración de administrador</p>
      </PlaybackAccess>,
    );

    act(() => vi.advanceTimersByTime(10 * 60 * 1000));
    fireEvent.keyDown(window, { key: 'a' });
    act(() => vi.advanceTimersByTime(10 * 60 * 1000));
    expect(screen.getByText('Controles de músico')).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(5 * 60 * 1000));
    expect(screen.queryByText('Controles de músico')).not.toBeInTheDocument();
  });
  it('keeps the musician panel closed when the PIN is rejected', async () => {
    render(
      <PlaybackAccess musicianChildren={<LocalConnection />}>
        <p>Configuración de administrador</p>
      </PlaybackAccess>,
    );
    fireEvent.change(screen.getByLabelText('Código de acceso para músicos'), { target: { value: '1111111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar código' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto');
    expect(mocks.mount).not.toHaveBeenCalled();
  });
  it('does not call the verifier for an invalid PIN shape', async () => {
    render(<PlaybackAccess musicianChildren={<LocalConnection />}><div>Admin</div></PlaybackAccess>);
    fireEvent.change(screen.getByLabelText('Código de acceso para músicos'), { target: { value: '123' } });
    expect(screen.getByRole('button', { name: 'Ingresar código' })).toBeDisabled();
    expect(mocks.verifyPin).not.toHaveBeenCalled();
  });
  it('waits for administrator verification before starting the connection', () => {
    Object.assign(mocks.auth, { isAdmin: true, loading: true });
    const view = render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).not.toHaveBeenCalled();
    mocks.auth.loading = false;
    view.rerender(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).toHaveBeenCalledTimes(1);
  });
  it('disconnects Playback when administrator access is lost', () => {
    mocks.auth.isAdmin = true;
    const view = render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).toHaveBeenCalledTimes(1);
    mocks.auth.isAdmin = false;
    view.rerender(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.disconnect).toHaveBeenCalledTimes(1);
  });
  it('fails closed when role verification reports an error', () => {
    Object.assign(mocks.auth, { isAdmin: true, error: 'Verification unavailable' });
    render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).not.toHaveBeenCalled();
  });
});