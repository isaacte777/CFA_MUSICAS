import { describe, expect, it, vi, afterEach } from 'vitest';
import { passwordMatches } from '@/lib/admin-password.server';

const session = vi.hoisted(() => ({ data: {} as { unlocked?: boolean; version?: string } }));
vi.mock('@tanstack/react-start/server', () => ({ useSession: vi.fn(async () => session), setResponseHeader: vi.fn() }));
import { requireAdminSession, passwordVersion } from '@/lib/admin-session.server';

afterEach(() => { vi.unstubAllEnvs(); session.data = {}; });
describe('Shared administrator password boundary', () => {
  it('accepts an exact password and rejects incorrect and empty values', () => {
    expect(passwordMatches('test-secret', 'test-secret')).toBe(true);
    expect(passwordMatches('wrong-secret', 'test-secret')).toBe(false);
    expect(passwordMatches('', 'test-secret')).toBe(false);
  });
  it('blocks administrative writes without an unlocked session', async () => {
    vi.stubEnv('ADMIN_PASSWORD', 'test-secret'); vi.stubEnv('ADMIN_SESSION_SECRET', 'test-session-encryption-key-at-least-32-characters');
    await expect(requireAdminSession()).rejects.toThrow('Inicia sesión');
  });
  it('allows the verified session and invalidates it when the password changes', async () => {
    vi.stubEnv('ADMIN_PASSWORD', 'test-secret'); vi.stubEnv('ADMIN_SESSION_SECRET', 'test-session-encryption-key-at-least-32-characters');
    session.data = { unlocked: true, version: passwordVersion() };
    await expect(requireAdminSession()).resolves.toBeUndefined();
    vi.stubEnv('ADMIN_PASSWORD', 'new-test-secret');
    await expect(requireAdminSession()).rejects.toThrow('Inicia sesión');
  });
});
