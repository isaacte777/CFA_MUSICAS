import { z } from 'zod';
import { isMissingRosterFunctionsColumn, MAX_ROSTER_FUNCTIONS, rosterFunctions } from '@/lib/roster-functions';

import { supabase } from '@/integrations/supabase/client';
import { ownerCatalogError, readCatalogLyrics, songCategories, writeCatalogLyrics } from '@/lib/song-category';
import type { LibrarySong } from '@/lib/library-data';
import { withTenantSchema, type ChurchRole } from '@/lib/tenant-database';
import { reviewList, reviewStage, reviewSave, reviewApprove, reviewDiscard, submitCreativeSong } from '@/lib/pending-song-api';

const churchIdSchema = z.string().uuid();
const songSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(200),
  source: z.string().trim().max(300),
  lead: z.string().trim().max(300),
  note: z.string().trim().max(64),
  link: z.string().trim().max(2048).refine(value => !value || /^https?:\/\//i.test(value)),
  lyrics: z.string().max(20000),
  category: z.enum(songCategories).optional(),
});

function isMissingFunction(error: { code?: string }) {
  return error.code === 'PGRST202' || error.code === '42883';
}

export async function tenantContext() {
  const { data: legacyAdmin, error: legacyError } = await supabase.rpc('claim_admin_access');
  if (legacyError) throw new Error('No se pudo verificar tu rol de administrador.');
  const db = withTenantSchema(supabase);
  const { data: superAdmin, error: superAdminError } = await db.rpc('claim_super_admin_access');
  if (superAdminError && isMissingFunction(superAdminError)) {
    return { multiTenantReady: false, isAdmin: legacyAdmin === true, isSuperAdmin: false, canEditCreativeLyrics:false, churches: [] };
  }
  if (superAdminError) throw new Error('No se pudo verificar el acceso multi-iglesia.');

  const { data: memberships, error: membershipError } = await db.from('church_memberships')
    .select('church_id, role, display_name, instrument, voice, created_at')
    .order('created_at');
  if (membershipError) throw new Error('No se pudieron cargar tus iglesias.');
  const ids = [...new Set((memberships ?? []).map(item => item.church_id))];
  const { data: churches, error: churchError } = ids.length
    ? await db.from('churches').select('id, name, slug').in('id', ids).order('name')
    : { data: [], error: null };
  if (churchError) throw new Error('No se pudieron cargar tus iglesias.');
  const byId = new Map((churches ?? []).map(church => [church.id, church]));
  const membershipsWithChurch = (memberships ?? []).flatMap(membership => {
    const church = byId.get(membership.church_id);
    return church ? [{
      id: church.id,
      name: church.name,
      slug: church.slug,
      role: membership.role,
      displayName: membership.display_name,
      instrument: membership.instrument,
      voice: membership.voice,
    }] : [];
  });
  const isSuperAdmin = superAdmin === true;
  const creative = isSuperAdmin ? null : await db.rpc('can_edit_creative_lyrics');
  const canEditCreativeLyrics = creative?.data === true && !creative.error;
  return {
    multiTenantReady: true,
    isAdmin: isSuperAdmin || membershipsWithChurch.some(membership => membership.role === 'church_admin'),
    isSuperAdmin,
    canEditCreativeLyrics,
    churches: membershipsWithChurch,
  };
}

export async function createChurch({ data }: { data: unknown }) {
  const { name } = z.object({ name: z.string().trim().min(1).max(160) }).parse(data);
  const { data: id, error } = await withTenantSchema(supabase).rpc('create_church', { p_name: name });
  if (error) throw new Error(error.message);
  return { id };
}

export async function renameChurch({ data }: { data: unknown }) {
  const input = z.object({ churchId: churchIdSchema, name: z.string().trim().min(1).max(160) }).parse(data);
  const { data: rows, error } = await withTenantSchema(supabase).from('churches')
    .update({ name: input.name }).eq('id', input.churchId).select('id');
  if (error || !rows?.length) throw new Error(error?.message ?? 'No se pudo actualizar la iglesia.');
  return { updated: true };
}

export async function createChurchInvitation({ data }: { data: unknown }) {
  const input = z.object({
    churchId: churchIdSchema,
    email: z.string().trim().toLowerCase().email().max(254),
    role: z.enum(['church_admin', 'musician']),
  }).parse(data);
  const { data: rows, error } = await withTenantSchema(supabase).rpc('create_church_invitation', {
    p_church_id: input.churchId,
    p_email: input.email,
    p_role: input.role satisfies ChurchRole,
  });
  if (error) throw new Error(error.message);
  if (!rows?.[0]) throw new Error('No se pudo crear la invitación.');
  return rows[0];
}

export async function listChurchInvitations({ data }: { data: unknown }) {
  const { churchId } = z.object({ churchId: churchIdSchema }).parse(data);
  const { data: rows, error } = await withTenantSchema(supabase).rpc('list_church_invitations', { p_church_id: churchId });
  if (error) throw new Error(error.message);
  return rows ?? [];
}

export async function listChurchMembers({ data }: { data: unknown }) {
  const { churchId } = z.object({ churchId: churchIdSchema }).parse(data);
  const { data: rows, error } = await withTenantSchema(supabase).from('church_memberships')
    .select('user_id, email, role, display_name, instrument, voice, created_at')
    .eq('church_id', churchId)
    .order('role')
    .order('email');
  if (error) throw new Error('No se pudieron cargar los integrantes de esta iglesia.');
  return rows ?? [];
}

export async function cancelChurchInvitation({ data }: { data: unknown }) {
  const input = z.object({ churchId: churchIdSchema, invitationId: churchIdSchema }).parse(data);
  const { data: cancelled, error } = await withTenantSchema(supabase).rpc('cancel_church_invitation', {
    p_church_id: input.churchId,
    p_invitation_id: input.invitationId,
  });
  if (error || !cancelled) throw new Error(error?.message ?? 'La invitación ya fue aceptada o no existe.');
  return { cancelled: true };
}

export async function removeChurchMember({ data }: { data: unknown }) {
  const input = z.object({ churchId: churchIdSchema, userId: churchIdSchema }).parse(data);
  const { data: removed, error } = await withTenantSchema(supabase).rpc('remove_church_member', {
    p_church_id: input.churchId,
    p_user_id: input.userId,
  });
  if (error || !removed) throw new Error(error?.message ?? 'No se pudo quitar el integrante.');
  return { removed: true };
}

export async function acceptChurchInvitation({ data }: { data: unknown }) {
  const { token } = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/i) }).parse(data);
  const { data: churchId, error } = await withTenantSchema(supabase).rpc('accept_church_invitation', { p_token: token });
  if (error) throw new Error(error.message);
  return { churchId };
}

export async function listGlobalSongs() {
  const { data, error } = await withTenantSchema(supabase).from('global_songs')
    .select('id, name, source, lead, base_key, link, lyrics, updated_at').order('name');
  if (error) throw new Error('No se pudo cargar el repertorio global.');
  return (data ?? []).map(row => ({
    id: row.id, name: row.name, source: row.source, lead: row.lead, note: row.base_key,
    link: row.link, ...readCatalogLyrics(row.lyrics), updatedAt: Date.parse(row.updated_at) || 0,
  } satisfies LibrarySong));
}

export async function listPublicCfaPraiseTeam() {
  const { data, error } = await withTenantSchema(supabase).rpc('list_public_cfa_praise_team');
  if (error) throw new Error('No se pudo cargar el equipo de alabanza.');
  return data ?? [];
}

export async function listChurchRoster({ data }: { data: unknown }) {
  const { churchId } = z.object({ churchId: churchIdSchema }).parse(data);
  const db = withTenantSchema(supabase);
  const [peopleResult, rolesResult] = await Promise.all([
    db.from('church_roster_people').select('id, name, created_at, repertoire_functions').eq('church_id', churchId).order('name'),
    db.from('church_roles').select('id, name, created_at').eq('church_id', churchId).order('name'),
  ]);
  const supportsSharedFunctions = !isMissingRosterFunctionsColumn(peopleResult.error);
  const fallback = supportsSharedFunctions ? null : await db.from('church_roster_people')
    .select('id, name, created_at').eq('church_id', churchId).order('name');
  if ((fallback ? fallback.error : peopleResult.error) || rolesResult.error) throw new Error('No se pudieron cargar los convocados de esta iglesia.');
  return {
    supportsSharedFunctions,
    people: (fallback?.data ?? peopleResult.data ?? []).map(entry => ({
      id: entry.id, name: entry.name, updatedAt: Date.parse(entry.created_at) || 0,
      ...('repertoire_functions' in entry ? { functions: rosterFunctions(entry.repertoire_functions) } : {}),
    })),
    roles: (rolesResult.data ?? []).map(entry => ({ id: entry.id, name: entry.name, updatedAt: Date.parse(entry.created_at) || 0 })),
  };
}

export async function saveGlobalSong({ data }: { data: unknown }) {
  const input = songSchema.parse(data);
  const db = withTenantSchema(supabase);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Inicia sesión con una cuenta Owner.');
  const values = {
    name: input.name, source: input.source, lead: input.lead,
    base_key: input.note, link: input.link, lyrics: writeCatalogLyrics(input.lyrics, input.category),
    updated_by: user.id, updated_at: new Date().toISOString(),
  };
  const result = input.id
    ? await db.from('global_songs').update(values).eq('id', input.id).select('id')
    : await db.from('global_songs').insert(values).select('id');
  if (result.error || !result.data?.length) throw new Error(ownerCatalogError(result.error?.message ?? 'No se pudo guardar la canción global.'));
  return { id: result.data[0]?.id };
}

export async function saveCreativeSongLyrics({data}:{data:unknown}){
  const input=z.object({id:churchIdSchema,lyrics:z.string().max(20000),updatedAt:z.number().int().nonnegative()}).strict().parse(data);
  const {data:ok,error}=await withTenantSchema(supabase).rpc('save_creative_song_lyrics',{p_id:input.id,p_lyrics:input.lyrics,p_expected_updated_at:input.updatedAt});
  if(error||ok!==true)throw new Error(error?.message??'No se pudo guardar la letra y los acordes.');
  return {ok:true};
}

export async function deleteGlobalSong({ data }: { data: unknown }) {
  const { id } = z.object({ id: churchIdSchema }).parse(data);
  const { data: rows, error } = await withTenantSchema(supabase).from('global_songs').delete().eq('id', id).select('id');
  if (error || !rows?.length) throw new Error(error?.message ?? 'No se pudo eliminar la canción global.');
  return { deleted: true };
}

export async function saveChurchRosterEntry({ data }: { data: unknown }) {
  const input = z.object({
    churchId: churchIdSchema, kind: z.enum(['person', 'role']), name: z.string().trim().min(1).max(160),
    id: churchIdSchema.optional(),
    functions: z.array(z.string().trim().min(1).max(160)).max(MAX_ROSTER_FUNCTIONS).optional(),
    copyLocalFunctions: z.literal(true).optional(),
  }).parse(data);
  const db = withTenantSchema(supabase);
  // Copy only the functions, and never overwrite an existing cloud assignment.
  if (input.copyLocalFunctions) {
    const functions = rosterFunctions(input.functions);
    if (input.kind !== 'person' || !input.id || !functions.length) throw new Error('La copia no contiene funciones válidas.');
    const result = await db.from('church_roster_people').update({ repertoire_functions: functions })
      .eq('church_id', input.churchId).eq('id', input.id).filter('repertoire_functions', 'eq', '{}').select('id');
    if (result.error) throw new Error(result.error.message);
    return { id: result.data?.[0]?.id };
  }
  const values = { name: input.name };
  const result = input.kind === 'person'
    ? await (input.id ? db.from('church_roster_people').update({
        ...values, ...(input.functions !== undefined ? { repertoire_functions: rosterFunctions(input.functions) } : {}),
      }).eq('church_id', input.churchId).eq('id', input.id)
      : db.from('church_roster_people').insert({
        church_id: input.churchId, ...values, ...(input.functions !== undefined ? { repertoire_functions: rosterFunctions(input.functions) } : {}),
      })).select('id')
    : await (input.id ? db.from('church_roles').update(values).eq('church_id', input.churchId).eq('id', input.id)
      : db.from('church_roles').insert({ church_id: input.churchId, ...values })).select('id');
  if (result.error || !result.data?.length) throw new Error(result.error?.message ?? 'No se pudo guardar el convocado.');
  return { id: result.data[0]?.id };
}

export async function deleteChurchRosterEntry({ data }: { data: unknown }) {
  const input = z.object({ churchId: churchIdSchema, kind: z.enum(['person', 'role']), id: churchIdSchema }).parse(data);
  const db = withTenantSchema(supabase);
  const result = input.kind === 'person'
    ? await db.from('church_roster_people').delete().eq('church_id', input.churchId).eq('id', input.id).select('id')
    : await db.from('church_roles').delete().eq('church_id', input.churchId).eq('id', input.id).select('id');
  if (result.error || !result.data?.length) throw new Error(result.error?.message ?? 'No se pudo quitar el elemento de la lista.');
  return { deleted: true };
}

export async function importGlobalSongs({ data }: { data: unknown }) {
  const { songs } = z.object({ songs: z.array(songSchema.omit({ id: true })).max(2000) }).parse(data);
  const payload = songs.map(song => ({ name: song.name, source: song.source, lead: song.lead, note: song.note, link: song.link, lyrics: writeCatalogLyrics(song.lyrics, song.category) }));
  const { data: imported, error } = await withTenantSchema(supabase).rpc('import_global_songs', { p_songs: payload });
  if (error) throw new Error(ownerCatalogError(error.message));
  return { imported: imported ?? 0 };
}


export async function listPendingGlobalSongs() { return reviewList(supabase); }
export async function submitCreativeGlobalSong({data}:{data:unknown}){
 return submitCreativeSong(supabase,songSchema.omit({id:true}).strict().parse(data));
}
export async function stagePendingGlobalSongs({ data }: { data: unknown }) {
  const input = z.object({ songs: z.array(songSchema.omit({ id: true })).max(2000) }).parse(data);
  return reviewStage(supabase, input.songs);
}
export async function savePendingGlobalSong({ data }: { data: unknown }) {
  const input = z.object({ id: churchIdSchema, song: songSchema.omit({ id: true }) }).parse(data);
  return reviewSave(supabase, input.id, input.song);
}
export async function approvePendingGlobalSong({ data }: { data: unknown }) {
  return reviewApprove(supabase, z.object({ id: churchIdSchema }).parse(data).id);
}
export async function discardPendingGlobalSong({ data }: { data: unknown }) {
  return reviewDiscard(supabase, z.object({ id: churchIdSchema }).parse(data).id);
}

export async function importChurchRoster({ data }: { data: unknown }) {
  const input = z.object({
    churchId: churchIdSchema,
    people: z.array(z.object({ name: z.string().trim().min(1).max(160) })).max(2000),
    roles: z.array(z.object({ name: z.string().trim().min(1).max(160) })).max(200),
  }).parse(data);
  const { error } = await withTenantSchema(supabase).rpc('import_church_roster', {
    p_church_id: input.churchId,
    p_people: input.people,
    p_roles: input.roles,
  });
  if (error) throw new Error(error.message);
  return { imported: true };
}
