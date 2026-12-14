import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadServiceLists, readPublicLists, savePublicLists } from '@/lib/offline-services';

const list = {
  date: '2026-12-20',
  updatedAt: '2026-12-14T12:00:00Z',
  isExample: false,
  content: {
    publishSchedule: true, roles: [{ name: 'Bajo', person: 'Músico' }], voces: ['Voz'],
    sections: [{ title: 'Inicio', songs: [{
      name: 'Canción', source: 'Grupo', lead: 'Voz', note: 'Sol', lyrics: 'Letra', link: 'https://youtu.be/abc123def45',
    }] }],
  },
};

describe('Copias públicas del calendario', () => {
  const entries = new Map<string, Response>();
  beforeEach(() => {
    const match = async (key: string) => entries.get(key)?.clone();
    vi.stubGlobal('caches', {
      match,
      open: async () => ({
        match,
        put: async (key: string, response: Response) => entries.set(key, response),
        delete: async (key: string) => entries.delete(key),
      }),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    entries.clear();
  });

  it('recupera las letras sin red y descarta ejemplos y borradores', async () => {
    await loadServiceLists(2026, null, false, async () => [
      list, { ...list, isExample: true }, { ...list, content: { ...list.content, publishSchedule: false } },
    ]);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const remote = vi.fn();
    const saved = await loadServiceLists(2026, null, false, remote);
    expect(remote).not.toHaveBeenCalled();
    expect(saved).toEqual([{ ...list, cachedAt: expect.any(Number) }]);
    expect(await loadServiceLists(2027, null, false, remote)).toEqual([]);
  });

  it('separa iglesias y nunca persiste una respuesta de administrador', async () => {
    await savePublicLists(2026, 'a', [list]);
    await loadServiceLists(2026, 'a', true, async () => [{ ...list, content: { ...list.content, voces: ['Privado'] } }]);
    await loadServiceLists(2026, null, true, async () => [list]);
    expect((await readPublicLists(2026, 'a'))[0]?.content).toEqual(list.content);
    expect(await readPublicLists(2026, 'b')).toEqual([]);
    expect(await readPublicLists(2026, null)).toEqual([]);
  });

  it('conserva la última copia ante un fallo y la reemplaza al sincronizar las bajas', async () => {
    await savePublicLists(2026, null, [list]);
    const fallback = await loadServiceLists(2026, null, false, async () => { throw new TypeError('Sin red'); });
    expect(fallback[0]?.cachedAt).toBeTruthy();
    await loadServiceLists(2026, null, false, async () => []);
    expect(await readPublicLists(2026, null)).toEqual([]);
  });

  it('tolera datos dañados y almacenamiento bloqueado', async () => {
    await savePublicLists(2026, null, [list]);
    for (const key of entries.keys()) entries.set(key, new Response('{', { headers: { 'X-CFA-Saved': '123' } }));
    expect(await readPublicLists(2026, null)).toEqual([]);
    vi.stubGlobal('caches', undefined);
    expect(await loadServiceLists(2026, null, false, async () => [list])).toEqual([list]);
  });
});
