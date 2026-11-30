import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Database } from '@/integrations/supabase/types';
import { requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from './service-validation';

export const listServices = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ year: z.number().int() }).parse(input))
  .handler(async ({ data }) => {
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!url || !key) throw new Error('No se pudo conectar con el calendario.');
    const db = createClient<Database>(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    } } });
    const { data: rows, error } = await db.from('services').select('service_date, content, updated_at')
      .gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`).order('service_date');
    if (error) throw new Error('No se pudieron cargar las listas.');
    return (rows ?? []).map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at }));
  });

export const adminStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: userData, error: userError } = await context.supabase.auth.getUser();
  if (userError || !userData.user) throw new Error('Vuelve a iniciar sesión.');
  const { data, error } = await context.supabase.rpc('claim_admin_access');
  if (error) throw new Error('No se pudo verificar el permiso de administrador.');
  return { isAdmin: data, email: userData.user.email ?? '' };
});

export const saveService = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveServiceSchema.parse(input))
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    requireAdminRole(allowed === true);
    const { error } = await context.supabase.rpc('save_service', {
      _date: data.date, _content: data.content,
      ...(data.originalDate ? { _original_date: data.originalDate } : {}),
      ...(data.expectedUpdatedAt ? { _expected_updated_at: data.expectedUpdatedAt } : {}),
    });
    if (error?.code === '23505') throw new Error('Esa fecha ya tiene una lista. Elige otra fecha.');
    if (error) throw new Error(error.message);
    return { date: data.date };
  });

export const deleteService = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ date: serviceDateSchema, updatedAt: z.string() }).parse(input))
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    requireAdminRole(allowed === true);
    const { data: rows, error } = await context.supabase.from('services').delete().eq('service_date', data.date).eq('updated_at', data.updatedAt).select('service_date');
    if (error || !rows?.length) throw new Error('La lista cambió. Vuelve a abrirla antes de eliminar.');
    return { deleted: true };
  });

export const listAdminAccess = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
  requireAdminRole(allowed === true);
  const { data, error } = await context.supabase.from('admin_access').select('email').order('email');
  if (error) throw new Error('No se pudieron cargar los administradores.');
  return data ?? [];
});

export const changeAdminAccess = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ email: z.string().email(), remove: z.boolean() }).parse(input))
  .handler(async ({ context, data }) => {
    const { data: allowed } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    requireAdminRole(allowed === true);
    const email = data.email.trim().toLowerCase();
    const { error } = data.remove ? await context.supabase.rpc('revoke_admin_access', { target_email: email })
      : await context.supabase.from('admin_access').upsert({ email }, { onConflict: 'email', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return { success: true };
  });