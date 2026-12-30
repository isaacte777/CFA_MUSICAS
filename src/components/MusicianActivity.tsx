import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Clock3, Music2, CalendarDays, Users, ChevronDown } from 'lucide-react';
import { fetchMusicianActivity } from '@/lib/musician-activity';
function duration(seconds:number) {
 const mins=Math.floor(Number(seconds)/60),h=Math.floor(mins/60);
 return h>0?h+' h '+(mins%60)+' min':mins>0?mins+' min':Number(seconds)+' s';
}
const sum=<T,>(rows:T[], get:(r:T)=>number)=>rows.reduce((n,x)=>n+Number(get(x)),0);
function breakdown<T>(rows:T[], key:(x:T)=>string, value:(x:T)=>number) {
 const totals=new Map<string,number>();for(const row of rows){const k=key(row);if(k)totals.set(k,(totals.get(k)||0)+Number(value(row)));}
 return [...totals.entries()].sort((a,b)=>b[1]-a[1]);
}
export function MusicianActivity(){
 const [days,setDays]=useState(30),[selected,setSelected]=useState('all');
 const q=useQuery({queryKey:['owner-musician-activity',days],queryFn:()=>fetchMusicianActivity(days),refetchInterval:60000});
 const all=q.data?.musicians??[], rows=q.data?.detail??[];
 const musicians=selected==='all'?all:all.filter(r=>r.user_id===selected);
 const detail=selected==='all'?rows:rows.filter(r=>r.user_id===selected);
 const total=sum(musicians,m=>m.active_seconds),practice=sum(musicians,m=>m.practice_seconds),sessions=sum(musicians,m=>m.sessions);
 const sections=breakdown(detail,r=>r.section,r=>r.seconds),songs=breakdown(detail,r=>r.song,r=>r.seconds),dates=breakdown(detail,r=>r.day,r=>r.seconds).sort((a,b)=>b[0].localeCompare(a[0]));
 const top=(label:string,list:[string,number][],empty:string)=><div className="activity-breakdown"><h3>{label}</h3>{list.length? <ul>{list.map(([name,v])=><li key={name}><span>{name}</span><strong>{duration(v)}</strong><i style={{width:`${Math.max(3,100*v/Math.max(1,list[0][1],v))}%`}}/></li>)}</ul>:<p>{empty}</p>}</div>;
 return <section className="activity-dashboard" aria-label="Estadísticas de actividad">
  <header><div><h2><Activity size={19}/> Actividad de músicos</h2><p>Uso activo de la web, no horas de ensayo físico.</p></div>
   <label className="activity-select">Período<select value={days} onChange={e=>setDays(Number(e.target.value))}><option value={7}>Últimos 7 días</option><option value={30}>Últimos 30 días</option><option value={90}>Últimos 90 días</option></select></label></header>
  {q.isLoading?<p role="status">Cargando estadísticas…</p>:q.error?<p className="form-error" role="alert">No se pudo cargar la actividad. <button onClick={()=>void q.refetch()}>Reintentar</button></p>:<>
  <label className="activity-select member-filter">Músico<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="all">Todo el equipo</option>{all.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label>
  <div className="activity-kpis"><div><Clock3 size={18}/><strong>{duration(total)}</strong><span>Tiempo activo</span></div><div><Music2 size={18}/><strong>{duration(practice)}</strong><span>Con canciones abiertas</span></div><div><CalendarDays size={18}/><strong>{sessions}</strong><span>Sesiones con actividad</span></div><div><Users size={18}/><strong>{musicians.filter(m=>m.active_seconds>0).length}</strong><span>Músicos con actividad</span></div></div>
  {selected==='all'&&all.length>0&&<div className="activity-member-list"><h3>Por músico</h3>{all.map(m=><button type="button" key={m.user_id} onClick={()=>setSelected(m.user_id)}><span><strong>{m.display_name}</strong><small>{m.sessions} sesiones · {m.days} días activos</small></span><b>{duration(m.active_seconds)}</b><ChevronDown size={17}/></button>)}</div>}
  <div className="activity-charts">{top('Por sección',sections,'Todavía no hay actividad.')}{top('Canciones abiertas',songs,'Todavía no se abrieron canciones.')}{top('Por fecha',dates,'Todavía no hay días con actividad.')}</div>
  {!all.length&&<p className="activity-empty">Las estadísticas aparecerán cuando los músicos comiencen a usar la página.</p>}
  </>}
  <footer>Solo el Owner ve estos registros. La medición se detiene en segundo plano o tras dos minutos sin interacción. Datos de hasta 90 días, con duración aproximada; no se registra audio, pantalla ni otras aplicaciones.</footer>
 </section>
}
