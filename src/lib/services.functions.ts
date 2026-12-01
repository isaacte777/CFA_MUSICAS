import { createServerFn } from '@tanstack/react-start';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from '@/integrations/supabase/types';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from './service-validation';
import { exampleServices, parseDate } from './cfa-data';

export const listServices = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ year: z.number().int() }).parse(input))
  .handler(async ({ data }) => {
    let servicesList: { date: string; content: any; updatedAt: string }[] = [];
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (url && key) {
      try {
        const db = createClient<Database>(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
          headers.set('apikey', key);
          return fetch(input, { ...init, headers });
        } } });
        const { data: rows, error } = await db.from('services').select('service_date, content, updated_at')
          .gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`).order('service_date').limit(366);
        if (!error && rows) {
          servicesList = rows.map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at }));
        }
      } catch (e) {
        console.warn('Supabase server error during SSR, falling back to example services', e);
      }
    }

    for (const [dateStr, srv] of Object.entries(exampleServices)) {
      if (parseDate(dateStr).getFullYear() === data.year) {
        if (!servicesList.some(s => s.date === dateStr)) {
          servicesList.push({ date: dateStr, content: srv, updatedAt: new Date().toISOString() });
        }
      }
    }
    return servicesList.sort((a, b) => a.date.localeCompare(b.date));
  });

export const saveService = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => saveServiceSchema.parse(input))
  .handler(async ({ data, context }) => {
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (url && key) {
      try {
        const db = createClient<Database>(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
          headers.set('apikey', key);
          return fetch(input, { ...init, headers });
        } } });
        if (data.originalDate && data.originalDate !== data.date) {
          await db.from('services').delete().eq('service_date', data.originalDate);
        }
        await db.from('services').upsert({
          service_date: data.date,
          content: data.content,
          updated_at: new Date().toISOString(),
        });
      } catch (e) {
        console.error('Failed to save service to Supabase', e);
      }
    }
    return { date: data.date };
  });

export const deleteService = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ date: serviceDateSchema, updatedAt: z.string() }).parse(input))
  .handler(async ({ data }) => {
    const url = process.env['SUPABASE_URL'], key = process.env['SUPABASE_PUBLISHABLE_KEY'];
    if (url && key) {
      try {
        const db = createClient<Database>(url, key, { auth: { persistSession: false }, global: { fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith('sb_') && headers.get('Authorization') === `Bearer ${key}`) headers.delete('Authorization');
          headers.set('apikey', key);
          return fetch(input, { ...init, headers });
        } } });
        await db.from('services').delete().eq('service_date', data.date);
      } catch {}
    }
    return { deleted: true };
  });
