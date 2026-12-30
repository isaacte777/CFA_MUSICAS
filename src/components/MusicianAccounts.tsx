import { useEffect, useRef, useState, type FormEvent } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Laptop, Copy, Eye, EyeOff, KeyRound, Link2, PauseCircle, PlayCircle, Plus, RefreshCw, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from './AdminAuthProvider';
import { makeMusicianPassword, manageMusicians, validMusicianPassword, type MusicianAccount, type RosterAccessPerson } from '@/lib/musician-access';
import './musician-accounts.css';
import { MusicianDevices } from './MusicianDevices';
import { MusicianActivity } from './MusicianActivity';

type Issued = {password:string;name:string};
type AccessAction = 'suspend'|'restore'|'revoke'|'delete';
const marker=(name:string)=>['a confirmar','confirmar','por confirmar','track'].includes(name.trim().toLowerCase());
const labels: Record<MusicianAccount['status'],string> = {active:'Activo', suspended:'Suspendido', revoked:'Revocado'};
export function MusicianAccounts() {
  const auth = useAdminAuth();
  const queryClient = useQueryClient();
  const [section,setSection]=useState('access');
  const [creating,setCreating] = useState(false);
  const [rosterPerson,setRosterPerson]=useState<RosterAccessPerson|null>(null);
  const [linkPerson,setLinkPerson]=useState<RosterAccessPerson|null>(null);
  const [linkAccount,setLinkAccount]=useState('');
  const [name,setName] = useState('');
  const [password,setPassword] = useState('');
  const [passwordShown,setPasswordShown] = useState(false);
  const [issued,setIssued] = useState<Issued|null>(null);
  const [resetAccount,setResetAccount] = useState<MusicianAccount|null>(null);
  const [newPassword,setNewPassword] = useState('');
  const [newPasswordShown,setNewPasswordShown] = useState(false);
  const [confirm,setConfirm] = useState<{account:MusicianAccount;action:AccessAction}|null>(null);
  const [busy,setBusy] = useState(false);
  const [confirmError,setConfirmError]=useState('');
  const [statusResult,setStatusResult]=useState('');
  const mutationLock=useRef(false);
  const confirmationTrigger=useRef<HTMLElement|null>(null);
  useEffect(()=>{if(!statusResult)return;const timeout=window.setTimeout(()=>setStatusResult(''),4500);return()=>window.clearTimeout(timeout);},[statusResult]);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [search,setSearch] = useState('');
  const query = useQuery({queryKey:['owner-musician-accounts',auth.activeChurchId], queryFn: async () => manageMusicians({action:'list',...(auth.activeChurchId?{churchId:auth.activeChurchId}:{})}), enabled:auth.isSuperAdmin,refetchOnMount:'always',refetchInterval:15000});
  const refresh = () => queryClient.invalidateQueries({queryKey:['owner-musician-accounts']});
  async function run(action: () => Promise<void>) {
    setError('');setNotice('');setBusy(true);
    try { await action(); } catch (cause) {setError(cause instanceof Error ? cause.message : 'No se pudo guardar.');}
    finally {setBusy(false);}
  }
  async function create(event:FormEvent) {
    event.preventDefault();
    if (!name.trim() || !validMusicianPassword(password)) {
      setError('Ingresá un nombre y una contraseña de 4 a 64 caracteres.');return;
    }
    await run(async () => {
      const credentials = {name:name.trim(),password};
      await manageMusicians({action:'create',name:credentials.name,code:password,...(rosterPerson?{rosterPersonId:rosterPerson.id}:auth.activeChurchId?{churchId:auth.activeChurchId}:{})});
      setIssued(credentials);setCreating(false);setRosterPerson(null);setName('');setPassword('');await refresh();
      setNotice('Acceso creado. Compartí las credenciales de forma privada.');
    });
  }
  function openConfirmation(account:MusicianAccount,action:AccessAction){
    if(busy||mutationLock.current)return;
    confirmationTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setConfirmError('');setConfirm({account,action});setCreating(false);setResetAccount(null);setLinkPerson(null);setIssued(null);
  }
  async function changeStatus() {
    if(!confirm||busy||mutationLock.current)return;
    const {account,action}=confirm;
    mutationLock.current=true;setBusy(true);setConfirmError('');setError('');setNotice('');
    try{
      const result=await manageMusicians({action,userId:account.user_id});
      // Confirmed result updates the visible list immediately; then refetch the
      // server's authoritative accounts, devices, and activity summaries.
      queryClient.setQueriesData<{accounts?:MusicianAccount[];roster?:RosterAccessPerson[];churchId?:string}>({queryKey:['owner-musician-accounts']},old=>old?{
        ...old,accounts:(old.accounts??[]).flatMap(a=>a.user_id!==account.user_id?[a]:
          action==='delete'?[]:[{...a,status:action==='revoke'?'revoked':action==='suspend'?'suspended':'active'}])
      }:old);
      setConfirm(null);
      setStatusResult(result.warning||(action==='delete'?'Registro y contraseña eliminados.':action==='suspend'?'Acceso suspendido.':action==='restore'?'Acceso reactivado.':'Acceso revocado definitivamente.'));
      await Promise.all([refresh(),queryClient.invalidateQueries({queryKey:['owner-musician-devices']}),queryClient.invalidateQueries({queryKey:['owner-musician-activity']})]);
    }catch(cause){setConfirmError(cause instanceof Error?cause.message:'No se pudo completar la operación. Intentá nuevamente.');}
    finally{mutationLock.current=false;setBusy(false);}
  }
  async function renew(event:FormEvent) {
    event.preventDefault();if (!resetAccount || !validMusicianPassword(newPassword)) {setError('Ingresá una contraseña de 4 a 64 caracteres.');return;}
    await run(async () => {
      await manageMusicians({action:'password',userId:resetAccount.user_id,code:newPassword});
      setIssued({name:resetAccount.display_name,password:newPassword});setResetAccount(null);setNewPassword('');
      setNotice('Contraseña actualizada. Compartí la nueva de forma privada.');
    });
  }
  async function linkExisting(event:FormEvent){
    event.preventDefault();if(!linkPerson||!linkAccount)return;
    await run(async()=>{await manageMusicians({action:'link',userId:linkAccount,rosterPersonId:linkPerson.id});setLinkPerson(null);setLinkAccount('');await refresh();setNotice('Cuenta existente vinculada a Convocados. La contraseña y dispositivos no cambiaron.');});
  }
  function openCreate(person:RosterAccessPerson|null=null){
    setCreating(true);setRosterPerson(person);setName(person?.name??'');setPasswordShown(false);setPassword(person?'':makeMusicianPassword());setIssued(null);setResetAccount(null);setConfirm(null);setLinkPerson(null);setError('');
    requestAnimationFrame(()=>document.querySelector('[aria-label="Crear acceso de músico"]')?.scrollIntoView?.({block:'nearest',behavior:'smooth'}));
  }
  if (!auth.isSuperAdmin) return null;
  const all = query.data?.accounts ?? [];
  const churchId=query.data?.churchId??auth.activeChurchId;
  const scoped=all.filter(a=>!churchId||a.church_id===churchId);
  const roster = query.data?.roster??[];
  const linked=new Map(scoped.filter(a=>a.roster_person_id).map(a=>[a.roster_person_id,a]));
  const independent=scoped.filter(a=>!a.roster_person_id||!roster.some(p=>p.id===a.roster_person_id));
  const linkable=scoped.filter(a=>!a.roster_person_id);
  const rows:[RosterAccessPerson|null,MusicianAccount|null][]=[...roster.map(person=>[person,linked.get(person.id)??null] as [RosterAccessPerson,MusicianAccount|null]),...independent.map(account=>[null,account] as [null,MusicianAccount])];
  const filtered=rows.filter(([person,account])=>[person?.name??account?.display_name,account?labels[account.status]:marker(person?.name??'')?'Marcador':'Sin acceso',...(person?.repertoire_functions??[])].join(' ').toLowerCase().includes(search.toLowerCase()));
  const without=roster.filter(p=>!marker(p.name)&&!linked.has(p.id)).length;
  return <section className="musician-accounts" aria-labelledby="musician-accounts-title">
    <header className="musicians-head">
      <div className="musicians-title"><span className="musicians-mark"><Users size={24}/></span><div><h1 id="musician-accounts-title">Acceso de músicos</h1><p>Asigná contraseñas y administrá los accesos de Convocados.</p></div></div>

    </header>
    <Tabs.Root value={section} onValueChange={setSection} className="musician-sections">
      <div className="musician-section-toolbar">
      <Tabs.List className="musician-section-tabs" aria-label="Secciones de acceso de músicos">
        <Tabs.Trigger className="musician-section-tab" value="access"><KeyRound size={17} aria-hidden="true"/>Accesos</Tabs.Trigger>
        <Tabs.Trigger className="musician-section-tab" value="devices"><Laptop size={17} aria-hidden="true"/>Dispositivos</Tabs.Trigger>
        <Tabs.Trigger className="musician-section-tab" value="activity"><Activity size={17} aria-hidden="true"/>Actividad</Tabs.Trigger>
      </Tabs.List>
      {section==='access'&&<Button variant="source" size="source" aria-label="Nuevo músico" className="primary-btn musician-section-new" onClick={() => openCreate()}><Plus size={18}/><span>Nuevo músico</span></Button>}
      </div>
      <Tabs.Content value="access" forceMount className="musician-section-panel">

    <div className="musicians-summary"><div><strong>{roster.filter(p=>!marker(p.name)).length}</strong><span>Convocados</span></div><div><strong>{without}</strong><span>Sin acceso</span></div><div><strong>{scoped.filter(a=>a.status==='active').length}</strong><span>Activos</span></div><div><strong>{scoped.filter(a=>a.status==='suspended').length}</strong><span>Suspendidos</span></div></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="musician-notice" role="status">{notice}</p>}
    {creating && <form className="musician-create" onSubmit={create} aria-label="Crear acceso de músico">
      <h2>{rosterPerson?'Asignar contraseña a '+rosterPerson.name:'Nuevo acceso'}</h2><p>Asigná una contraseña de 4 a 64 caracteres: letras, números y símbolos. Recomendamos al menos 12 caracteres para mayor seguridad. No se volverá a mostrar; podés renovarla cuando quieras.</p>
      <label>Nombre del músico<input value={name} readOnly={Boolean(rosterPerson)} onChange={e=>setName(e.target.value)} maxLength={160} required /></label>{rosterPerson?.creative_lyrics_access&&<p>Equipo creativo: podrá editar letras y acordes del catálogo y enviar canciones nuevas a revisión. Los demás permisos son los de un músico.</p>}{rosterPerson&&linkable.length>0&&<p>Si esta persona ya tiene una cuenta independiente, vinculala en lugar de crear un nuevo acceso.</p>}
      <label>Contraseña<div className="musician-field-row"><input type={passwordShown?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={4} maxLength={128} autoComplete="new-password" autoCapitalize="none" spellCheck={false} required/><button type="button" aria-label={passwordShown?'Ocultar contraseña':'Mostrar contraseña'} aria-pressed={passwordShown} onClick={()=>setPasswordShown(x=>!x)}>{passwordShown?<EyeOff size={17}/>:<Eye size={17}/>}</button><button type="button" aria-label="Generar contraseña" onClick={()=>setPassword(makeMusicianPassword())}><RefreshCw size={17}/></button></div></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setCreating(false);setRosterPerson(null);setPassword('');}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>{rosterPerson?'Aceptar':'Crear acceso'}</Button></div>
    </form>}
    {linkPerson && <form className="musician-create" onSubmit={linkExisting} aria-label="Vincular cuenta existente">
      <h2>Vincular cuenta a {linkPerson.name}</h2><p>Elegí la cuenta que corresponde a esta persona. No cambia su contraseña ni sus dispositivos.</p>
      <label>Cuenta existente<select required value={linkAccount} onChange={e=>setLinkAccount(e.target.value)}><option value="">Elegí una cuenta</option>{linkable.map(a=><option key={a.user_id} value={a.user_id}>{a.display_name} · {labels[a.status]}</option>)}</select></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setLinkPerson(null);setLinkAccount('')}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy||!linkAccount}>Vincular</Button></div>
    </form>}
    {resetAccount && <form className="musician-create" onSubmit={renew} aria-label="Renovar contraseña">
      <h2>Renovar contraseña</h2><p>{resetAccount.display_name}</p>
      <label>Nueva contraseña<div className="musician-field-row"><input type={newPasswordShown?'text':'password'} value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" autoCapitalize="none" spellCheck={false} minLength={4} maxLength={128} required/><button type="button" aria-label={newPasswordShown?'Ocultar nueva contraseña':'Mostrar nueva contraseña'} aria-pressed={newPasswordShown} onClick={()=>setNewPasswordShown(x=>!x)}>{newPasswordShown?<EyeOff size={17}/>:<Eye size={17}/>}</button><button type="button" aria-label="Generar nueva contraseña" onClick={()=>setNewPassword(makeMusicianPassword())}><RefreshCw size={17}/></button></div></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setResetAccount(null);setNewPassword('');}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>Guardar contraseña</Button></div>
    </form>}
    <AlertDialog.Root open={Boolean(confirm)} onOpenChange={open=>{if(!open&&!busy&&!mutationLock.current){setConfirm(null);setConfirmError('');}}}>
      {confirm&&<AlertDialog.Portal>
        <AlertDialog.Overlay className="musician-confirm-overlay" />
        <AlertDialog.Content className="musician-confirm-dialog" onEscapeKeyDown={event=>{if(busy||mutationLock.current)event.preventDefault();}} onCloseAutoFocus={event=>{event.preventDefault();const target=confirmationTrigger.current;if(target?.isConnected)target.focus();else document.querySelector<HTMLInputElement>('[aria-label="Buscar músicos"]')?.focus();}}>
          <AlertDialog.Title className="musician-confirm-title">{confirm.action==='delete'?'Eliminar registro definitivamente':confirm.action==='revoke'?'Revocar definitivamente':confirm.action==='suspend'?'Suspender acceso':'Reactivar acceso'}</AlertDialog.Title>
          <strong className="musician-confirm-name">{confirm.account.display_name}</strong>
          <AlertDialog.Description>{confirm.action==='delete'?'Se eliminarán permanentemente la cuenta, la contraseña protegida, los dispositivos, solicitudes, sesiones y el historial de actividad de este músico. La persona de Convocados y las canciones se conservan. Podrás asignarle una contraseña nueva.':confirm.action==='revoke'?'La cuenta perderá acceso de músico de manera permanente. El repertorio y las listas no se eliminan.':confirm.action==='suspend'?'Se bloquea el acceso de músico, también con una sesión abierta. Podés reactivarlo después.':'El músico podrá volver a entrar con su contraseña.'}</AlertDialog.Description>
          {confirmError&&<p className="form-error" role="alert">{confirmError}</p>}
          <div className="musician-actions">
            <AlertDialog.Cancel asChild><Button variant="source" size="source" type="button" className="today-btn" disabled={busy}>Cancelar</Button></AlertDialog.Cancel>
            <Button variant="source" size="source" type="button" className={confirm.action==='revoke'||confirm.action==='delete'?'primary-btn musician-danger':'primary-btn'} onClick={()=>void changeStatus()} disabled={busy} aria-busy={busy}>{busy?'Procesando…':confirm.action==='delete'?'Confirmar eliminación':'Confirmar'}</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>}
    </AlertDialog.Root>
    {statusResult&&<div className="musician-action-toast" role="status"><ShieldCheck size={18}/><span>{statusResult}</span><button type="button" aria-label="Cerrar mensaje" onClick={()=>setStatusResult('')}>×</button></div>}
    {issued && <div className="musician-issued"><ShieldCheck size={23}/><div><h2>Credenciales de {issued.name}</h2><p>Guardalas o copialas ahora. La contraseña no volverá a mostrarse.</p><dl><dt>Contraseña</dt><dd>{issued.password}</dd></dl><div className="musician-actions"><Button variant="source" size="source" className="today-btn" onClick={async()=>{try {await navigator.clipboard.writeText('Contraseña: '+issued.password);setNotice('Credenciales copiadas.');}catch{setError('No se pudo copiar. Copiá los datos manualmente.');}}}><Copy size={16}/> Copiar datos</Button><Button variant="source" size="source" className="primary-btn" onClick={()=>setIssued(null)}>Listo</Button></div></div></div>}
    <div className="musician-list-toolbar"><label><Search size={17}/><input aria-label="Buscar músicos" placeholder="Buscar por nombre o estado" value={search} onChange={e=>setSearch(e.target.value)}/></label><span>{filtered.length} {filtered.length===1?'persona':'personas'}</span></div>
    {query.isLoading ? <p role="status">Cargando músicos…</p> : query.error ? <p className="form-error" role="alert">No se pudo cargar el listado. <button onClick={()=>void query.refetch()}>Reintentar</button></p> : filtered.length ? <ul className="musician-account-list">
      {filtered.map(([person,account])=>{
        const name=person?.name??account!.display_name,isMarker=Boolean(person&&marker(person.name));
        const status=account?labels[account.status]:isMarker?'Marcador':'Sin acceso';
        return <li key={person?.id??account!.user_id}><span className="musician-avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span><div className="musician-identity"><strong>{name}</strong><small>{person?(person.creative_lyrics_access?'Equipo creativo · Edita letras y propone canciones':person.repertoire_functions?.join(' · ')||'Convocados'):'Cuenta independiente'}</small></div><span className={'musician-status '+(account?.status??'no-access')}>{status}</span><div className="musician-row-actions">{account&&account.status!=='revoked' ? <>
        <button aria-label={'Renovar contraseña de '+account.display_name} title="Renovar contraseña" onClick={()=>{setResetAccount(account);setNewPasswordShown(false);setNewPassword(makeMusicianPassword());setCreating(false);setLinkPerson(null);setConfirm(null);setIssued(null);}}><KeyRound size={18}/></button>
        <button aria-label={(account.status==='active'?'Suspender a ':'Reactivar a ')+account.display_name} title={account.status==='active'?'Suspender':'Reactivar'} onClick={()=>openConfirmation(account,account.status==='active'?'suspend':'restore')}>{account.status==='active'?<PauseCircle size={19}/>:<PlayCircle size={19}/>}</button>
        <button className="musician-trash" aria-label={'Revocar acceso de '+account.display_name} title="Revocar" onClick={()=>openConfirmation(account,'revoke')}><Trash2 size={17}/></button>
      </>:account?.status==='revoked'?<button className="musician-trash musician-delete-btn" aria-label={'Eliminar registro de '+account.display_name} title="Eliminar cuenta y contraseña definitivamente" onClick={()=>openConfirmation(account,'delete')}><Trash2 size={15}/> Eliminar</button>:person&&!account&&!isMarker?<><button className="musician-assign-btn" aria-label={'Asignar contraseña a '+person.name} onClick={()=>openCreate(person)}><KeyRound size={15}/> Asignar contraseña</button>{linkable.length>0&&<button aria-label={'Vincular cuenta a '+person.name} title="Vincular cuenta existente" onClick={()=>{setLinkPerson(person);setLinkAccount('');setCreating(false);setResetAccount(null);setConfirm(null);setIssued(null);requestAnimationFrame(()=>document.querySelector('[aria-label="Vincular cuenta existente"]')?.scrollIntoView?.({block:'nearest'}));}}><Link2 size={17}/></button>}</>:null}</div></li>
      })}
    </ul> : <div className="musician-empty"><Users size={28}/><h2>{search?'No hay coincidencias':'Todavía no hay convocados registrados'}</h2><p>{search?'Probá con otro nombre o estado.':'Agregá personas desde Repertorio → Convocados o creá un acceso independiente.'}</p></div>}
      </Tabs.Content>
      <Tabs.Content value="devices" forceMount className="musician-section-panel"><MusicianDevices accounts={all}/></Tabs.Content>
      <Tabs.Content value="activity" forceMount className="musician-section-panel"><MusicianActivity /></Tabs.Content>
    </Tabs.Root>
    <footer className="musician-footer"><ShieldCheck size={15}/> Solo el Owner administra los accesos. Es necesario iniciar sesión para consultar CFA Músicas.</footer>
  </section>;
}
