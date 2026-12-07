import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from '@/lib/service-validation';
import { exampleServices, parseDate, type Service } from '@/lib/cfa-data';
import { withTenantSchema } from '@/lib/tenant-database';

const churchIdSchema = z.string().uuid();
function isMissingFunction(error: { code?: string }) { return error.code === 'PGRST202' || error.code === '42883'; }
function serviceRowsToList(rows: Array<{ service_date: string; content: unknown; updated_at: string }>):
  Array<{ date: string; content: Service; updatedAt: string; isExample: boolean }> {
  return rows.map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at, isExample: false }));
}

export async function listServices({ data }: { data: { year: number } }) {
  const db = withTenantSchema(supabase);
  const { data: legacyChurchId, error: churchError } = await db.rpc('legacy_public_church_id');
  let rows: Array<{ service_date: string; content: unknown; updated_at: string }> | null = null;
  if (!churchError && legacyChurchId) {
    const result = await db.from('services').select('service_date, content, updated_at')
      .eq('church_id', legacyChurchId)
      .gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`)
      .order('service_date').limit(366);
    if (result.error) throw new Error('No se pudo cargar el calendario público.');
    rows = result.data;
  } else if (churchError && isMissingFunction(churchError)) {
    const result = await supabase.from('services').select('service_date, content, updated_at')
      .gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`)
      .order('service_date').limit(366);
    if (result.error) throw new Error('No se pudo cargar el calendario público.');
    rows = result.data;
  } else if (churchError) {
    throw new Error('No se pudo determinar el calendario público.');
  }
  const servicesList = serviceRowsToList(rows ?? []);
  for (const [dateStr, srv] of Object.entries(exampleServices)) {
    if (parseDate(dateStr).getFullYear() === data.year) {
      if (!servicesList.some(s => s.date === dateStr)) {
        servicesList.push({ date: dateStr, content: srv, updatedAt: new Date().toISOString(), isExample: true });
      }
    }
  }
  return servicesList.sort((a, b) => a.date.localeCompare(b.date));
}

export async function listChurchServices({ data }: { data: { year: number; churchId: string } }) {
  const { data: rows, error } = await withTenantSchema(supabase).from('services')
    .select('service_date, content, updated_at')
    .eq('church_id', churchIdSchema.parse(data.churchId))
    .gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`)
    .order('service_date').limit(366);
  if (error) throw new Error('No se pudo cargar el calendario de esta iglesia.');
  return serviceRowsToList(rows ?? []).sort((a, b) => a.date.localeCompare(b.date));
}

export async function adminStatus() { const { data, error } = await supabase.rpc('claim_admin_access'); if (error) throw new Error('No se pudo verificar tu acceso.'); return { isAdmin: data === true }; }
async function requireAdministrator() { const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error('Inicia sesión como administrador.'); const { data } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }); requireAdminRole(data === true); }
export async function saveService({ data: input }: { data: unknown }) {
  const data = saveServiceSchema.extend({ churchId: churchIdSchema.nullable() }).parse(input);
  if (data.churchId) {
    const { error } = await withTenantSchema(supabase).rpc('save_church_service', {
      p_church_id: data.churchId,
      p_date: data.date,
      p_content: data.content,
      ...(data.originalDate ? { p_original_date: data.originalDate } : {}),
      ...(data.expectedUpdatedAt ? { p_expected_updated_at: data.expectedUpdatedAt } : {}),
    });
    if (error?.code === '23505') throw new Error('Esa fecha ya tiene una lista. Elige otra fecha.');
    if (error) throw new Error(error.message);
    return { date: data.date };
  }
  await requireAdministrator();
  const { error } = await supabase.rpc('save_service', { _date: data.date, _content: data.content, ...(data.originalDate ? { _original_date: data.originalDate } : {}), ...(data.expectedUpdatedAt ? { _expected_updated_at: data.expectedUpdatedAt } : {}) });
  if (error?.code === '23505') throw new Error('Esa fecha ya tiene una lista. Elige otra fecha.');
  if (error) throw new Error(error.message);
  return { date: data.date };
}
export async function deleteService({ data: input }: { data: unknown }) {
  const data = z.object({ date: serviceDateSchema, updatedAt: z.string(), churchId: churchIdSchema.nullable() }).parse(input);
  if (data.churchId) {
    const { data: deleted, error } = await withTenantSchema(supabase).rpc('delete_church_service', {
      p_church_id: data.churchId,
      p_date: data.date,
      p_expected_updated_at: data.updatedAt,
    });
    if (error || deleted !== true) throw new Error(error?.message ?? 'La lista cambió. Vuelve a abrirla antes de eliminar.');
    return { deleted: true };
  }
  await requireAdministrator();
  const { data: rows, error } = await supabase.from('services').delete().eq('service_date', data.date).eq('updated_at', data.updatedAt).select('service_date');
  if (error || !rows?.length) throw new Error('La lista cambió. Vuelve a abrirla antes de eliminar.');
  return { deleted: true };
}
export async function listAdminAccess() { await requireAdministrator(); const { data, error } = await supabase.from('admin_access').select('email').order('email'); if (error) throw new Error('No se pudo cargar el equipo.'); return data ?? []; }
