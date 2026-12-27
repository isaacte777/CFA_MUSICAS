import { youtubeId } from '@/lib/cfa-data';

/** Validate a user-entered YouTube URL without loading or downloading its video. */
export function normalizeDrumVideoUrl(value: string): string {
  const raw = value.trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return '';
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
    const id = youtubeId({ name: '', source: '', lead: '', note: '', link: url.href });
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : '';
  } catch { return ''; }
}
