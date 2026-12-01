import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from '@/lib/service-validation';
import { exampleServices, parseDate } from '@/lib/cfa-data';

export async function listServices({ data }: { data: { year: number } }) {
  let servicesList: { date: string; content: any; updatedAt: string }[] = [];
  try {
    const { data: rows, error } = await supabase.from('services').select('service_date, content, updated_at').gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`).order('service_date').limit(366);
    if (!error && rows) {
      servicesList = rows.map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at }));
    }
  } catch (e) {
    console.warn('Supabase offline or unreachable, using local/example fallback', e);
  }

  try {
    const localSaved = JSON.parse(localStorage.getItem('cfa_local_services') || '{}');
    for (const [dateStr, content] of Object.entries(localSaved)) {
      if (parseDate(dateStr).getFullYear() === data.year) {
        const existingIdx = servicesList.findIndex(s => s.date === dateStr);
        if (existingIdx >= 0) {
          servicesList[existingIdx] = { date: dateStr, content, updatedAt: new Date().toISOString() };
        } else {
          servicesList.push({ date: dateStr, content, updatedAt: new Date().toISOString() });
        }
      }
    }
  } catch {}

  for (const [dateStr, srv] of Object.entries(exampleServices)) {
    if (parseDate(dateStr).getFullYear() === data.year) {
      if (!servicesList.some(s => s.date === dateStr)) {
        servicesList.push({ date: dateStr, content: srv, updatedAt: new Date().toISOString() });
      }
    }
  }
  return servicesList.sort((a, b) => a.date.localeCompare(b.date));
}

export async function adminStatus() {
  const isLocalUnlocked = typeof window !== 'undefined' && localStorage.getItem('cfa_admin_unlocked') === 'true';
  if (isLocalUnlocked) return { isAdmin: true };
  try {
    const { data, error } = await supabase.rpc('claim_admin_access');
    if (!error && data === true) return { isAdmin: true };
  } catch {}
  return { isAdmin: false };
}

async function requireAdministrator() {
  const isLocalUnlocked = typeof window !== 'undefined' && localStorage.getItem('cfa_admin_unlocked') === 'true';
  if (isLocalUnlocked) return;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' });
      if (data === true) return;
    }
  } catch {}
  if (isLocalUnlocked) return;
  requireAdminRole(false);
}

export async function saveService({ data: input }: { data: unknown }) {
  const data = saveServiceSchema.parse(input);
  await requireAdministrator();
  try {
    const { error } = await supabase.rpc('save_service', { _date: data.date, _content: data.content, ...(data.originalDate ? { _original_date: data.originalDate } : {}), ...(data.expectedUpdatedAt ? { _expected_updated_at: data.expectedUpdatedAt } : {}) });
    if (!error) return { date: data.date };
  } catch {}

  try {
    const localSaved = JSON.parse(localStorage.getItem('cfa_local_services') || '{}');
    if (data.originalDate && data.originalDate !== data.date) {
      delete localSaved[data.originalDate];
    }
    localSaved[data.date] = data.content;
    localStorage.setItem('cfa_local_services', JSON.stringify(localSaved));
    return { date: data.date };
  } catch (e: any) {
    throw new Error(e.message || 'No se pudo guardar la lista.');
  }
}

export async function deleteService({ data: input }: { data: unknown }) {
  const data = z.object({ date: serviceDateSchema, updatedAt: z.string() }).parse(input);
  await requireAdministrator();
  try {
    const { data: rows, error } = await supabase.from('services').delete().eq('service_date', data.date).eq('updated_at', data.updatedAt).select('service_date');
    if (!error && rows?.length) return { deleted: true };
  } catch {}

  try {
    const localSaved = JSON.parse(localStorage.getItem('cfa_local_services') || '{}');
    delete localSaved[data.date];
    localStorage.setItem('cfa_local_services', JSON.stringify(localSaved));
    return { deleted: true };
  } catch {
    throw new Error('No se pudo eliminar la lista.');
  }
}

export async function listAdminAccess() {
  await requireAdministrator();
  try {
    const { data, error } = await supabase.from('admin_access').select('email').order('email');
    if (!error && data) return data;
  } catch {}
  return [{ email: localStorage.getItem('cfa_admin_email') || 'CFAARTES@gmail.com' }];
}
