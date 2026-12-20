import * as Dialog from '@radix-ui/react-dialog';
import * as Menu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { Ellipsis, Info, Pencil, Plus, Search, Trash2, Upload, Users, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { LibraryEntry } from '@/lib/library-data';
import { APP_BACK_EVENT } from '@/lib/app-back-navigation';
import { MAX_ROSTER_FUNCTIONS, VOICE_FUNCTION, rosterFold, rosterFunctionKind, rosterFunctions } from '@/lib/roster-functions';
import { RosterFunctionIcon } from './roster-function-icon';
import './convocados-directory.css';

type Kind = 'person' | 'role';
type Filter = 'all' | ReturnType<typeof rosterFunctionKind>;
type Edit = { kind: Kind; entry?: LibraryEntry; remove?: boolean };
type Props = {
  people: LibraryEntry[];
  roles: LibraryEntry[];
  isAdmin: boolean;
  loading?: boolean;
  rolesDescription?: string;
  onRetryPeople?: () => void;
  directoryError?: string;
  deviceFunctions: boolean;
  deviceCopyCount?: number;
  deviceCopyConflicts?: number;
  onCopyDevice?: () => Promise<{ copied: number; matched: number; skipped: number; failed: number }>;
  onSave: (kind: Kind, name: string, id?: string, functions?: string[]) => Promise<void>;
  onRemove: (kind: Kind, id: string) => Promise<void>;
};

const filters: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todos' }, { value: 'voice', label: 'Voces' },
  { value: 'instrument', label: 'Instrumentos' }, { value: 'tech', label: 'Técnica' },
];
const optionNames = new Set(['a confirmar', 'confirmar', 'por confirmar', 'track']);
const sortNames = (a: LibraryEntry, b: LibraryEntry) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

export function ConvocadosDirectory({
  people, roles, isAdmin, loading, rolesDescription, directoryError, onRetryPeople, deviceFunctions, deviceCopyCount = 0, deviceCopyConflicts = 0,
  onCopyDevice, onSave, onRemove,
}: Props) {
  const [pane, setPane] = useState<Kind>('person');
  const [personQuery, setPersonQuery] = useState('');
  const [roleQuery, setRoleQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copyOpen, setCopyOpen] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copyError, setCopyError] = useState('');
  const origin = useRef<HTMLButtonElement | null>(null);
  const peopleSearch = useRef<HTMLInputElement | null>(null);
  const rolesSearch = useRef<HTMLInputElement | null>(null);
  const peopleList = useRef<HTMLDivElement | null>(null);
  const rolesList = useRef<HTMLDivElement | null>(null);
  const dialogTitle = useRef<HTMLHeadingElement | null>(null);
  const options = people.filter(entry => optionNames.has(rosterFold(entry.name))).sort(sortNames);
  const members = people.filter(entry => !optionNames.has(rosterFold(entry.name))).sort(sortNames);
  const visiblePeople = members.filter(entry => {
    const functions = entry.functions ?? [];
    return (filter === 'all' || functions.some(item => rosterFunctionKind(item) === filter)) &&
      rosterFold([entry.name, ...functions].join(' ')).includes(rosterFold(personQuery));
  });
  const visibleRoles = [...roles].sort(sortNames).filter(entry => rosterFold(entry.name).includes(rosterFold(roleQuery)));
  const countBy = (category: Filter) =>
    members.filter(entry => entry.functions?.some(label => rosterFunctionKind(label) === category)).length;
  // The limit applies to selections, not the full list of roles in the picker.
  const functionChoices = [...new Map([...selected, ...roles.map(entry => entry.name), VOICE_FUNCTION]
    .map(label => [rosterFold(label), label])).values()].sort((a, b) =>
    Number(rosterFunctionKind(b) === 'voice') - Number(rosterFunctionKind(a) === 'voice') || a.localeCompare(b, 'es')
  );
  const editingOption = edit?.kind === 'person' && optionNames.has(rosterFold(name));

  useEffect(() => {
    if (peopleList.current) peopleList.current.scrollTop = 0;
  }, [personQuery, filter]);
  useEffect(() => {
    if (rolesList.current) rolesList.current.scrollTop = 0;
  }, [roleQuery]);

  useEffect(() => {
    if (!edit) return;
    function back(event: Event) {
      if (event.defaultPrevented) return;
      event.preventDefault();
      if (!saving) setEdit(null);
    }
    window.addEventListener(APP_BACK_EVENT, back, true);
    return () => window.removeEventListener(APP_BACK_EVENT, back, true);
  }, [edit, saving]);

  function open(next: Edit, trigger: HTMLButtonElement | null) {
    origin.current = trigger;
    setName(next.entry?.name ?? '');
    setSelected(next.entry?.functions ?? []);
    setError('');
    setNotice('');
    setEdit(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit || saving || !name.trim()) return;
    setSaving(true);
    setError('');
    try {
      if (edit.remove && edit.entry) {
        await onRemove(edit.kind, edit.entry.id);
        setNotice('Registro eliminado del directorio.');
      } else {
        await onSave(edit.kind, name.trim(), edit.entry?.id, edit.kind === 'person' && !editingOption ? rosterFunctions(selected) : undefined);
        if (edit.kind === 'person') { setPersonQuery(''); setFilter('all'); }
        else setRoleQuery('');
        setNotice('Cambios guardados.');
      }
      setEdit(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el cambio.');
    } finally { setSaving(false); }
  }

  async function copyDevice() {
    if (!onCopyDevice || copying) return;
    setCopying(true);
    setCopyError('');
    setNotice('');
    try {
      const result = await onCopyDevice();
      const complete = result.copied + result.matched;
      if (complete) setNotice(complete === 1 ? 'Una persona tiene sus funciones en la nube.' : `${complete} personas tienen sus funciones en la nube.`);
      if (result.skipped || result.failed) {
        const details = [];
        if (result.skipped) details.push(`${result.skipped} con cambios distintos o ya no disponibles; no se sobrescribieron.`);
        if (result.failed) details.push(`${result.failed} sin copiar; podés reintentar.`);
        setCopyError(details.join(' '));
      } else setCopyOpen(false);
    } catch (cause) {
      setCopyError(cause instanceof Error ? cause.message : 'No se pudieron copiar las funciones.');
    } finally { setCopying(false); }
  }

  function actions(kind: Kind, entry: LibraryEntry) {
    return isAdmin && <Menu.Root modal={false}>
      <Menu.Trigger className="cfa-roster-more" aria-label={`Acciones para ${entry.name}`} onFocus={event => { origin.current = event.currentTarget; }}><Ellipsis aria-hidden="true" /></Menu.Trigger>
      <Menu.Portal><Menu.Content className="rep-catalog-row-menu cfa-roster-menu" align="end" sideOffset={6} collisionPadding={10}>
        <Menu.Item className="rep-catalog-row-menu-item" onSelect={() => open({ kind, entry }, origin.current)}>
          <Pencil aria-hidden="true" />Editar
        </Menu.Item>
        <Menu.Item className="rep-catalog-row-menu-item cfa-roster-danger" onSelect={() => open({ kind, entry, remove: true }, origin.current)}>
          <Trash2 aria-hidden="true" />Eliminar
        </Menu.Item>
      </Menu.Content></Menu.Portal>
    </Menu.Root>;
  }

  function card(kind: Kind, title: string, description: string, total: number, content: ReactNode) {
    const person = kind === 'person';
    const query = person ? personQuery : roleQuery;
    const items = person ? visiblePeople : visibleRoles;
    return <section className="cfa-roster-card" data-active={pane === kind} aria-labelledby={`cfa-roster-${kind}`}>
      <header><div><h3 id={`cfa-roster-${kind}`}>{title}</h3><p>{description}</p></div><span className="cfa-roster-count">{total}</span></header>
      <div className="cfa-roster-tools">
        <div className="cfa-roster-search"><Search aria-hidden="true" /><input ref={person ? peopleSearch : rolesSearch} type="search"
          value={query} onChange={event => (person ? setPersonQuery : setRoleQuery)(event.target.value)}
          placeholder={person ? 'Nombre o instrumento…' : 'Buscar roles…'} aria-label={person ? 'Buscar personas' : 'Buscar roles'} /></div>
        {isAdmin && <button type="button" className="cfa-roster-primary" disabled={loading} aria-label={person ? 'Agregar persona' : 'Agregar rol'}
          onClick={event => open({ kind }, event.currentTarget)}><Plus aria-hidden="true" /> <span>Agregar</span></button>}
      </div>
      {person && <div className="cfa-roster-filters" role="group" aria-label="Filtrar personas por función">
        {filters.map(item => <button type="button" key={item.value} aria-pressed={filter === item.value} onClick={() => setFilter(item.value)}>{item.label}</button>)}
      </div>}
      <div className="cfa-roster-entries" ref={person ? peopleList : rolesList}
        tabIndex={items.length ? 0 : undefined} role={items.length ? 'region' : undefined}
        aria-label={items.length ? (person ? 'Personas desplazables' : 'Roles desplazables') : undefined}>
        {person && directoryError && !total ? <div className="cfa-roster-empty"><p role="alert">{directoryError}</p>
          {onRetryPeople && <button type="button" className="cfa-roster-secondary" onClick={onRetryPeople}>Reintentar</button>}</div>
          : loading && !total ? <p className="cfa-roster-empty">Cargando…</p> : items.length
          ? <ul aria-label={person ? 'Personas del directorio' : 'Roles del directorio'}>{content}</ul>
          : <p className="cfa-roster-empty">{query || person && filter !== 'all' ? 'No hay coincidencias.' : person ? 'Sin nombres todavía.' : 'Sin roles todavía.'}</p>}
      </div>
      {(query || person && filter !== 'all' || items.length > 10) && <p className="cfa-roster-hint" role="status">
        {items.length} de {total}{items.length > 10 && ' · Desplazá la lista para ver más'}
      </p>}
    </section>;
  }

  return <div className="cfa-roster">
    <header className="cfa-roster-header">
      <div className="cfa-roster-heading">
        <span className="cfa-roster-heading-icon"><Users aria-hidden="true" /></span><h2>Convocados</h2>
      </div>
      <dl className="cfa-roster-stats" aria-label="Resumen de convocados">
        <div><dt>Personas</dt><dd>{members.length}</dd></div>
        <div><dt>Voces</dt><dd>{countBy('voice')}</dd></div>
        <div><dt>Instrumentistas</dt><dd>{countBy('instrument')}</dd></div>
      </dl>
      {deviceFunctions && isAdmin && <Popover.Root>
        <Popover.Trigger type="button" className="cfa-roster-storage-trigger">
          <Info aria-hidden="true" /> <span>Guardado local</span>
        </Popover.Trigger>
        <Popover.Portal><Popover.Content className="cfa-roster-storage-popover" align="end" sideOffset={6}
          collisionPadding={12} aria-label="Guardado local">
          <strong>Guardado en este navegador</strong>
          <p>Las funciones se guardan en este navegador. Los nombres y roles de la iglesia siguen compartidos.</p>
        </Popover.Content></Popover.Portal>
      </Popover.Root>}
      {isAdmin && !deviceFunctions && onCopyDevice && (deviceCopyCount > 0 || deviceCopyConflicts > 0 || copying || copyOpen) && <Popover.Root
        open={copyOpen} onOpenChange={open => { if (!copying) setCopyOpen(open); }}>
        <Popover.Trigger type="button" className="cfa-roster-storage-trigger">
          <Upload aria-hidden="true" /> <span>Copiar funciones</span>
        </Popover.Trigger>
        <Popover.Portal><Popover.Content className="cfa-roster-storage-popover" align="end" sideOffset={6}
          collisionPadding={12} aria-label="Copiar funciones de este navegador">
          <strong>Pasar funciones al guardado compartido</strong>
          <p>{deviceCopyCount} {deviceCopyCount === 1 ? 'persona con funciones guardadas' : 'personas con funciones guardadas'} en este navegador.
            Solo se completan registros sin funciones en la nube. No se cambian canciones, nombres ni listas.</p>
          {deviceCopyConflicts > 0 && <p>{deviceCopyConflicts} con funciones distintas en la nube se conservan sin cambios.</p>}
          {copyError && <p className="cfa-roster-copy-error" role="alert">{copyError}</p>}
          {deviceCopyCount > 0 && <button type="button" className="cfa-roster-primary cfa-roster-copy-button" onClick={() => void copyDevice()}
            disabled={copying}>{copying ? 'Copiando…' : 'Copiar ahora'}</button>}
        </Popover.Content></Popover.Portal>
      </Popover.Root>}
    </header>
    <div className="cfa-roster-mobile-tabs" role="group" aria-label="Mostrar en Convocados">
      <button type="button" aria-pressed={pane === 'person'} onClick={() => setPane('person')}>Personas <span>{members.length}</span></button>
      <button type="button" aria-pressed={pane === 'role'} onClick={() => setPane('role')}>Roles <span>{roles.length}</span></button>
    </div>
    <div className="cfa-roster-grid">
      {card('person', 'Personas', 'Buscá por nombre o instrumento', members.length, visiblePeople.map(entry => {
        const initials = entry.name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('es');
        return <li key={entry.id} className="cfa-roster-item cfa-roster-person">
          <span className="cfa-roster-avatar" aria-hidden="true">{initials}</span>
          <div className="cfa-roster-ident"><strong>{entry.name}</strong>
            <div className="cfa-roster-tags">{entry.functions?.length ? entry.functions.map(label => {
              const kind = rosterFunctionKind(label);
              return <span className="cfa-roster-tag" data-kind={kind} key={label}><RosterFunctionIcon label={label} />{label === VOICE_FUNCTION ? 'Voz' : label}</span>;
            }) : <span className="cfa-roster-unassigned">Sin asignar</span>}</div>
          </div>{actions('person', entry)}
        </li>;
      }))}
      {card('role', 'Roles e instrumentos', rolesDescription ?? 'Funciones disponibles para preparar una lista', roles.length, visibleRoles.map(entry =>
        <li key={entry.id} className="cfa-roster-item"><span className="cfa-roster-role-icon" data-kind={rosterFunctionKind(entry.name)}><RosterFunctionIcon label={entry.name} /></span>
          <div className="cfa-roster-ident"><strong>{entry.name}</strong></div>{actions('role', entry)}
        </li>
      ))}
    </div>
    {options.length > 0 && <section className="cfa-roster-options" aria-labelledby="roster-options-title">
      <div><h3 id="roster-options-title">Opciones de lista</h3><p>Siguen disponibles como sugerencias al preparar una lista.</p></div>
      <ul>{options.map(entry => <li key={entry.id} className="cfa-roster-item">{entry.name}{actions('person', entry)}</li>)}</ul>
    </section>}
    {notice && <p className="cfa-roster-note" role="status">{notice}</p>}
    <Dialog.Root open={Boolean(edit) && isAdmin} onOpenChange={open => { if (!open && !saving) setEdit(null); }}>
      <Dialog.Portal><Dialog.Overlay className="cfa-roster-overlay" />
        {edit && <Dialog.Content className="cfa-roster-dialog" onPointerDownOutside={event => event.preventDefault()}
          onEscapeKeyDown={event => { if (saving) event.preventDefault(); }}
          onOpenAutoFocus={event => { event.preventDefault(); dialogTitle.current?.focus(); }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            if (origin.current?.isConnected) origin.current.focus({ preventScroll: true });
            else (edit.kind === 'person' ? peopleSearch : rolesSearch).current?.focus({ preventScroll: true });
          }}>
          <form onSubmit={event => void submit(event)}>
            <header><div><Dialog.Title asChild><h2 ref={dialogTitle} tabIndex={-1}>{edit.remove ? 'Eliminar del directorio' : `${edit.entry ? 'Editar' : 'Agregar'} ${edit.kind === 'person' ? 'persona' : 'rol'}`}</h2></Dialog.Title>
              <Dialog.Description>{edit.remove ? `Se quitará «${edit.entry?.name}» del directorio. Las listas guardadas no se modifican.` :
                edit.kind === 'person' ? 'Elegí todas las funciones que correspondan.' : 'El nombre aparecerá en las sugerencias al preparar una lista.'}</Dialog.Description></div>
              <Dialog.Close aria-label="Cerrar" type="button" disabled={saving} className="cfa-roster-more"><X aria-hidden="true" /></Dialog.Close></header>
            {!edit.remove && <div className="cfa-roster-dialog-body">
              <label className="cfa-roster-name">Nombre<input required value={name} maxLength={160} onChange={event => setName(event.target.value)} disabled={saving} /></label>
              {edit.kind === 'person' && !editingOption && <fieldset><legend>Voz e instrumentos</legend>
                <div className="cfa-roster-field-options">
                  {functionChoices.map(label => {
                    const checked = selected.some(item => rosterFold(item) === rosterFold(label));
                    return <label key={label}><input type="checkbox" checked={checked} disabled={saving || !checked && selected.length >= MAX_ROSTER_FUNCTIONS}
                      onChange={event => setSelected(current => event.target.checked ? [...current, label] : current.filter(item => rosterFold(item) !== rosterFold(label)))} />
                      <RosterFunctionIcon label={label} /><span>{label}</span></label>;
                  })}
                </div>
                {deviceFunctions && <p className="cfa-roster-field-note">Estas funciones se guardan solo en este navegador.</p>}
              </fieldset>}
            </div>}
            {error && <p className="cfa-roster-dialog-error" role="alert">{error}</p>}
            <footer><Dialog.Close className="cfa-roster-secondary" type="button" disabled={saving}>Cancelar</Dialog.Close>
              <button className={`cfa-roster-primary${edit.remove ? ' is-danger' : ''}`} type="submit" disabled={saving || !name.trim()}>
                {saving ? 'Guardando…' : edit.remove ? 'Eliminar' : 'Guardar'}
              </button></footer>
          </form>
        </Dialog.Content>}
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
