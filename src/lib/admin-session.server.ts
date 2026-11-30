import { useSession, setResponseHeader } from '@tanstack/react-start/server';
import { createHash } from 'node:crypto';

export async function adminSession() {
  const password = process.env['ADMIN_SESSION_SECRET'];
  if (!password) throw new Error('El acceso administrativo no está configurado.');
  setResponseHeader('Cache-Control', 'no-store');
  return useSession<{ unlocked?: boolean; version?: string }>({
    password, name: 'cfa-admin', maxAge: 60 * 60 * 8,
    cookie: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' },
  });
}

export function passwordVersion() {
  const password = process.env['ADMIN_PASSWORD'];
  if (!password) throw new Error('El acceso administrativo no está configurado.');
  return createHash('sha256').update(password).digest('hex');
}

export async function requireAdminSession() {
  const session = await adminSession();
  if (!session.data.unlocked || session.data.version !== passwordVersion()) throw new Error('Inicia sesión como administrador.');
}
