import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { isMissingRosterFunctionsColumn, MAX_ROSTER_FUNCTIONS, rosterFunctions } from '@/lib/roster-functions';

import type { Json } from '@/integrations/supabase/types';
import { ownerCatalogError, readCatalogLyrics, songCategories, writeCatalogLyrics } from '@/lib/song-category';
import type { LibrarySong } from '@/lib/library-data';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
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

export const tenantContext = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: legacyAdmin, error: legacyError } = await context.supabase.rpc('claim_admin_access');
    if (legacyError) throw new Error('No se pudo verificar tu rol de administrador.');

    const db = withTenantSchema(context.supabase);
    const { data: superAdmin, error: superAdminError } = await db.rpc('claim_super_admin_access');
    if (superAdminError && isMissingFunction(superAdminError)) {
      return {
        multiTenantReady: false,
        isAdmin: legacyAdmin === true,
        isSuperAdmin: false,
        canEditCreativeLyrics: false,
        churches: [],
      };
    }
    if (superAdminError) throw new Error('No se pudo verificar el acceso multi-iglesia.');

    const { data: memberships, error: membershipError } = await db.from('church_memberships')
      .select('church_id, role, display_name, instrument, voice, created_at')
      .eq('user_id', context.userId)
      .order('created_at');
    if (membershipError) throw new Error('No se pudieron cargar tus iglesias.');

    const churchIds = [...new Set((memberships ?? []).map(membership => membership.church_id))];
    const { data: churches, error: churchError } = churchIds.length
      ? await db.from('churches').select('id, name, slug').in('id', churchIds).order('name')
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
  });

export const createChurch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ name: z.string().trim().min(1).max(160) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await withTenantSchema(context.supabase).rpc('create_church', { p_name: data.name });
    if (error) throw new Error(error.message);
    return { id };
  });

export const renameChurch = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ churchId: churchIdSchema, name: z.string().trim().min(1).max(160) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await withTenantSchema(context.supabase).from('churches')
      .update({ name: data.name })
      .eq('id', data.churchId)
      .select('id');
    if (error || !rows?.length) throw new Error(error?.message ?? 'No se pudo actualizar la iglesia.');
    return { updated: true };
  });

export const createChurchInvitation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    churchId: churchIdSchema,
    email: z.string().trim().toLowerCase().email().max(254),
    role: z.enum(['church_admin', 'musician']),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = withTenantSchema(context.supabase);
    const { data: invitation, error } = await db.rpc('create_church_invitation', {
      p_church_id: data.churchId,
      p_email: data.email,
      p_role: data.role satisfies ChurchRole,
    });
    if (error) throw new Error(error.message);
    const created = invitation?.[0];
    if (!created) throw new Error('No se pudo crear la invitación.');
    return created;
  });

export const listChurchInvitations = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ churchId: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: invitations, error } = await withTenantSchema(context.supabase)
      .rpc('list_church_invitations', { p_church_id: data.churchId });
    if (error) throw new Error(error.message);
    return invitations ?? [];
  });

export const listChurchMembers = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ churchId: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: members, error } = await withTenantSchema(context.supabase).from('church_memberships')
      .select('user_id, email, role, display_name, instrument, voice, created_at')
      .eq('church_id', data.churchId)
      .order('role')
      .order('email');
    if (error) throw new Error('No se pudieron cargar los integrantes de esta iglesia.');
    return members ?? [];
  });

export const cancelChurchInvitation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ churchId: churchIdSchema, invitationId: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: cancelled, error } = await withTenantSchema(context.supabase)
      .rpc('cancel_church_invitation', { p_church_id: data.churchId, p_invitation_id: data.invitationId });
    if (error || !cancelled) throw new Error(error?.message ?? 'La invitación ya fue aceptada o no existe.');
    return { cancelled: true };
  });

export const removeChurchMember = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ churchId: churchIdSchema, userId: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: removed, error } = await withTenantSchema(context.supabase)
      .rpc('remove_church_member', { p_church_id: data.churchId, p_user_id: data.userId });
    if (error || !removed) throw new Error(error?.message ?? 'No se pudo quitar el integrante.');
    return { removed: true };
  });

export const acceptChurchInvitation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ token: z.string().regex(/^[a-f0-9]{64}$/i) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: churchId, error } = await withTenantSchema(context.supabase)
      .rpc('accept_church_invitation', { p_token: data.token });
    if (error) throw new Error(error.message);
    return { churchId };
  });

export const listPublicCfaPraiseTeam = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await withTenantSchema(context.supabase).rpc('list_public_cfa_praise_team');
    if (error) throw new Error('No se pudo cargar el equipo de alabanza.');
    return data ?? [];
  });

export const listGlobalSongs = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await withTenantSchema(context.supabase).from('global_songs')
      .select('id, name, source, lead, base_key, link, lyrics, updated_at')
      .order('name');
    if (error) throw new Error('No se pudo cargar el repertorio global.');
    return (data ?? []).map(row => ({
      id: row.id,
      name: row.name,
      source: row.source,
      lead: row.lead,
      note: row.base_key,
      link: row.link,
      ...readCatalogLyrics(row.lyrics),
      updatedAt: Date.parse(row.updated_at) || 0,
    } satisfies LibrarySong));
  });

export const listChurchRoster = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ churchId: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const db = withTenantSchema(context.supabase);
    const [peopleResult, rolesResult] = await Promise.all([
      db.from('church_roster_people').select('id, name, created_at, repertoire_functions').eq('church_id', data.churchId).order('name'),
      db.from('church_roles').select('id, name, created_at').eq('church_id', data.churchId).order('name'),
    ]);
    const supportsSharedFunctions = !isMissingRosterFunctionsColumn(peopleResult.error);
    const fallback = supportsSharedFunctions ? null : await db.from('church_roster_people')
      .select('id, name, created_at').eq('church_id', data.churchId).order('name');
    if ((fallback ? fallback.error : peopleResult.error) || rolesResult.error) throw new Error('No se pudieron cargar los convocados de esta iglesia.');
    return {
      supportsSharedFunctions,
      people: (fallback?.data ?? peopleResult.data ?? []).map(entry => ({
        id: entry.id, name: entry.name, updatedAt: Date.parse(entry.created_at) || 0,
        ...('repertoire_functions' in entry ? { functions: rosterFunctions(entry.repertoire_functions) } : {}),
      })),
      roles: (rolesResult.data ?? []).map(entry => ({ id: entry.id, name: entry.name, updatedAt: Date.parse(entry.created_at) || 0 })),
    };
  });

export const saveGlobalSong = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => songSchema.parse(input))
  .handler(async ({ data, context }) => {
    const db = withTenantSchema(context.supabase);
    const values = {
      name: data.name,
      source: data.source,
      lead: data.lead,
      base_key: data.note,
      link: data.link,
      lyrics: writeCatalogLyrics(data.lyrics, data.category),
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    };
    const result = data.id
      ? await db.from('global_songs').update(values).eq('id', data.id).select('id')
      : await db.from('global_songs').insert(values).select('id');
    if (result.error || !result.data?.length) throw new Error(ownerCatalogError(result.error?.message ?? 'No se pudo guardar la canción global.'));
    return { id: result.data[0]?.id };
  });

export const saveCreativeSongLyrics = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({id:churchIdSchema,lyrics:z.string().max(20000),updatedAt:z.number().int().nonnegative()}).strict().parse(input))
  .handler(async ({data,context})=>{
    const {data:ok,error}=await withTenantSchema(context.supabase).rpc('save_creative_song_lyrics',{p_id:data.id,p_lyrics:data.lyrics,p_expected_updated_at:data.updatedAt});
    if(error||ok!==true)throw new Error(error?.message??'No se pudo guardar la letra y los acordes.');
    return {ok:true};
  });

export const deleteGlobalSong = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: churchIdSchema }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await withTenantSchema(context.supabase).from('global_songs')
      .delete().eq('id', data.id).select('id');
    if (error || !rows?.length) throw new Error(error?.message ?? 'No se pudo eliminar la canción global.');
    return { deleted: true };
  });

export const saveChurchRosterEntry = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    churchId: churchIdSchema,
    kind: z.enum(['person', 'role']),
    name: z.string().trim().min(1).max(160),
    id: churchIdSchema.optional(),
    functions: z.array(z.string().trim().min(1).max(160)).max(MAX_ROSTER_FUNCTIONS).optional(),
    copyLocalFunctions: z.literal(true).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = withTenantSchema(context.supabase);
    // Copy only the functions, and never overwrite an existing cloud assignment.
    if (data.copyLocalFunctions) {
      const functions = rosterFunctions(data.functions);
      if (data.kind !== 'person' || !data.id || !functions.length) throw new Error('La copia no contiene funciones válidas.');
      const result = await db.from('church_roster_people').update({ repertoire_functions: functions })
        .eq('church_id', data.churchId).eq('id', data.id).filter('repertoire_functions', 'eq', '{}').select('id');
      if (result.error) throw new Error(result.error.message);
      return { id: result.data?.[0]?.id };
    }
    const values = { name: data.name };
    const result = data.kind === 'person'
      ? await (data.id ? db.from('church_roster_people').update({
          ...values, ...(data.functions !== undefined ? { repertoire_functions: rosterFunctions(data.functions) } : {}),
        }).eq('church_id', data.churchId).eq('id', data.id)
        : db.from('church_roster_people').insert({
          church_id: data.churchId, ...values, ...(data.functions !== undefined ? { repertoire_functions: rosterFunctions(data.functions) } : {}),
        })).select('id')
      : await (data.id ? db.from('church_roles').update(values).eq('church_id', data.churchId).eq('id', data.id)
        : db.from('church_roles').insert({ church_id: data.churchId, ...values })).select('id');
    if (result.error || !result.data?.length) throw new Error(result.error?.message ?? 'No se pudo guardar el convocado.');
    return { id: result.data[0]?.id };
  });

export const deleteChurchRosterEntry = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    churchId: churchIdSchema,
    kind: z.enum(['person', 'role']),
    id: churchIdSchema,
  }).parse(input))
  .handler(async ({ data, context }) => {
    const db = withTenantSchema(context.supabase);
    const result = data.kind === 'person'
      ? await db.from('church_roster_people').delete().eq('church_id', data.churchId).eq('id', data.id).select('id')
      : await db.from('church_roles').delete().eq('church_id', data.churchId).eq('id', data.id).select('id');
    if (result.error || !result.data?.length) throw new Error(result.error?.message ?? 'No se pudo quitar el elemento de la lista.');
    return { deleted: true };
  });

export const importGlobalSongs = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ songs: z.array(songSchema.omit({ id: true })).max(2000) }).parse(input))
  .handler(async ({ data, context }) => {
    const songs: Json = data.songs.map(song => ({
      name: song.name, source: song.source, lead: song.lead, note: song.note,
      link: song.link, lyrics: writeCatalogLyrics(song.lyrics, song.category),
    }));
    const { data: imported, error } = await withTenantSchema(context.supabase)
      .rpc('import_global_songs', { p_songs: songs });
    if (error) throw new Error(ownerCatalogError(error.message));
    return { imported: imported ?? 0 };
  });


export const listPendingGlobalSongs = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => reviewList(context.supabase));

export const submitCreativeGlobalSong = createServerFn({ method:'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input:unknown)=>songSchema.omit({id:true}).strict().parse(input))
  .handler(({data,context})=>submitCreativeSong(context.supabase,data));
export const stagePendingGlobalSongs = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ songs: z.array(songSchema.omit({ id: true })).max(2000) }).parse(input))
  .handler(({ data, context }) => reviewStage(context.supabase, data.songs));

export const savePendingGlobalSong = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: churchIdSchema, song: songSchema.omit({ id: true }) }).parse(input))
  .handler(({ data, context }) => reviewSave(context.supabase, data.id, data.song));

export const approvePendingGlobalSong = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: churchIdSchema }).parse(input))
  .handler(({ data, context }) => reviewApprove(context.supabase, data.id));

export const discardPendingGlobalSong = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: churchIdSchema }).parse(input))
  .handler(({ data, context }) => reviewDiscard(context.supabase, data.id));

export const importChurchRoster = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    churchId: churchIdSchema,
    people: z.array(z.object({ name: z.string().trim().min(1).max(160) })).max(2000),
    roles: z.array(z.object({ name: z.string().trim().min(1).max(160) })).max(200),
  }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await withTenantSchema(context.supabase).rpc('import_church_roster', {
      p_church_id: data.churchId,
      p_people: data.people satisfies Json,
      p_roles: data.roles satisfies Json,
    });
    if (error) throw new Error(error.message);
    return { imported: true };
  });
