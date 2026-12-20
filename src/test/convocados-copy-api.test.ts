import { beforeEach, expect, it, vi } from 'vitest';
const stubs = vi.hoisted(() => ({ from: vi.fn(), update: vi.fn(), eq: vi.fn(), filter: vi.fn(), select: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: stubs.from } }));
import { saveChurchRosterEntry } from '../../gh-pages/shims/tenant.browser';

const church = '4e121135-da1d-4bcd-9921-ac0c098a98c7';
const person = '86212025-7376-408b-891a-43c74efaa2b7';
const request = { churchId: church, id: person, name: 'Nombre existente', kind: 'person', functions: ['Teclado', 'Voces'], copyLocalFunctions: true };

beforeEach(() => {
  vi.resetAllMocks();
  stubs.from.mockReturnValue(stubs);
  stubs.update.mockReturnValue(stubs);
  stubs.eq.mockReturnValue(stubs);
  stubs.filter.mockReturnValue(stubs);
});

it('writes only the new functions to the requested church/person if the field is still empty', async () => {
  stubs.select.mockResolvedValue({ data: [{ id: person }], error: null });
  expect(await saveChurchRosterEntry({ data: request })).toEqual({ id: person });
  expect(stubs.from).toHaveBeenCalledExactlyOnceWith('church_roster_people');
  expect(stubs.update).toHaveBeenCalledExactlyOnceWith({ repertoire_functions: ['Voces', 'Teclado'] });
  expect(stubs.eq.mock.calls).toEqual([['church_id', church], ['id', person]]);
  expect(stubs.filter).toHaveBeenCalledExactlyOnceWith('repertoire_functions', 'eq', '{}');
});

it('does not retry with an overwrite when a different device assigned functions first', async () => {
  stubs.select.mockResolvedValue({ data: [], error: null });
  expect(await saveChurchRosterEntry({ data: request })).toEqual({ id: undefined });
  expect(stubs.update).toHaveBeenCalledTimes(1);
});

it('rejects a copy with no functions before trying to write', async () => {
  await expect(saveChurchRosterEntry({ data: { ...request, functions: [] } })).rejects.toThrow('no contiene funciones');
  expect(stubs.from).not.toHaveBeenCalled();
});
