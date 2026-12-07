import { supabase } from '@/integrations/supabase/client';

export type DisplayMode = 'once' | 'times' | 'always';
export type Announcement = {
  id: string;
  title: string;
  body: string;
  display_mode: DisplayMode;
  max_views: number;
  active: boolean;
  updated_at: string;
};

type ViewStore = Pick<Storage, 'getItem' | 'setItem'>;
const storageKey = (a: Pick<Announcement, 'id' | 'updated_at'>) => `cfa-announcement:${a.id}:${a.updated_at}`;

/** Visits already counted for this announcement on this device (editing it resets the count). */
export function viewCount(store: ViewStore, a: Pick<Announcement, 'id' | 'updated_at'>) {
  const n = Number(store.getItem(storageKey(a)) ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** once = 1 visit, times = max_views visits, always = every visit. */
export function shouldShow(a: Announcement, views: number) {
  if (!a.active) return false;
  if (a.display_mode === 'always') return true;
  const limit = a.display_mode === 'once' ? 1 : Math.max(1, a.max_views);
  return views < limit;
}

export function recordView(store: ViewStore, a: Pick<Announcement, 'id' | 'updated_at'>) {
  store.setItem(storageKey(a), String(viewCount(store, a) + 1));
}

// The table is not in the generated types yet, so use an untyped query builder.
const table = () => (supabase as unknown as { from: (t: string) => any }).from('announcements');
const columns = 'id,title,body,display_mode,max_views,active,updated_at';

export async function listAnnouncements(onlyActive: boolean): Promise<Announcement[]> {
  let query = table().select(columns).order('created_at', { ascending: false });
  if (onlyActive) query = query.eq('active', true);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as Announcement[];
}

export type AnnouncementInput = Pick<Announcement, 'title' | 'body' | 'display_mode' | 'max_views' | 'active'>;

export async function saveAnnouncement(input: AnnouncementInput, id?: string) {
  const row = { ...input, title: input.title.trim(), body: input.body.trim(), updated_at: new Date().toISOString() };
  const { error } = id ? await table().update(row).eq('id', id) : await table().insert(row);
  if (error) throw error;
}

export async function deleteAnnouncement(id: string) {
  const { error } = await table().delete().eq('id', id);
  if (error) throw error;
}
