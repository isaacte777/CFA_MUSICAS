import { z } from 'zod';
import type { Service } from './cfa-data';

const text = z.string();
export const serviceSchema = z.object({
  roles: z.array(z.object({ name: text, person: text })),
  voces: z.array(text),
  publishRoles: z.boolean().default(false),
  publishVoices: z.boolean().default(false),
  publishMusic: z.boolean().default(false),
  publishSchedule: z.boolean().default(true),
  sections: z.array(z.object({ title: text, songs: z.array(z.object({
    name: text, source: text, lead: text, note: text,
    link: z.string().default('').refine(value => {
      if (!value?.trim()) return true;
      try { return ['https:', 'http:'].includes(new URL(value).protocol); } catch { return false; }
    }, 'El enlace debe comenzar con https:// o http://'),
    lyrics: z.string().max(20000, 'La letra es demasiado larga').default(''),
  })) })),
});

export function redactUnpublishedAssignments(service: Service): Service {
  const publishSchedule = service.publishSchedule === true;
  if (!publishSchedule) {
    return {
      ...service,
      publishSchedule: false,
      publishRoles: false,
      publishVoices: false,
      publishMusic: false,
      roles: [],
      voces: [],
      sections: [],
    };
  }
  const publishRoles = service.publishRoles === true;
  const publishVoices = service.publishVoices === true;
  const publishMusic = service.publishMusic === true;
  return {
    ...service,
    publishMusic,
    roles: publishRoles ? service.roles : service.roles.map(role => ({ ...role, person: '' })),
    voces: publishVoices ? service.voces : [],
    sections: service.sections.map(section => ({
      ...section,
      songs: section.songs.map(song => ({
        ...song,
        ...(publishMusic ? {} : { name: '', source: '', note: '', link: '', lyrics: '' }),
        lead: publishVoices ? song.lead : '',
      })),
    })),
  };
}

export const serviceDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, 'Fecha inválida');
export const saveServiceSchema = z.object({
  date: serviceDateSchema, content: serviceSchema,
  originalDate: serviceDateSchema.nullable(), expectedUpdatedAt: z.string().nullable(),
});
export function requireAdminRole(isAdmin: boolean) {
  if (!isAdmin) throw new Error('Solo un administrador puede modificar las listas.');
}