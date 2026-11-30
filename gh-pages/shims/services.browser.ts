// GitHub Pages build only: same API as src/lib/services.functions.ts, called from the browser.
// Security is enforced by the database (RLS policies and admin checks inside the RPC functions).
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { saveServiceSchema, serviceDateSchema, serviceSchema } from '@/lib/service-validation';

export async function listServices({ data }: { data: { year: number } }) {
  const { data: rows, error } = await supabase.from('services').select('service_date, content, updated_at')
    .gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`).order('service_date');
  if (error) throw new Error('No se pudieron cargar las listas.');
  return (rows ?? []).map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at }));
}

export async function adminStatus() {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) throw new Error('Vuelve a iniciar sesión.');
  const { data, error } = await supabase.rpc('claim_admin_access');
  if (error) throw new Error('No se pudo verificar el permiso de administrador.');
  return { isAdmin: data, email: userData.user.email ?? '' };
}

export async function saveService({ data: input }: { data: unknown }) {
  const data = saveServiceSchema.parse(input);
  const { error } = await supabase.rpc('save_service', {
    _date: data.date, _content: data.content,
    ...(data.originalDate ? { _original_date: data.originalDate } : {}),
    ...(data.expectedUpdatedAt ? { _expected_updated_at: data.expectedUpdatedAt } : {}),
  });
  if (error?.code === '23505') throw new Error('Esa fecha ya tiene una lista. Elige otra fecha.');
  if (error) throw new Error(error.message);
  return { date: data.date };
}

export async function deleteService({ data: input }: { data: unknown }) {
  const data = z.object({ date: serviceDateSchema, updatedAt: z.string() }).parse(input);
  const { data: rows, error } = await supabase.from('services').delete().eq('service_date', data.date).eq('updated_at', data.updatedAt).select('service_date');
  if (error || !rows?.length) throw new Error('La lista cambió. Vuelve a abrirla antes de eliminar.');
  return { deleted: true };
}

export async function listAdminAccess() {
  const { data, error } = await supabase.from('admin_access').select('email').order('email');
  if (error) throw new Error('No se pudieron cargar los administradores.');
  return data ?? [];
}

export async function changeAdminAccess({ data: input }: { data: unknown }) {
  const data = z.object({ email: z.string().email(), remove: z.boolean() }).parse(input);
  const email = data.email.trim().toLowerCase();
  const { error } = data.remove ? await supabase.rpc('revoke_admin_access', { target_email: email })
    : await supabase.from('admin_access').upsert({ email }, { onConflict: 'email', ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return { success: true };
}
