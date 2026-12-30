import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, PauseCircle, PlayCircle, Plus, RefreshCw, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminAuth } from './AdminAuthProvider';
import { makeMusicianCode, makeMusicianPassword, manageMusicians, musicianCodePattern, normalizeMusicianCode, validMusicianPassword, type MusicianAccount } from '@/lib/musician-access';
import './musician-accounts.css';

type Issued = {code:string;password:string;name:string};
const labels: Record<MusicianAccount['status'],string> = {active:'Activo', suspended:'Suspendido', revoked:'Revocado'};
export function MusicianAccounts() {
  const auth = useAdminAuth();
  const queryClient = useQueryClient();
  const [creating,setCreating] = useState(false);
  const [name,setName] = useState('');
  const [code,setCode] = useState('');
  const [password,setPassword] = useState('');
  const [issued,setIssued] = useState<Issued|null>(null);
  const [resetAccount,setResetAccount] = useState<MusicianAccount|null>(null);
  const [newPassword,setNewPassword] = useState('');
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
    if (!name.trim() || !musicianCodePattern.test(normalizeMusicianCode(code)) || !validMusicianPassword(password)) {
      setError('Ingresá un nombre, un código válido y una contraseña de al menos 12 caracteres.');return;
    }
    await run(async () => {
      const credentials = {name:name.trim(),code:normalizeMusicianCode(code),password};
      await manageMusicians({action:'create',...credentials});
      setIssued(credentials);setCreating(false);setName('');setCode('');setPassword('');await refresh();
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
    event.preventDefault();if (!resetAccount || !validMusicianPassword(newPassword)) {setError('Ingresá una contraseña válida de al menos 12 caracteres.');return;}
    await run(async () => {
      await manageMusicians({action:'password',userId:resetAccount.user_id,password:newPassword});
      setIssued({name:resetAccount.display_name,code:resetAccount.code,password:newPassword});setResetAccount(null);setNewPassword('');
      setNotice('Contraseña actualizada. Compartí la nueva de forma privada.');
    });
  }
  if (!auth.isSuperAdmin) return null;
  const all = query.data ?? [];
  const filtered = all.filter(x => [x.code,x.display_name,labels[x.status]].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <section className="musician-accounts" aria-labelledby="musician-accounts-title">
    <header className="musicians-head">
      <div className="musicians-title"><span className="musicians-mark"><Users size={24}/></span><div><h1 id="musician-accounts-title">Acceso de músicos</h1><p>Creá y administrá las credenciales individuales de tu equipo.</p></div></div>
      <Button variant="source" size="source" className="primary-btn" onClick={() => {setCreating(true);setCode(makeMusicianCode());setPassword(makeMusicianPassword());setIssued(null);setResetAccount(null);setConfirm(null);setError('');}}><Plus size={18}/> Nuevo músico</Button>
    </header>
    <div className="musicians-summary"><div><strong>{all.length}</strong><span>Registrados</span></div><div><strong>{all.filter(a=>a.status==='active').length}</strong><span>Activos</span></div><div><strong>{all.filter(a=>a.status==='suspended').length}</strong><span>Suspendidos</span></div><div><strong>{all.filter(a=>a.status==='revoked').length}</strong><span>Revocados</span></div></div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="musician-notice" role="status">{notice}</p>}
    {creating && <form className="musician-create" onSubmit={create} aria-label="Crear acceso de músico">
      <h2>Nuevo acceso</h2><p>El código identifica al músico. La contraseña no se guarda de forma visible y puede renovarse desde esta sección.</p>
      <label>Nombre del músico<input value={name} onChange={e=>setName(e.target.value)} maxLength={160} required /></label>
      <label>Código personal<div className="musician-field-row"><input value={code} onChange={e=>setCode(e.target.value)} maxLength={32} autoComplete="off" spellCheck={false} required/><button type="button" aria-label="Generar código" onClick={()=>setCode(makeMusicianCode())}><RefreshCw size={17}/></button></div></label>
      <label>Contraseña<div className="musician-field-row"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={72} autoComplete="new-password" required/><button type="button" aria-label="Generar contraseña" onClick={()=>setPassword(makeMusicianPassword())}><RefreshCw size={17}/></button></div></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setCreating(false);setPassword('');}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>Crear acceso</Button></div>
    </form>}
    {resetAccount && <form className="musician-create" onSubmit={renew} aria-label="Renovar contraseña">
      <h2>Renovar contraseña</h2><p>{resetAccount.display_name} · {resetAccount.code}</p>
      <label>Nueva contraseña<div className="musician-field-row"><input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" minLength={12} maxLength={72} required/><button type="button" aria-label="Generar nueva contraseña" onClick={()=>setNewPassword(makeMusicianPassword())}><RefreshCw size={17}/></button></div></label>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>{setResetAccount(null);setNewPassword('');}}>Cancelar</Button><Button variant="source" size="source" className="primary-btn" disabled={busy}>Guardar contraseña</Button></div>
    </form>}
    {confirm && <div className="musician-create" role="alertdialog" aria-label="Confirmar cambio de acceso">
      <h2>{confirm.action==='revoke'?'Revocar definitivamente':confirm.action==='suspend'?'Suspender acceso':'Reactivar acceso'}</h2><p>{confirm.account.display_name} · {confirm.account.code}</p>
      <p>{confirm.action==='revoke'?'La cuenta perderá acceso de músico de manera permanente. El repertorio y las listas no se eliminan.':confirm.action==='suspend'?'Se bloquea el acceso de músico, también con una sesión abierta. Podés reactivarlo después.':'El músico podrá volver a entrar con su código y contraseña.'}</p>
      <div className="musician-actions"><Button variant="source" size="source" type="button" className="today-btn" onClick={()=>setConfirm(null)}>Cancelar</Button><Button variant="source" size="source" className={confirm.action==='revoke'?'primary-btn musician-danger':'primary-btn'} onClick={()=>void changeStatus()} disabled={busy}>Confirmar</Button></div>
    </div>}
    {issued && <div className="musician-issued"><ShieldCheck size={23}/><div><h2>Credenciales de {issued.name}</h2><p>Guardalas o copialas ahora. La contraseña no volverá a mostrarse.</p><dl><dt>Código</dt><dd>{issued.code}</dd><dt>Contraseña</dt><dd>{issued.password}</dd></dl><div className="musician-actions"><Button variant="source" size="source" className="today-btn" onClick={async()=>{try {await navigator.clipboard.writeText('Código: '+issued.code+'\nContraseña: '+issued.password);setNotice('Credenciales copiadas.');}catch{setError('No se pudo copiar. Copiá los datos manualmente.');}}}><Copy size={16}/> Copiar datos</Button><Button variant="source" size="source" className="primary-btn" onClick={()=>setIssued(null)}>Listo</Button></div></div></div>}
    <div className="musician-list-toolbar"><label><Search size={17}/><input aria-label="Buscar músicos" placeholder="Buscar por nombre, código o estado" value={search} onChange={e=>setSearch(e.target.value)}/></label><span>{filtered.length} {filtered.length===1?'cuenta':'cuentas'}</span></div>
    {query.isLoading ? <p role="status">Cargando músicos…</p> : query.error ? <p className="form-error" role="alert">No se pudo cargar el listado. <button onClick={()=>void query.refetch()}>Reintentar</button></p> : filtered.length ? <ul className="musician-account-list">
      {filtered.map(account=><li key={account.user_id}><span className="musician-avatar" aria-hidden="true">{account.display_name.charAt(0).toUpperCase()}</span><div className="musician-identity"><strong>{account.display_name}</strong><small>{account.code}</small></div><span className={'musician-status '+account.status}>{labels[account.status]}</span><div className="musician-row-actions">{account.status!=='revoked' && <>
        <button aria-label={'Renovar contraseña de '+account.display_name} title="Renovar contraseña" onClick={()=>{setResetAccount(account);setNewPassword(makeMusicianPassword());setCreating(false);setConfirm(null);setIssued(null);}}><KeyRound size={18}/></button>
        <button aria-label={(account.status==='active'?'Suspender a ':'Reactivar a ')+account.display_name} title={account.status==='active'?'Suspender':'Reactivar'} onClick={()=>{setConfirm({account,action:account.status==='active'?'suspend':'restore'});setCreating(false);setResetAccount(null);setIssued(null);}}>{account.status==='active'?<PauseCircle size={19}/>:<PlayCircle size={19}/>}</button>
        <button className="musician-trash" aria-label={'Revocar acceso de '+account.display_name} title="Revocar" onClick={()=>{setConfirm({account,action:'revoke'});setCreating(false);setResetAccount(null);setIssued(null);}}><Trash2 size={17}/></button>
      </>}</div></li>)}
    </ul> : <div className="musician-empty"><Users size={28}/><h2>{search?'No hay coincidencias':'Todavía no hay músicos registrados'}</h2><p>{search?'Probá con otro nombre o código.':'Creá el primer acceso para compartirlo con tu equipo.'}</p></div>}
    <footer className="musician-footer"><ShieldCheck size={15}/> Solo el Owner puede administrar estos accesos. Los visitantes conservan la consulta pública de solo lectura.</footer>
  </section>;
}
