import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useState, type FormEvent } from 'react';
import { Building2, Copy, Plus, Trash2, Users } from 'lucide-react';
import { AdminDialog } from '@/components/AdminDialog';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { Button } from '@/components/ui/button';
import {
  cancelChurchInvitation,
  createChurch,
  createChurchInvitation,
  deleteChurchRosterEntry,
  listChurchInvitations,
  listChurchMembers,
  listChurchRoster,
  removeChurchMember,
  renameChurch,
  saveChurchRosterEntry,
} from '@/lib/tenant.functions';

export const Route = createFileRoute('/iglesias')({
  head: () => ({ meta: [
    { title: 'CFA Músicas · Iglesias' },
    { name: 'description', content: 'Administración de iglesias, equipos e invitaciones de CFA Músicas.' },
    { property: 'og:title', content: 'CFA Músicas · Iglesias' },
    { property: 'og:description', content: 'Administración de iglesias, equipos e invitaciones de CFA Músicas.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: ChurchesPage,
});

export function ChurchesPage({ inline = false }: { inline?: boolean } = {}) {
  const PageWrapper: 'div' | 'main' = inline ? 'div' : 'main';
  const auth = useAdminAuth();
  const queryClient = useQueryClient();
  const create = useServerFn(createChurch);
  const rename = useServerFn(renameChurch);
  const invite = useServerFn(createChurchInvitation);
  const getInvitations = useServerFn(listChurchInvitations);
  const getMembers = useServerFn(listChurchMembers);
  const cancelInvite = useServerFn(cancelChurchInvitation);
  const removeMember = useServerFn(removeChurchMember);
  const getRoster = useServerFn(listChurchRoster);
  const saveRoster = useServerFn(saveChurchRosterEntry);
  const deleteRoster = useServerFn(deleteChurchRosterEntry);
  const activeChurch = auth.churches.find(church => church.id === auth.activeChurchId) ?? null;
  const [churchName, setChurchName] = useState('');
  const [renameValue, setRenameValue] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'musician' | 'church_admin'>('musician');
  const [entryName, setEntryName] = useState('');
  const [entryKind, setEntryKind] = useState<'person' | 'role'>('person');
  const [inviteUrl, setInviteUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const churchId = auth.activeChurchId;
  const canManage = auth.isChurchAdmin && Boolean(churchId);
  const rosterQuery = useQuery({
    queryKey: ['church-roster', churchId],
    queryFn: () => getRoster({ data: { churchId: churchId! } }),
    enabled: auth.multiTenantReady && Boolean(churchId),
  });
  const membersQuery = useQuery({
    queryKey: ['church-members', churchId],
    queryFn: () => getMembers({ data: { churchId: churchId! } }),
    enabled: canManage,
  });
  const invitationsQuery = useQuery({
    queryKey: ['church-invitations', churchId],
    queryFn: () => getInvitations({ data: { churchId: churchId! } }),
    enabled: canManage,
  });

  async function createNewChurch(event: FormEvent) {
    event.preventDefault();
    setError(''); setNotice('');
    try {
      const { id } = await create({ data: { name: churchName } });
      setChurchName('');
      window.localStorage.setItem('cfa-active-church', id);
      await auth.refresh();
      setNotice('Iglesia creada y seleccionada.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la iglesia.');
    }
  }

  async function renameActiveChurch(event: FormEvent) {
    event.preventDefault();
    if (!churchId) return;
    setError(''); setNotice('');
    try {
      await rename({ data: { churchId, name: renameValue } });
      await auth.refresh();
      setRenameValue('');
      setNotice('Nombre de iglesia actualizado.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo actualizar la iglesia.');
    }
  }

  async function createInvite(event: FormEvent) {
    event.preventDefault();
    if (!churchId) return;
    setError(''); setNotice(''); setInviteUrl('');
    try {
      const result = await invite({ data: { churchId, email: inviteEmail, role: inviteRole } });
      const url = new URL(`${import.meta.env.BASE_URL}invitacion`, window.location.origin);
      url.searchParams.set('token', result.token);
      setInviteUrl(url.toString());
      setInviteEmail('');
      await queryClient.invalidateQueries({ queryKey: ['church-invitations', churchId] });
      setNotice(`Invitación creada. Vence el ${new Date(result.expires_at).toLocaleDateString('es')}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo crear la invitación.');
    }
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice('Enlace copiado.');
    } catch {
      setError('No se pudo copiar. Selecciona y copia el enlace manualmente.');
    }
  }

  async function addRosterEntry(event: FormEvent) {
    event.preventDefault();
    if (!churchId) return;
    setError(''); setNotice('');
    try {
      await saveRoster({ data: { churchId, kind: entryKind, name: entryName } });
      setEntryName('');
      await queryClient.invalidateQueries({ queryKey: ['church-roster', churchId] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el convocado.');
    }
  }

  if (auth.loading) return <PageWrapper className={`church-page ${inline ? 'is-inline' : ''}`}><p>Verificando sesión…</p></PageWrapper>;
  if (!auth.email) return <PageWrapper className={`church-page ${inline ? 'is-inline' : ''}`}><AdminDialog />{!inline && <Link to="/" className="account-link">Volver al calendario</Link>}</PageWrapper>;

  if (auth.musicianStatus === 'active') return <PageWrapper className="church-page"><h1>Acceso de músico</h1><p>El Owner administra tu acceso y pertenencia al equipo.</p><Link to="/">Volver al calendario</Link></PageWrapper>;

  return <PageWrapper className={`church-page ${inline ? 'is-inline' : ''}`}>
    <header className="church-page-head">
      <div><Building2 className="icon" /><div><h1>Iglesias</h1><p>Elige y administra el espacio de tu ministerio.</p></div></div>
      {!inline && <Link to="/">Volver al calendario</Link>}
    </header>

    {error && <p className="church-feedback error" role="alert">{error}</p>}
    {notice && <p className="church-feedback success" role="status">{notice}</p>}

    {!auth.multiTenantReady ? <section className="church-card">
      <h2>Falta preparar la base de datos</h2>
      <p>La gestión multi-iglesia estará disponible cuando se aplique el SQL de preparación y se publique esta versión compatible.</p>
    </section> : <>
      <section className="church-card">
        <h2>Crear un espacio</h2>
        <p>Una nueva iglesia tendrá sus propias listas, músicos y convocados.</p>
        <form className="church-form" onSubmit={event => void createNewChurch(event)}>
          <label htmlFor="new-church-name">Nombre de la iglesia</label>
          <input id="new-church-name" value={churchName} maxLength={160} onChange={event => setChurchName(event.target.value)} required />
          <Button variant="source" size="source" className="primary-btn" disabled={!churchName.trim()}><Plus className="icon" />Crear iglesia</Button>
        </form>
      </section>

      {activeChurch ? <section className="church-card">
        <div className="church-section-title"><div><h2>{activeChurch.name}</h2><p>{activeChurch.role === 'church_admin' ? 'Administrador local' : 'Músico'} · espacio activo</p></div><Users className="icon" /></div>
        {canManage && <form className="church-inline-form" onSubmit={event => void renameActiveChurch(event)}>
          <label htmlFor="rename-church">Cambiar nombre</label>
          <input id="rename-church" value={renameValue} maxLength={160} placeholder={activeChurch.name} onChange={event => setRenameValue(event.target.value)} required />
          <Button variant="source" size="source" className="today-btn" disabled={!renameValue.trim()}>Guardar</Button>
        </form>}

        {canManage && <div className="church-admin-grid">
          <section className="church-subcard">
            <h3>Invitar integrantes</h3>
            <p>El enlace es de un solo uso, vence en siete días y solo sirve para el correo invitado.</p>
            <form className="church-form" onSubmit={event => void createInvite(event)}>
              <label htmlFor="invite-email">Correo electrónico</label>
              <input id="invite-email" type="email" autoComplete="email" value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} required />
              <label htmlFor="invite-role">Permiso</label>
              <select id="invite-role" value={inviteRole} onChange={event => setInviteRole(event.target.value as 'musician' | 'church_admin')}>
                <option value="musician">Músico</option><option value="church_admin">Administrador local</option>
              </select>
              <Button variant="source" size="source" className="primary-btn"><Plus className="icon" />Crear invitación</Button>
            </form>
            {inviteUrl && <div className="church-invite-link"><input aria-label="Enlace de invitación" readOnly value={inviteUrl} /><Button variant="source" size="source" className="today-btn" onClick={() => void copyInvite()}><Copy className="icon" />Copiar</Button></div>}
            <h4>Invitaciones</h4>
            {invitationsQuery.isLoading ? <p>Cargando invitaciones…</p> : invitationsQuery.error ? <p className="form-error">{invitationsQuery.error.message}</p> : invitationsQuery.data?.length ? <ul className="church-list">
              {invitationsQuery.data.map(item => <li key={item.id}><span>{item.email} · {item.role === 'church_admin' ? 'administrador' : 'músico'} · {item.accepted_at ? 'aceptada' : `vence ${new Date(item.expires_at).toLocaleDateString('es')}`}</span>{!item.accepted_at && <Button variant="source" size="source" className="action-icon danger" aria-label={`Cancelar invitación a ${item.email}`} onClick={async () => { try { await cancelInvite({ data: { churchId, invitationId: item.id } }); await queryClient.invalidateQueries({ queryKey: ['church-invitations', churchId] }); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo cancelar la invitación.'); } }}><Trash2 className="icon" /></Button>}</li>)}
            </ul> : <p>Aún no hay invitaciones.</p>}
          </section>

          <section className="church-subcard">
            <h3>Integrantes</h3>
            {membersQuery.isLoading ? <p>Cargando integrantes…</p> : membersQuery.error ? <p className="form-error">{membersQuery.error.message}</p> : membersQuery.data?.length ? <ul className="church-list">
              {membersQuery.data.map(member => <li key={member.user_id}><span><strong>{member.display_name || member.email || 'Integrante'}</strong><small>{member.instrument || member.voice || member.role}</small></span>{member.user_id !== membersQuery.data?.find(item => item.email === auth.email)?.user_id && <Button variant="source" size="source" className="action-icon danger" aria-label={`Quitar a ${member.email}`} onClick={async () => { if (!window.confirm(`¿Quitar a ${member.email} de esta iglesia?`)) return; try { await removeMember({ data: { churchId, userId: member.user_id } }); await queryClient.invalidateQueries({ queryKey: ['church-members', churchId] }); await auth.refresh(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo quitar el integrante.'); } }}><Trash2 className="icon" /></Button>}</li>)}
            </ul> : <p>No hay integrantes registrados.</p>}
          </section>
        </div>}

        <section className="church-subcard roster-manager">
          <h3>Convocados y roles del servicio</h3>
          {canManage && <form className="church-inline-form" onSubmit={event => void addRosterEntry(event)}>
            <label htmlFor="roster-kind">Agregar</label>
            <select id="roster-kind" value={entryKind} onChange={event => setEntryKind(event.target.value as 'person' | 'role')}><option value="person">Persona</option><option value="role">Instrumento o rol</option></select>
            <input aria-label="Nombre" value={entryName} maxLength={160} onChange={event => setEntryName(event.target.value)} required />
            <Button variant="source" size="source" className="today-btn" disabled={!entryName.trim()}><Plus className="icon" />Agregar</Button>
          </form>}
          {rosterQuery.isLoading ? <p>Cargando convocados…</p> : rosterQuery.error ? <p className="form-error">{rosterQuery.error.message}</p> : <div className="church-roster-columns">
            {(['people', 'roles'] as const).map(kind => <div key={kind}><h4>{kind === 'people' ? 'Personas' : 'Roles'}</h4>{rosterQuery.data?.[kind].length ? <ul className="church-chip-list">{rosterQuery.data[kind].map(entry => <li key={entry.id}>{entry.name}{canManage && <Button variant="source" size="source" aria-label={`Quitar ${entry.name}`} onClick={async () => { try { await deleteRoster({ data: { churchId, kind: kind === 'people' ? 'person' : 'role', id: entry.id } }); await queryClient.invalidateQueries({ queryKey: ['church-roster', churchId] }); } catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo quitar el elemento.'); } }}><Trash2 className="icon" /></Button>}</li>)}</ul> : <p>Sin elementos todavía.</p>}</div>)}
          </div>}
        </section>
      </section> : <section className="church-card"><h2>Elige o crea una iglesia</h2><p>Tu cuenta todavía no tiene una membresía. Puedes crear un espacio o aceptar una invitación.</p></section>}
    </>}
  </PageWrapper>;
}
