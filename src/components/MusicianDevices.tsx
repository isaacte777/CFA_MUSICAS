import { useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import { Laptop, ShieldCheck, Hourglass, RefreshCw } from 'lucide-react';
import { listMusicianDevices,changeMusicianDevice,type MusicianDevice } from '@/lib/musician-device';
import type { MusicianAccount } from '@/lib/musician-access';
type Action='approve'|'reject'|'revoke'|'reset';
const format=(time:string|null)=>time?new Date(time).toLocaleString('es-PY',{dateStyle:'short',timeStyle:'short'}):'—';
export function MusicianDevices({accounts}:{accounts:MusicianAccount[]}){
 const q=useQuery({queryKey:['owner-musician-devices'],queryFn:()=>listMusicianDevices(null),refetchInterval:12000});
 const qc=useQueryClient();
 const [selected,setSelected]=useState('all'),[confirm,setConfirm]=useState<{userId:string;deviceId:string|null;action:Action;label:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const rows=q.data??[],pending=rows.filter(d=>d.status==='pending'),visible=rows.filter(d=>selected==='all'||d.user_id===selected);
 const name=(id:string)=>accounts.find(a=>a.user_id===id)?.display_name??'Músico';
 const display=(d:MusicianDevice,action:Action)=>setConfirm({userId:d.user_id,deviceId:d.id,action,label:name(d.user_id)});
 const perform=async()=>{if(!confirm)return;setBusy(true);setError('');try{await changeMusicianDevice(confirm.userId,confirm.deviceId,confirm.action);setConfirm(null);await qc.invalidateQueries({queryKey:['owner-musician-devices']});}catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false)}};
 return <section className="device-panel" aria-label="Dispositivos autorizados">
  <header><span><Laptop size={20}/><h2>Dispositivos</h2></span><button type="button" aria-label="Actualizar dispositivos" onClick={()=>void q.refetch()}><RefreshCw size={16}/></button><b>{pending.length} pendientes</b></header>
  <p>El primer dispositivo queda vinculado al iniciar sesión. Los siguientes solo se habilitan con tu aprobación. Máximo 2 por músico.</p>
  <div className="device-filter"><label>Músico<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">Todos los músicos</option>{accounts.map(a=><option key={a.user_id} value={a.user_id}>{a.display_name}</option>)}</select></label>{selected!=='all'&&<button type="button" onClick={()=>setConfirm({userId:selected,deviceId:null,action:'reset',label:name(selected)})}>Restablecer dispositivos</button>}</div>
  {error&&<p className="form-error" role="alert">{error}</p>}
  {confirm&&<div className="device-confirm" role="alertdialog" aria-label="Confirmar autorización de dispositivo"><strong>{confirm.action==='approve'?'Autorizar dispositivo':confirm.action==='reject'?'Rechazar solicitud':confirm.action==='revoke'?'Quitar autorización':'Restablecer todos los dispositivos'} · {confirm.label}</strong>
   <p>{confirm.action==='reset'?'Se cerrarán todas las sesiones y el próximo dispositivo que ingrese con la contraseña se vinculará como primero.':confirm.action==='revoke'?'La instalación perderá acceso, incluso con su sesión abierta.':confirm.action==='approve'?'Comprobá que el código coincida con la solicitud del músico.':'La solicitud ya no podrá usarse.'}</p>
   <div><button type="button" onClick={()=>setConfirm(null)}>Cancelar</button><button type="button" disabled={busy} onClick={()=>void perform()}>Confirmar</button></div></div>}
  {q.isLoading?<p role="status">Cargando dispositivos…</p>:q.error?<p role="alert">No se pudo cargar la lista. <button type="button" onClick={()=>void q.refetch()}>Reintentar</button></p>:visible.length?<ul className="device-list">{visible.map(d=><li key={d.id}>
   <span className={'device-state '+d.status}>{d.status==='pending'?<Hourglass size={18}/>:<ShieldCheck size={18}/>}</span>
   <div><strong>{name(d.user_id)}</strong><small>{d.status==='pending'?'Solicitud '+d.request_code+' · '+format(d.requested_at):'Autorizado · último ingreso '+format(d.last_login)}</small></div>
   <div className="device-actions">{d.status==='pending'?<><button type="button" onClick={()=>display(d,'approve')}>Autorizar</button><button type="button" onClick={()=>display(d,'reject')}>Rechazar</button></>:<button type="button" onClick={()=>display(d,'revoke')}>Revocar</button>}</div>
  </li>)}</ul>:<p className="device-empty">Todavía no hay instalaciones vinculadas ni solicitudes nuevas.</p>}
  <footer>Se autoriza una instalación de navegador o aplicación, no el hardware. Cambiar de navegador o borrar sus datos puede requerir nueva autorización.</footer>
 </section>;
}
