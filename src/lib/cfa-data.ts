import type { SongCategory } from '@/lib/song-category';

export type Song = { name: string; source: string; lead: string; note: string; link?: string; lyrics?: string; category?: SongCategory | undefined };
/** Returns the song link only when it is a safe http(s) URL. */
export function songLink(song: Song): string | null {
  const raw = (song.link ?? "").trim();
  if (!raw) return null;
  try { const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); return u.protocol === "https:" || u.protocol === "http:" ? u.href : null; } catch { return null; }
}
/** Returns the YouTube video id of the song link, or null when the link is missing or not a YouTube video. */
export function youtubeId(song: Song): string | null {
  const href = songLink(song);
  if (!href) return null;
  const url = new URL(href), host = url.hostname.replace(/^(www\.|m\.|music\.)/, ""), parts = url.pathname.split("/");
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = parts[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") id = parts[1] === "watch" ? url.searchParams.get("v") : ["embed", "shorts", "live", "v"].includes(parts[1] ?? "") ? parts[2] : null;
  return id && /^[\w-]{6,20}$/.test(id) ? id : null;
}
export type Service = {
  roles: { name: string; person: string }[];
  voces: string[];
  sections: { title: string; songs: Song[] }[];
  publishSchedule?: boolean;
};
export function isServicePublished(service: Pick<Service, 'publishSchedule'> | undefined) {
  return service !== undefined && service.publishSchedule !== false;
}
export function unpublishedServiceMessage(service: Pick<Service, 'publishSchedule'> | undefined) {
  return isServicePublished(service) ? null : 'Sin lista todavía';
}
export const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export function dateKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
export function parseDate(key: string) { const [y=2026,m=1,d=1]=key.split("-").map(Number); return new Date(y,m-1,d); }
export function isInCurrentOrFutureMonth(serviceDate: string, currentDate = new Date()) {
  const firstDayOfCurrentMonth = dateKey(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
  return serviceDate >= firstDayOfCurrentMonth;
}
export function longDate(date: Date) { return `${DAYS[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]} ${date.getFullYear()}`; }
export function weekendDays(year: number, month: number) { return Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>new Date(year,month,i+1)).filter(d=>d.getDay()===0 || d.getDay()===6); }
export function serviceSongs(service: Service | undefined) { return service?.sections.flatMap(s=>s.songs).filter(s=>s.name) ?? []; }
export const defaults = {
  "church": "CFA ARTES CAACUPÉ",
  "defaultRoles": [
    {
      "name": "Teclado",
      "person": ""
    },
    {
      "name": "Guitarra Eléctrica",
      "person": ""
    },
    {
      "name": "Guitarra Acústica",
      "person": ""
    },
    {
      "name": "Batería",
      "person": ""
    },
    {
      "name": "Bajo",
      "person": ""
    },
    {
      "name": "Multimedia",
      "person": ""
    },
    {
      "name": "Redes",
      "person": ""
    },
    {
      "name": "Sonido",
      "person": ""
    }
  ],
  "defaultVoces": [
    "",
    "",
    ""
  ],
  "defaultSections": [
    {
      "title": "INICIO",
      "songs": []
    },
    {
      "title": "ALABANZAS",
      "songs": []
    },
    {
      "title": "ADORACIONES",
      "songs": []
    },
    {
      "title": "DIEZMOS Y OFRENDAS",
      "songs": []
    },
    {
      "title": "FINAL",
      "songs": []
    }
  ]
};
export function emptyServiceTemplate(): Service {
  return {
    roles: defaults.defaultRoles.map(({ name }) => ({ name, person: '' })),
    voces: defaults.defaultVoces.map(() => ''),
    sections: defaults.defaultSections.map(({ title }) => ({ title, songs: [] })),
    publishSchedule: false,
  };
}
// Historical example lists are no longer embedded in the public application bundle.
export const exampleServices: Record<string, Service> = {};
