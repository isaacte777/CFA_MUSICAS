import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConvocadosDirectory } from '@/components/ConvocadosDirectory';
import { rosterFunctionGlyph } from '@/components/roster-function-icon';
import { isMissingRosterFunctionsColumn, markRosterFunctionsCopied, planRosterFunctionCopy, readPendingRosterFunctions, readRosterFunctions, rosterFunctionKind, writeRosterFunctions } from '@/lib/roster-functions';
import { parseLibraryBackup, serializeLibraryBackup } from '@/lib/library-data';

const people = [
  { id: 'p1', name: 'Ana Vega', updatedAt: 0, functions: ['Voces', 'Teclado'] },
  { id: 'p2', name: 'Bruno Ríos', updatedAt: 0, functions: ['Batería'] },
  { id: 'p3', name: 'Camila Paz', updatedAt: 0 },
  { id: 'p4', name: 'A confirmar', updatedAt: 0 },
  { id: 'p5', name: 'Track', updatedAt: 0 },
];
const roles = [
  { id: 'r1', name: 'Teclado', updatedAt: 0 },
  { id: 'r2', name: 'Batería', updatedAt: 0 },
];
afterEach(() => { cleanup(); localStorage.clear(); });
function setup(isAdmin = true, onSave = vi.fn().mockResolvedValue(undefined)) {
  const onRemove = vi.fn().mockResolvedValue(undefined);
  render(<ConvocadosDirectory people={people} roles={roles} isAdmin={isAdmin} deviceFunctions onSave={onSave} onRemove={onRemove} />);
  return { onSave, onRemove };
}
function openEntry(name: string, action: 'Editar' | 'Eliminar') {
  const trigger = screen.getByRole('button', { name: `Acciones para ${name}` });
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
}
describe('Convocados', () => {
  it('keeps list options separate and combines a search with the selected function filter', () => {
    setup();
    const list = screen.getByRole('list', { name: 'Personas del directorio' });
    expect(list).toHaveTextContent('Ana VegaVozTeclado');
    expect(list).toHaveTextContent('Sin asignar');
    expect(list).not.toHaveTextContent('A confirmar');
    expect(screen.getByRole('region', { name: 'Opciones de lista' })).toHaveTextContent('A confirmar');
    fireEvent.click(within(screen.getByRole('group', { name: 'Filtrar personas por función' })).getByRole('button', { name: 'Voces' }));
    expect(list).not.toHaveTextContent('Bruno');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar personas' }), { target: { value: 'teclado' } });
    expect(list).toHaveTextContent('Ana Vega');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar personas' }), { target: { value: 'bateria' } });
    expect(screen.getByText('No hay coincidencias.')).toBeInTheDocument();
  });

  it('uses a distinct instrument glyph in the roster, role list and picker', () => {
    setup();
    const peopleList = screen.getByRole('list', { name: 'Personas del directorio' });
    const rolesList = screen.getByRole('list', { name: 'Roles del directorio' });
    expect(within(peopleList).getByText('Teclado').querySelector('svg')).toHaveAttribute('data-roster-glyph', 'keyboard');
    expect(within(peopleList).getByText('Batería').querySelector('svg')).toHaveAttribute('data-roster-glyph', 'drums');
    expect(within(peopleList).getByText('Voz').querySelector('svg')).toHaveAttribute('data-roster-glyph', 'voice');
    expect(within(rolesList).getByText('Teclado').closest('li')?.querySelector('svg')).toHaveAttribute('data-roster-glyph', 'keyboard');
    openEntry('Ana Vega', 'Editar');
    const picker = screen.getByRole('dialog', { name: 'Editar persona' });
    expect(within(picker).getByRole('checkbox', { name: 'Teclado' }).closest('label')?.querySelector('svg'))
      .toHaveAttribute('data-roster-glyph', 'keyboard');
  });

  it('requires an explicit action to copy functions and shows the cloud result', async () => {
    const copy = vi.fn().mockResolvedValue({ copied: 2, matched: 0, skipped: 0, failed: 0 });
    render(<ConvocadosDirectory people={people} roles={roles} isAdmin deviceFunctions={false} deviceCopyCount={2}
      onSave={vi.fn()} onRemove={vi.fn()} onCopyDevice={copy} />);
    expect(copy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar funciones' }));
    expect(screen.getByRole('dialog', { name: 'Copiar funciones de este navegador' }))
      .toHaveTextContent('No se cambian canciones, nombres ni listas.');
    expect(copy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar ahora' }));
    expect(await screen.findByRole('status')).toHaveTextContent('2 personas tienen sus funciones en la nube.');
    expect(copy).toHaveBeenCalledTimes(1);
  });

  it('puts the storage information behind a compact control without losing the warning', () => {
    setup();
    const trigger = screen.getByRole('button', { name: 'Guardado local' });
    expect(screen.queryByText(/Las funciones se guardan en este navegador/)).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Guardado local' })).toHaveTextContent(
      'Las funciones se guardan en este navegador.',
    );
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Guardado local' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Personas del directorio' })).toBeInTheDocument();
  });

  it('edits instrument and voice in one save and retains the existing row identity', async () => {
    const { onSave } = setup();
    openEntry('Ana Vega', 'Editar');
    const modal = within(screen.getByRole('dialog', { name: 'Editar persona' }));
    expect(modal.getByRole('checkbox', { name: 'Voces' })).toBeChecked();
    expect(modal.getByRole('checkbox', { name: 'Teclado' })).toBeChecked();
    fireEvent.click(modal.getByRole('checkbox', { name: 'Batería' }));
    fireEvent.click(modal.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('person', 'Ana Vega', 'p1', ['Voces', 'Batería', 'Teclado']));
  });

  it('keeps the picker open after a failed save and never deletes on menu click alone', async () => {
    const save = vi.fn().mockRejectedValue(new Error('Sin conexión'));
    const { onRemove } = setup(true, save);
    openEntry('Ana Vega', 'Editar');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    openEntry('Ana Vega', 'Eliminar');
    expect(onRemove).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole('dialog', { name: 'Eliminar del directorio' }));
    expect(dialog.getByText(/Las listas guardadas no se modifican/)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(onRemove).toHaveBeenCalledWith('person', 'p1'));
  });

  it('allows read-only filtering without rendering admin actions', () => {
    setup(false);
    expect(screen.queryByRole('button', { name: 'Agregar persona' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Acciones para Ana Vega' })).not.toBeInTheDocument();
    expect(screen.getByText('Ana Vega')).toBeInTheDocument();
  });
});

describe('Funciones de convocados', () => {
  it.each([
    ['Bajo', 'bass'], ['BAJO ELÉCTRICO', 'bass'], ['Teclado', 'keyboard'],
    ['Batería', 'drums'], ['Cajón Peruano', 'cajon'], ['Eléctrica', 'electric'],
    ['Electroacústica', 'electroacoustic'], ['Guitarra Eléctrica', 'electric'],
    ['Guitarra Acústica', 'acoustic'], ['Percusión', 'percussion'], ['Voces', 'voice'],
    ['Sonido', 'audio'], ['Multimedia', 'screen'], ['Redes', 'network'], ['Rol personalizado', 'other'],
  ])('chooses the matching glyph for %s', (label, glyph) => {
    expect(rosterFunctionGlyph(label)).toBe(glyph);
  });

  it('plans an ID-scoped copy that never overwrites existing cloud functions or deletes the device copy', () => {
    writeRosterFunctions('church-a', 'one', ['Bajo', 'Voces']);
    writeRosterFunctions('church-a', 'two', ['Teclado']);
    writeRosterFunctions('church-a', 'three', ['Voces']);
    writeRosterFunctions('church-a', 'removed', ['Voces']);
    const current = [
      { id: 'one', name: 'Ana', functions: [] },
      { id: 'two', name: 'Bruno', functions: ['Batería'] },
      { id: 'three', name: 'Camila', functions: ['voces'] },
    ];
    expect(planRosterFunctionCopy(current, readPendingRosterFunctions('church-a'))).toEqual({
      ready: [{ id: 'one', name: 'Ana', functions: ['Voces', 'Bajo'] }],
      matches: ['three'],
      conflicts: 1,
    });
    expect(planRosterFunctionCopy(current, readPendingRosterFunctions('church-b'))).toEqual({ ready: [], matches: [], conflicts: 0 });
    markRosterFunctionsCopied('church-a', ['one', 'three']);
    expect(readPendingRosterFunctions('church-a').has('one')).toBe(false);
    expect(readRosterFunctions('church-a').get('one')).toEqual(['Voces', 'Bajo']);
  });

  it('stores functions by church and ID, classifies voices and restores backups', () => {
    writeRosterFunctions('church-a', 'p1', ['Teclado', 'Voces', 'voces']);
    expect(readRosterFunctions('church-a').get('p1')).toEqual(['Voces', 'Teclado']);
    expect(readRosterFunctions('church-b').has('p1')).toBe(false);
    expect(rosterFunctionKind('Redes')).toBe('tech');
    expect(parseLibraryBackup(serializeLibraryBackup({ songs: [], people, roles })).people.find(entry => entry.id === 'p1')?.functions)
      .toEqual(['Voces', 'Teclado']);
    expect(isMissingRosterFunctionsColumn({ code: '42703', message: 'column repertoire_functions does not exist' })).toBe(true);
    expect(isMissingRosterFunctionsColumn({ code: '42501', message: 'permission denied' })).toBe(false);
  });
});
