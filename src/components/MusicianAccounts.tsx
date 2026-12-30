import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Eye, EyeOff, KeyRound, PauseCircle, PlayCircle, Plus, RefreshCw, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from './AdminAuthProvider';
import { makeMusicianPassword, manageMusicians, validMusicianPassword, type MusicianAccount } from '@/lib/musician-access';
import './musician-accounts.css';
import { MusicianDevices } from './MusicianDevices';
import { MusicianActivity } from './MusicianActivity';

type Issued = {password:string;name:string};
const labels: Record<MusicianAccount['status'],string> = {active:'Activo', suspended:'Suspendido', revoked:'Revocado'};
export function MusicianAccounts() {
  const auth = useAdminAuth();
  const queryClient = useQueryClient();
  const [creating,setCreating] = useState(false);
  const [name,setName] = useState('');
  const [password,setPassword] = useState('');
  const [passwordShown,setPasswordShown] = useState(false);
  const [issued,setIssued] = useState<Issued|null>(null);
  const [resetAccount,setResetAccount] = useState<MusicianAccount|null>(null);
  const [newPassword,setNewPassword] = useState('');
  const [newPasswordShown,setNewPasswordShown] = useState(false);
  const [confirm,setConfirm] = useState<{account:MusicianAccount;action:'suspend'|'restore'|'revoke'}|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [search,setSearch] = useState('');
  const query = useQuery({queryKey:['owner-musician-accounts'], queryFn: async () => (await manageMusicians({action:'list'})).accounts ?? [], enabled:auth.isSuperAdmin});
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
      await manageMusicians({action:'create',name:credentials.name,code:password});
      setIssued(credentials);setCreating(false);setName('');setPassword('');await refresh();
      setNotice('Acceso creado. Compartí las credenciales de forma privada.');
    });
  }
  async function changeStatus() {
    if (!confirm) return;
    const {account,action} = confirm;
    await run(async () => {
      const result = await manageMusicians({action,userId:account.user_id});
      setConfirm(null);await refresh();setNotice(result.warning || (action==='suspend'?'Acceso suspendido.':action==='restore'?'Acceso reactivado.':'Acceso revocado definitivamente.'));
    });
  }
  async function renew(event:FormEvent) {
    event.preventDefault();if (!resetAccount || !validMusicianPassword(newPassword)) {setError('Ingresá una contraseña de 4 a 64 caracteres.');return;}
    await run(async () => {
      await manageMusicians({action:'password',userId:resetAccount.user_id,code:newPassword});
      setIssued({name:resetAccount.display_name,password:newPassword});setResetAccount(null);setNewPassword('');
      setNotice('Contraseña actualizada. Compartí la nueva de forma privada.');
    });
  }
  if (!auth.isSuperAdmin) return null;
  const all = query.data ?? [];
  const filtered = all.filter(x => [x.display_name,labels[x.status]].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <section className="musician-accounts" aria-labelledby="musician-accounts-title">
    <header className="musicians-head">
      <div className="musicians-title"><span className="musicians-mark"><Users size={24}/></span><div><h1 id="musician-accounts-title">Acceso de músicos</h1><p>Creá y administrá las credenciales individuales de tu equipo.</p></div></div>
      <Button variant="source" size="source" className="primary-btn" onClick={() => {setCreating(true);setPasswordShown(false);setPassword(makeMusicianPassword());setIssued(null);setResetAccount(null);setConfirm(null);setError('');}}><Plus size={18}/> Nuevo músico</Button>
    </header>
    <div className="musicians-summary"><div><strong>{all.length}</strong><span>Registrados</span></div><div><strong>{all.filter(a=>a.status==='active').length}</strong><span>Activos</span></div><div><strong>{all.filter(a=>a.status==='suspended').length}</strong><span>Suspendidos</span></div><div><strong>{all.filter(a=>a.status==='revoked').length}</strong><span>Revocados</span></div></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="musician-notice" role="status">{notice}</p>}
    {creating && <form className="musician-create" onSubmit={create} aria-label="Crear acceso de músico">
      <h2>Nuevo acceso</h2><p>Asigná una contraseña de 4 a 64 caracteres: letras, números y símbolos. Recomendamos al menos 12 caracteres para mayor seguridad. No se volverá a mostrar; podés renovarla cuando quieras.</p>
      <label>Nombre del músico<input value={name} onChange={e=>setName(e.target.value)} maxLength={160} required /></label>
      <label>Contraseña<div className="musician-field-row"><input type={passwordShown?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} minLength={4} maxLength={128} autoComplete="new-password" autoCapitalize="none" spellCheck={false} required/><button type="button" aria-label={passwordShown?'Ocultar contraseña':'Mostrar contraseña'} aria-pressed={passwordShown} onClick={()=>setPasswordShown(x=>!x)}>{passwordShown?<EyeOff size={17}/>:<Eye size={17}/>}</button><button type="button" aria-label="Generar contraseña" onClick={()=>setPassword(makeMusicianPassword())}><RefreshCw size={17}/></button></div></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setCreating(false);setPassword('');}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>Crear acceso</Button></div>
    </form>}
    {resetAccount && <form className="musician-create" onSubmit={renew} aria-label="Renovar contraseña">
      <h2>Renovar contraseña</h2><p>{resetAccount.display_name}</p>
      <label>Nueva contraseña<div className="musician-field-row"><input type={newPasswordShown?'text':'password'} value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" autoCapitalize="none" spellCheck={false} minLength={4} maxLength={128} required/><button type="button" aria-label={newPasswordShown?'Ocultar nueva contraseña':'Mostrar nueva contraseña'} aria-pressed={newPasswordShown} onClick={()=>setNewPasswordShown(x=>!x)}>{newPasswordShown?<EyeOff size={17}/>:<Eye size={17}/>}</button><button type="button" aria-label="Generar nueva contraseña" onClick={()=>setNewPassword(makeMusicianPassword())}><RefreshCw size={17}/></button></div></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setResetAccount(null);setNewPassword('');}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>Guardar contraseña</Button></div>
    </form>}
    {confirm && <div className="musician-create" role="alertdialog" aria-label="Confirmar cambio de acceso">
      <h2>{confirm.action==='revoke'?'Revocar definitivamente':confirm.action==='suspend'?'Suspender acceso':'Reactivar acceso'}</h2><p>{confirm.account.display_name}</p>
      <p>{confirm.action==='revoke'?'La cuenta perderá acceso de músico de manera permanente. El repertorio y las listas no se eliminan.':confirm.action==='suspend'?'Se bloquea el acceso de músico, también con una sesión abierta. Podés reactivarlo después.':'El músico podrá volver a entrar con su contraseña.'}</p>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>setConfirm(null)}>Cancelar</Button><Button variant="source" size="source" className={confirm.action==='revoke'?'primary-btn musician-danger':'primary-btn'} onClick={()=>void changeStatus()} disabled={busy}>Confirmar</Button></div>
    </div>}
    {issued && <div className="musician-issued"><ShieldCheck size={23}/><div><h2>Credenciales de {issued.name}</h2><p>Guardalas o copialas ahora. La contraseña no volverá a mostrarse.</p><dl><dt>Contraseña</dt><dd>{issued.password}</dd></dl><div className="musician-actions"><Button variant="source" size="source" className="today-btn" onClick={async()=>{try {await navigator.clipboard.writeText('Contraseña: '+issued.password);setNotice('Credenciales copiadas.');}catch{setError('No se pudo copiar. Copiá los datos manualmente.');}}}><Copy size={16}/> Copiar datos</Button><Button variant="source" size="source" className="primary-btn" onClick={()=>setIssued(null)}>Listo</Button></div></div></div>}
    <div className="musician-list-toolbar"><label><Search size={17}/><input aria-label="Buscar músicos" placeholder="Buscar por nombre o estado" value={search} onChange={e=>setSearch(e.target.value)}/></label><span>{filtered.length} {filtered.length===1?'cuenta':'cuentas'}</span></div>
    {query.isLoading ? <p role="status">Cargando músicos…</p> : query.error ? <p className="form-error" role="alert">No se pudo cargar el listado. <button onClick={()=>void query.refetch()}>Reintentar</button></p> : filtered.length ? <ul className="musician-account-list">
      {filtered.map(account=><li key={account.user_id}><span className="musician-avatar" aria-hidden="true">{account.display_name.charAt(0).toUpperCase()}</span><div className="musician-identity"><strong>{account.display_name}</strong><small>Contraseña protegida</small></div><span className={'musician-status '+account.status}>{labels[account.status]}</span><div className="musician-row-actions">{account.status!=='revoked' && <>
        <button aria-label={'Renovar contraseña de '+account.display_name} title="Renovar contraseña" onClick={()=>{setResetAccount(account);setNewPasswordShown(false);setNewPassword(makeMusicianPassword());setCreating(false);setConfirm(null);setIssued(null);}}><KeyRound size={18}/></button>
        <button aria-label={(account.status==='active'?'Suspender a ':'Reactivar a ')+account.display_name} title={account.status==='active'?'Suspender':'Reactivar'} onClick={()=>{setConfirm({account,action:account.status==='active'?'suspend':'restore'});setCreating(false);setResetAccount(null);setIssued(null);}}>{account.status==='active'?<PauseCircle size={19}/>:<PlayCircle size={19}/>}</button>
        <button className="musician-trash" aria-label={'Revocar acceso de '+account.display_name} title="Revocar" onClick={()=>{setConfirm({account,action:'revoke'});setCreating(false);setResetAccount(null);setIssued(null);}}><Trash2 size={17}/></button>
      </>}</div></li>)}
    </ul> : <div className="musician-empty"><Users size={28}/><h2>{search?'No hay coincidencias':'Todavía no hay músicos registrados'}</h2><p>{search?'Probá con otro nombre o estado.':'Creá el primer acceso para compartirlo con tu equipo.'}</p></div>}
    <MusicianDevices accounts={all}/>
    <MusicianActivity />
    <footer className="musician-footer"><ShieldCheck size={15}/> Solo el Owner administra los accesos. Es necesario iniciar sesión para consultar CFA Músicas.</footer>
  </section>;
}
