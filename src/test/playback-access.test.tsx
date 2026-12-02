import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { PlaybackAccess } from '@/components/PlaybackAccess';

const mocks = vi.hoisted(() => ({ auth: { email: '', isAdmin: false, loading: false, error: '', refresh: vi.fn() }, mount: vi.fn(), disconnect: vi.fn() }));
vi.mock('@/components/AdminAuthProvider', () => ({ useAdminAuth: () => mocks.auth }));
function LocalConnection() {
  useEffect(() => { mocks.mount(); return mocks.disconnect; }, []);
  return null;
}
describe('Playback administrator access', () => {
  beforeEach(() => { vi.clearAllMocks(); Object.assign(mocks.auth, { email: '', isAdmin: false, loading: false, error: '' }); });
  afterEach(cleanup);
  it('does not start Playback for a signed-out visitor', () => {
    render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).not.toHaveBeenCalled();
  });
  it('does not start Playback for a signed-in non-administrator', () => {
    mocks.auth.email = 'member@example.test';
    render(<PlaybackAccess><LocalConnection /></PlaybackAccess>);
    expect(mocks.mount).not.toHaveBeenCalled();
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