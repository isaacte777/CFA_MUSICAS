import { z } from 'zod';
import type { Service } from './cfa-data';
import { serviceDateSchema, serviceSchema } from './service-validation';

type ServiceRow = {
  date: string;
  content: Service;
  updatedAt: string;
  isExample: boolean;
  cachedAt?: number;
};

const snapshot = z.array(z.object({
  date: serviceDateSchema,
  content: serviceSchema,
  updatedAt: z.string(),
  isExample: z.literal(false),
}));
const cacheName = 'cfa-public-lists-v1';
const lastCalendar = `cfa-last-public-calendar:${import.meta.env.BASE_URL}`;
const church = z.object({ id: z.string().uuid(), name: z.string() });

export function rememberCalendar(selection: z.infer<typeof church> | null) {
  try {
    if (selection) localStorage.setItem(lastCalendar, JSON.stringify({ id: selection.id, name: selection.name }));
    else localStorage.removeItem(lastCalendar);
  } catch {
    // Storage may be disabled.
  }
}

export function lastPublicCalendar() {
  try {
    return church.parse(JSON.parse(localStorage.getItem(lastCalendar) ?? 'null'));
  } catch {
    return null;
  }
}

function cacheKey(year: number, churchId: string | null) {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin);
  return new URL(`offline-lists/${churchId ?? 'public'}/${year}`, base).href;
}

// Only anonymous RPC results may be passed here. An administrator can see
// additional assignments even on a published date.
export async function savePublicLists(year: number, churchId: string | null, rows: ServiceRow[]) {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const key = cacheKey(year, churchId);
    const lists = rows.filter(row => row.date.startsWith(`${year}-`) && !row.isExample && row.content.publishSchedule === true);
    const cache = await window.caches.open(cacheName);
    if (!lists.length) {
      await cache.delete(key);
      return true;
    }
    const body = JSON.stringify(lists);
    const previous = await cache.match(key);
    if (previous && await previous.text() === body) return true;
    await cache.put(key, new Response(body, { headers: {
      'Content-Type': 'application/json',
      'X-CFA-Saved': String(Date.now()),
    } }));
    return true;
  } catch {
    // Storage can be unavailable or full. Keep the live calendar usable.
    return false;
  }
}

export async function publicListsReady(year: number, churchId: string | null) {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) return false;
    return Boolean(await window.caches.match(cacheKey(year, churchId), { cacheName }));
  } catch {
    return false;
  }
}

export async function readPublicLists(year: number, churchId: string | null): Promise<ServiceRow[]> {
  try {
    const response = await window.caches.match(cacheKey(year, churchId), { cacheName });
    if (!response) return [];
    const cachedAt = Number(response.headers.get('X-CFA-Saved'));
    if (!Number.isFinite(cachedAt) || cachedAt <= 0) return [];
    return snapshot.parse(await response.json())
      .filter(row => row.date.startsWith(`${year}-`) && row.content.publishSchedule)
      .map(row => ({ ...row, cachedAt }));
  } catch {
    return [];
  }
}

export async function loadServiceLists(
  year: number, churchId: string | null, isAdmin: boolean, fetchRows: () => Promise<ServiceRow[]>,
): Promise<ServiceRow[]> {
  if (typeof window === 'undefined') return fetchRows();
  if (!navigator.onLine) return readPublicLists(year, churchId);
  try {
    const rows = await fetchRows();
    if (!churchId && !isAdmin) await savePublicLists(year, null, rows);
    return rows;
  } catch (error) {
    const saved = await readPublicLists(year, churchId);
    if (saved.length || !navigator.onLine) return saved;
    throw error;
  }
}
