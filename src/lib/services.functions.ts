import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { redactUnpublishedAssignments, requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from './service-validation';
import { exampleServices, isInCurrentOrFutureMonth, parseDate, type Service } from './cfa-data';
import { withTenantSchema } from './tenant-database';

const churchIdSchema = z.string().uuid();

function isMissingFunction(error: { code?: string }) {
  return error.code === 'PGRST202' || error.code === '42883';
}

function serviceRowsToList(
  rows: Array<{ service_date: string; content: unknown; updated_at: string }>,
  redactAssignments = false,
): Array<{ date: string; content: Service; updatedAt: string; isExample: boolean }> {
  return rows.map(row => {
    const content = serviceSchema.parse(row.content);
    return {
      date: row.service_date,
      content: redactAssignments ? redactUnpublishedAssignments(content) : content,
      updatedAt: row.updated_at,
      isExample: false,
    };
  });
}

export const listServices = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ year: z.number().int() }).parse(input))
  .handler(async ({ data }) => {
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (!url || !key) throw new Error('No se pudo conectar con el calendario.');
    const db = withTenantSchema(createClient<Database>(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
      headers.set('apikey', key);
      return fetch(input, { ...init, headers });
    } } }));
    const { data: legacyChurchId, error: churchError } = await db.rpc('legacy_public_church_id');
    if (churchError && !isMissingFunction(churchError)) {
      throw new Error('No se pudo determinar el calendario público.');
    }
    const { data: rows, error } = await db.rpc('list_public_services', {
      p_year: data.year,
      p_church_id: churchError ? null : legacyChurchId,
    });
    if (error) throw new Error('No se pudo cargar el calendario público.');

    const servicesList = serviceRowsToList(rows ?? [], true);
    for (const [dateStr, srv] of Object.entries(exampleServices)) {
      if (parseDate(dateStr).getFullYear() === data.year && isInCurrentOrFutureMonth(dateStr)) {
        if (!servicesList.some(s => s.date === dateStr)) {
          servicesList.push({ date: dateStr, content: redactUnpublishedAssignments(serviceSchema.parse(srv)), updatedAt: new Date().toISOString(), isExample: true });
        }
      }
    }
    return servicesList.sort((a, b) => a.date.localeCompare(b.date));
  });

export const listAuthenticatedServices = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ year: z.number().int() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = withTenantSchema(context.supabase);
    const { data: churchId, error: churchError } = await db.rpc('legacy_public_church_id');
    if (churchError && !isMissingFunction(churchError)) throw new Error('No se pudo determinar el calendario público.');
    const { data: rows, error } = await db.rpc('list_public_services', {
      p_year: data.year,
      p_church_id: churchError ? null : churchId,
    });
    if (error) throw new Error('No se pudo cargar el calendario de esta iglesia.');
    return serviceRowsToList(rows ?? []).sort((a, b) => a.date.localeCompare(b.date));
  });

export const listChurchServices = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ year: z.number().int(), churchId: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await withTenantSchema(context.supabase).rpc('list_public_services', {
      p_year: data.year,
      p_church_id: data.churchId,
    });
    if (error) throw new Error('No se pudo cargar el calendario de esta iglesia.');
    return serviceRowsToList(rows ?? []).sort((a, b) => a.date.localeCompare(b.date));
  });

export const saveService = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => saveServiceSchema.extend({ churchId: churchIdSchema.nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.churchId) {
      const { error } = await withTenantSchema(context.supabase).rpc('save_church_service', {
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

    const { data: isAdmin, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    requireAdminRole(!roleError && isAdmin === true);
    const { error } = await context.supabase.rpc('save_service', {
      _date: data.date, _content: data.content,
      ...(data.originalDate ? { _original_date: data.originalDate } : {}),
      ...(data.expectedUpdatedAt ? { _expected_updated_at: data.expectedUpdatedAt } : {}),
    });
    if (error?.code === '23505') throw new Error('Esa fecha ya tiene una lista. Elige otra fecha.');
    if (error) throw new Error(error.message);
    return { date: data.date };
  });

export const deleteService = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ date: serviceDateSchema, updatedAt: z.string(), churchId: churchIdSchema.nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    if (data.churchId) {
      const { data: deleted, error } = await withTenantSchema(context.supabase).rpc('delete_church_service', {
        p_church_id: data.churchId,
        p_date: data.date,
        p_expected_updated_at: data.updatedAt,
      });
      if (error || deleted !== true) throw new Error(error?.message ?? 'La lista cambió. Vuelve a abrirla antes de eliminar.');
      return { deleted: true };
    }

    const { data: isAdmin, error: roleError } = await context.supabase.rpc('has_role', { _user_id: context.userId, _role: 'admin' });
    requireAdminRole(!roleError && isAdmin === true);
    const { data: rows, error } = await context.supabase.from('services').delete().eq('service_date', data.date).eq('updated_at', data.updatedAt).select('service_date');
    if (error || !rows?.length) throw new Error('La lista cambió. Vuelve a abrirla antes de eliminar.');
    return { deleted: true };
  });

export const hidePastServices = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ beforeDate: serviceDateSchema, churchId: churchIdSchema.nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: hiddenCount, error } = await withTenantSchema(context.supabase).rpc('hide_past_services', {
      p_before_date: data.beforeDate,
      p_church_id: data.churchId,
    });
    if (error) throw new Error(error.message);
    return { hiddenCount };
  });
