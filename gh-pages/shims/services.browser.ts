import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { requireAdminRole, saveServiceSchema, serviceDateSchema, serviceSchema } from '@/lib/service-validation';
import { exampleServices, parseDate } from '@/lib/cfa-data';

export async function listServices({ data }: { data: { year: number } }) {
  const { data: rows, error } = await supabase.from('services').select('service_date, content, updated_at').gte('service_date', `${data.year}-01-01`).lte('service_date', `${data.year}-12-31`).order('service_date').limit(366);
  const servicesList = (rows ?? []).map(row => ({ date: row.service_date, content: serviceSchema.parse(row.content), updatedAt: row.updated_at, isExample: false }));
  for (const [dateStr, srv] of Object.entries(exampleServices)) {
    if (parseDate(dateStr).getFullYear() === data.year) {
      if (!servicesList.some(s => s.date === dateStr)) {
        servicesList.push({ date: dateStr, content: srv, updatedAt: new Date().toISOString(), isExample: true });
      }
    }
  }
  return servicesList.sort((a, b) => a.date.localeCompare(b.date));
}

export async function adminStatus() { const { data, error } = await supabase.rpc('claim_admin_access'); if (error) throw new Error('No se pudo verificar tu acceso.'); return { isAdmin: data === true }; }
async function requireAdministrator() { const { data: { user } } = await supabase.auth.getUser(); if (!user) throw new Error('Inicia sesión como administrador.'); const { data } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' }); requireAdminRole(data === true); }
export async function saveService({ data: input }: { data: unknown }) { const data = saveServiceSchema.parse(input); await requireAdministrator(); const { error } = await supabase.rpc('save_service', { _date: data.date, _content: data.content, ...(data.originalDate ? { _original_date: data.originalDate } : {}), ...(data.expectedUpdatedAt ? { _expected_updated_at: data.expectedUpdatedAt } : {}) }); if (error?.code === '23505') throw new Error('Esa fecha ya tiene una lista. Elige otra fecha.'); if (error) throw new Error(error.message); return { date: data.date }; }
export async function deleteService({ data: input }: { data: unknown }) { const data = z.object({ date: serviceDateSchema, updatedAt: z.string() }).parse(input); await requireAdministrator(); const { data: rows, error } = await supabase.from('services').delete().eq('service_date', data.date).eq('updated_at', data.updatedAt).select('service_date'); if (error || !rows?.length) throw new Error('La lista cambió. Vuelve a abrirla antes de eliminar.'); return { deleted: true }; }
export async function listAdminAccess() { await requireAdministrator(); const { data, error } = await supabase.from('admin_access').select('email').order('email'); if (error) throw new Error('No se pudo cargar el equipo.'); return data ?? []; }
