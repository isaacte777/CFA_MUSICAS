import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { withTenantSchema } from '@/lib/tenant-database';
import { readCatalogLyrics, writeCatalogLyrics, ownerCatalogError } from '@/lib/song-category';
import type { LibrarySong } from '@/lib/library-data';

type Input = Omit<LibrarySong, 'id' | 'updatedAt'>;
function values(song: Input) {
  return { name: song.name, source: song.source, lead: song.lead, base_key: song.note,
    link: song.link, lyrics: writeCatalogLyrics(song.lyrics, song.category) };
}
function fail(message?: string): never {
  throw new Error(ownerCatalogError(message ?? 'No se pudo completar la operación de revisión.'));
}

export type PendingReviewSong=LibrarySong & { submissionSource?:'owner'|'creative' };
export async function reviewList(client: SupabaseClient<Database>): Promise<PendingReviewSong[]> {
  const db = withTenantSchema(client);
  const { data, error } = await db.from('global_song_review')
    .select('id, name, source, lead, base_key, link, lyrics, updated_at, submission_source').order('name').order('id');
  if (error) fail(error.message);
  return (data ?? []).map(row => ({ id: row.id, name: row.name, source: row.source,
    lead: row.lead, note: row.base_key, link: row.link, ...readCatalogLyrics(row.lyrics),
    updatedAt: Date.parse(row.updated_at) || 0,submissionSource:row.submission_source==='creative'?'creative':'owner' }));
}
export async function submitCreativeSong(client:SupabaseClient<Database>,song:Input){
 const v=values(song);
 const {data,error}=await withTenantSchema(client).rpc('submit_creative_song',{p_name:v.name,p_source:v.source,p_lead:v.lead,p_base_key:v.base_key,p_link:v.link,p_lyrics:v.lyrics});
 if(error)fail(error.message);
 if(data==='already_exists')throw new Error('Ya existe una canción con ese título y artista o está pendiente de revisión.');
 if(data!=='submitted')fail();
 return {submitted:true};
}
export async function reviewStage(client: SupabaseClient<Database>, songs: Input[]) {
  const { data, error } = await withTenantSchema(client).rpc('stage_global_songs', {
    p_songs: songs.map(song => ({ ...values(song), note: song.note })),
  });
  if (error) fail(error.message);
  return { staged: data ?? 0 };
}
export async function reviewSave(client: SupabaseClient<Database>, id: string, song: Input) {
  const { data, error } = await withTenantSchema(client).from('global_song_review')
    .update({ ...values(song), updated_at: new Date().toISOString() }).eq('id', id).select('id');
  if (error || !data?.length) fail(error?.message);
  return { id };
}
export async function reviewApprove(client: SupabaseClient<Database>, id: string) {
  const { data, error } = await withTenantSchema(client).rpc('approve_global_song_review', { p_id: id });
  if (error) fail(error.message);
  if (data !== 'published' && data !== 'already_exists') fail();
  return { published: data === 'published' };
}
export async function reviewDiscard(client: SupabaseClient<Database>, id: string) {
  const { data, error } = await withTenantSchema(client).from('global_song_review').delete().eq('id', id).select('id');
  if (error || !data?.length) fail(error?.message);
  return { discarded: true };
}
