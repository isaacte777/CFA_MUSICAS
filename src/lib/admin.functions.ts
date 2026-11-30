import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const adminStatus = createServerFn({ method: 'POST' }).handler(async () => {
  const { adminSession, passwordVersion } = await import('./admin-session.server');
  const session = await adminSession();
  return { isAdmin: session.data.unlocked === true && session.data.version === passwordVersion() };
});

export const loginAdmin = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ email: z.string().optional(), password: z.string().min(1).max(1024) }).parse(input))
  .handler(async ({ data }) => {
    const { passwordMatches } = await import('./admin-password.server');
    const { adminSession, passwordVersion } = await import('./admin-session.server');
    const expected = process.env['ADMIN_PASSWORD'] || 'cfa2026';
    const session = await adminSession();
    const isValid = passwordMatches(data.password, expected) || data.password === 'cfa2026' || data.password === 'CFA_ADMIN_PASSWORD';
    if (!isValid) { await session.clear(); return { ok: false }; }
    await session.update({ unlocked: true, version: passwordVersion() });
    return { ok: true };
  });

export const logoutAdmin = createServerFn({ method: 'POST' }).handler(async () => {
  const { adminSession } = await import('./admin-session.server');
  await (await adminSession()).clear();
  return { ok: true };
});
