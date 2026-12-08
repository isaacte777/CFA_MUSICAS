import { describe, expect, it } from 'vitest';
import { emptyServiceTemplate, isServicePublished, unpublishedServiceMessage } from '@/lib/cfa-data';
import { redactUnpublishedAssignments, requireAdminRole, saveServiceSchema, serviceSchema, serviceDateSchema } from '@/lib/service-validation';
describe('Administrator list rules', () => {
  it('creates an empty planilla template for unpublished dates', () => {
    const template = emptyServiceTemplate();
    expect(template.roles[0]).toEqual({ name: 'Teclado', person: '' });
    expect(template.voces).toEqual(['', '', '']);
    expect(template.sections.map(section => [section.title, section.songs.length])).toEqual([
      ['INICIO', 0],
      ['ALABANZAS', 0],
      ['ADORACIONES', 0],
      ['DIEZMOS Y OFRENDAS', 0],
      ['FINAL', 0],
    ]);
  });
  it('rejects changes without administrator permission', () => {
    expect(() => requireAdminRole(false)).toThrow('Solo un administrador');
    expect(() => requireAdminRole(true)).not.toThrow();
  });
  it('allows adding, changing, removing and reordering every list field', () => {
    const list = { roles: [{ name: 'Sonido', person: 'Ana' }], voces: ['María'], sections: [{ title: 'FINAL', songs: [{ name: 'Nueva canción', source: 'CFA', lead: 'María', note: 'En Sol', link: 'https://youtube.com/watch?v=123', lyrics: 'Primera línea' }] }] };
    expect(serviceSchema.parse(list)).toMatchObject({ ...list, publishSchedule: true });
    expect(serviceSchema.parse({ roles: [], voces: [], sections: [] })).toMatchObject({
      roles: [],
      voces: [],
      publishSchedule: true,
      sections: [],
    });
  });
  it('uses only the whole-schedule publication flag and ignores legacy category flags', () => {
    const service = serviceSchema.parse({
      roles: [{ name: 'Guitarra', person: 'Ana' }],
      voces: ['María'],
      publishRoles: false,
      publishVoices: false,
      publishMusic: false,
      sections: [{ title: 'Alabanzas', songs: [{ name: 'Canción', source: '', lead: 'María', note: '' }] }],
    });
    expect(service.publishSchedule).toBe(true);
    expect(redactUnpublishedAssignments(service)).toMatchObject({
      roles: [{ name: 'Guitarra', person: 'Ana' }],
      voces: ['María'],
      sections: [{ title: 'Alabanzas', songs: [{ name: 'Canción', source: '', lead: 'María' }] }],
    });
    expect(service).not.toHaveProperty('publishRoles');
    expect(service).not.toHaveProperty('publishVoices');
    expect(service).not.toHaveProperty('publishMusic');
  });
  it('hides an unpublished draft from public service data', () => {
    const draft = serviceSchema.parse({
      roles: [{ name: 'Guitarra', person: 'Ana' }],
      voces: ['María'],
      publishSchedule: false,
      sections: [{ title: 'Alabanzas', songs: [{ name: 'Canción', source: 'CFA', lead: 'María', note: 'En Sol' }] }],
    });
    expect(redactUnpublishedAssignments(draft)).toMatchObject({
      publishSchedule: false,
      roles: [],
      voces: [],
      sections: [],
    });
  });
  it('shows a published indicator only for existing schedules enabled for users', () => {
    expect(isServicePublished(undefined)).toBe(false);
    expect(isServicePublished({ publishSchedule: false })).toBe(false);
    expect(isServicePublished({ publishSchedule: true })).toBe(true);
    expect(isServicePublished({})).toBe(true);
  });
  it('shows the waiting message only when a public schedule is not available', () => {
    expect(unpublishedServiceMessage(undefined)).toBe('Sin lista todavía');
    expect(unpublishedServiceMessage({ publishSchedule: false })).toBe('Sin lista todavía');
    expect(unpublishedServiceMessage({ publishSchedule: true })).toBeNull();
  });
  it('allows creating a list and moving an existing list with its saved version', () => {
    const content = { roles: [], voces: [], sections: [] };
    expect(saveServiceSchema.parse({ date: '2026-12-06', content, originalDate: null, expectedUpdatedAt: null }).date).toBe('2026-12-06');
    expect(saveServiceSchema.parse({ date: '2026-12-07', content, originalDate: '2026-12-06', expectedUpdatedAt: '2026-11-30T20:00:00Z' }).originalDate).toBe('2026-12-06');
  });
  it('rejects invalid calendar dates and unsafe song links', () => {
    expect(serviceDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(serviceSchema.safeParse({ roles: [], voces: [], sections: [{ title: '', songs: [{ name: '', source: '', lead: '', note: '', link: 'javascript:alert(1)' }] }] }).success).toBe(false);
  });
});