import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { supabase } from '@/integrations/supabase/client';
import { savePublicLists } from '@/lib/offline-services';
import { redactUnpublishedAssignments, requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from '@/lib/service-validation';
import { exampleServices, isInCurrentOrFutureMonth, parseDate, type Service } from '@/lib/cfa-data';
import { withTenantSchema } from '@/lib/tenant-database';

const churchIdSchema = z.string().uuid();
function isMissingFunction(error: { code?: string }) { return error.code === 'PGRST202' || error.code === '42883'; }
function serviceRowsToList(rows: Array<{ service_date: string; content: unknown; updated_at: string }>):
  Array<{ date: string; content: Service; updatedAt: string; isExample: boolean }> {
  return rows.map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at, isExample: false }));
}

// Keep the public calendar independent of any active admin session.
const publicDb = withTenantSchema(createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    accessToken: async () => null,
    global: { fetch(input, init) {
      const headers = new Headers(init?.headers);
      if (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY.startsWith('sb_')) headers.delete('Authorization');
      return fetch(input, { ...init, headers });
    } },
  },
));

// Fetch the anonymous projection only when the signed-in calendar has changed.
const savedVersions = new Map<string, string>();
async function refreshPublicCopy(year: number, churchId: string | null, rpcId: string | null, rows: ReturnType<typeof serviceRowsToList>) {
  if (!('caches' in window)) return;
  const key = JSON.stringify([year, churchId, rpcId]);
  const version = JSON.stringify(rows.map(row => [row.date, row.updatedAt]));
  if (version === savedVersions.get(key)) return;
  try {
    const { data, error } = await publicDb.rpc('list_public_services', {
      p_year: year, p_church_id: rpcId,
    });
    if (error) return;
    if (await savePublicLists(year, churchId, serviceRowsToList(data ?? []))) savedVersions.set(key, version);
  } catch {
    // A public copy is optional when the signed-in request succeeded.
  }
}

async function calendar(db: typeof publicDb, { data }: { data: { year: number } }) {
  const { data: legacyChurchId, error: churchError } = await db.rpc('legacy_public_church_id');
  if (churchError && !isMissingFunction(churchError)) {
    throw new Error('No se pudo determinar el calendario público.');
  }
  const { data: rows, error } = await db.rpc('list_public_services', {
    p_year: data.year,
    p_church_id: churchError ? null : legacyChurchId,
  });
  if (error) throw new Error('No se pudo cargar el calendario público.');
  const servicesList = serviceRowsToList(rows ?? []);
  if (db !== publicDb) await refreshPublicCopy(data.year, null, churchError ? null : legacyChurchId, servicesList);
  for (const [dateStr, srv] of Object.entries(exampleServices)) {
    if (parseDate(dateStr).getFullYear() === data.year && isInCurrentOrFutureMonth(dateStr)) {
      if (!servicesList.some(s => s.date === dateStr)) {
        servicesList.push({ date: dateStr, content: redactUnpublishedAssignments(serviceSchema.parse(srv)), updatedAt: new Date().toISOString(), isExample: true });
      }
    }
  }
  return servicesList.sort((a, b) => a.date.localeCompare(b.date));
}

export const listServices = (input: { data: { year: number } }) => calendar(publicDb, input);
export const listAuthenticatedServices = (input: { data: { year: number } }) => calendar(withTenantSchema(supabase), input);

export async function listChurchServices({ data }: { data: { year: number; churchId: string } }) {
  const { data: rows, error } = await withTenantSchema(supabase).rpc('list_public_services', {
    p_year: data.year,
    p_church_id: churchIdSchema.parse(data.churchId),
  });
  if (error) throw new Error('No se pudo cargar el calendario de esta iglesia.');
  const lists = serviceRowsToList(rows ?? []).sort((a, b) => a.date.localeCompare(b.date));
  await refreshPublicCopy(data.year, data.churchId, data.churchId, lists);
  return lists;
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
export async function hidePastServices({ data: input }: { data: unknown }) {
  const data = z.object({ beforeDate: serviceDateSchema, churchId: churchIdSchema.nullable() }).parse(input);
  const { data: hiddenCount, error } = await withTenantSchema(supabase).rpc('hide_past_services', {
    p_before_date: data.beforeDate,
    p_church_id: data.churchId,
  });
  if (error) throw new Error(error.message);
  return { hiddenCount };
}
export async function listAdminAccess() { await requireAdministrator(); const { data, error } = await supabase.from('admin_access').select('email').order('email'); if (error) throw new Error('No se pudo cargar el equipo.'); return data ?? []; }
