import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, ChevronLeft, ChevronRight, ExternalLink, Inbox, LockKeyhole, Pencil, Search, Trash2, Upload, X } from 'lucide-react';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { CatalogSongEditorDialog } from '@/components/CatalogSongEditorDialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { matchesSongSearch, parseLibraryBackup, type LibrarySong } from '@/lib/library-data';
import { songCategoryLabels } from '@/lib/song-category';
import { approvePendingGlobalSong, discardPendingGlobalSong, listPendingGlobalSongs, savePendingGlobalSong, stagePendingGlobalSongs } from '@/lib/tenant.functions';
import './pending-song-review.css';

const PAGE_SIZE=25;
type Decision={kind:'approve'|'discard';song:LibrarySong};
export function PendingSongReview({onClose}: {onClose:()=>void}) {
  const auth=useAdminAuth();
  const allowed=auth.multiTenantReady&&auth.isSuperAdmin&&!auth.loading;
  if(!allowed) return null;
  return <OwnerReview key={auth.email} owner={auth.email} onClose={onClose}/>;
}
function OwnerReview({owner,onClose}: {owner:string;onClose:()=>void}) {
  const client=useQueryClient();
  const queryKey=['owner-pending-songs',owner] as const;
  const list=useServerFn(listPendingGlobalSongs);
  const stage=useServerFn(stagePendingGlobalSongs);
  const save=useServerFn(savePendingGlobalSong);
  const approve=useServerFn(approvePendingGlobalSong);
  const discard=useServerFn(discardPendingGlobalSong);
  const query=useQuery({queryKey,queryFn:()=>list(),retry:false,gcTime:0,staleTime:0});
  const [search,setSearch]=useState('');
  const [filter,setFilter]=useState<'all'|'key'|'missing'>('all');
  const [creativeOnly,setCreativeOnly]=useState(false);
  const [page,setPage]=useState(0);
  const [busy,setBusy]=useState(false);
  const [feedback,setFeedback]=useState<{error:boolean;text:string}|null>(null);
  const [editing,setEditing]=useState<LibrarySong|null>(null);
  const [decision,setDecision]=useState<Decision|null>(null);
  const fileRef=useRef<HTMLInputElement>(null);
  const editedButton=useRef<HTMLButtonElement|null>(null);
  const songs=query.data??[];
  const matching=useMemo(()=>songs.filter(song=>(!search||matchesSongSearch(song,search))
    &&(filter==='all'||(filter==='key')===Boolean(song.note.trim()))&&(!creativeOnly||song.submissionSource==='creative')),[songs,search,filter,creativeOnly]);
  const pages=Math.max(1,Math.ceil(matching.length/PAGE_SIZE));
  const activePage=Math.min(page,pages-1);
  useEffect(()=>{setPage(0)},[search,filter,creativeOnly]);
  function errorText(error:unknown) {return error instanceof Error?error.message:'No se pudo completar la operación.'}
  function refresh(){return client.invalidateQueries({queryKey})}
  async function importFile(e:ChangeEvent<HTMLInputElement>){
    const input=e.currentTarget,file=input.files?.[0];if(!file||busy)return;
    setBusy(true);setFeedback(null);
    try {
      if(file.size>5*1024*1024)throw new Error('El archivo supera 5 MB.');
      const backup=parseLibraryBackup(await file.text());
      const {staged}=await stage({data:{songs:backup.songs.map(({id: _id,updatedAt:_updatedAt,...song})=>song)}});
      await refresh();
      setFeedback({error:false,text:`${staged} canciones añadidas a revisión. ${backup.songs.length-staged} ya existían o estaban pendientes. Ninguna se publicó.`});
    }catch(error){setFeedback({error:true,text:errorText(error)})}
    finally{input.value='';setBusy(false)}
  }
  async function commitDecision(){
    if(!decision||busy)return;setBusy(true);setFeedback(null);
    try {
      if(decision.kind==='approve'){
        const result=await approve({data:{id:decision.song.id}});
        if(!result.published){setFeedback({error:true,text:'Ya existe una canción con ese título y artista. Conservamos la versión publicada; podés editar o descartar el pendiente.'});return;}
        await client.invalidateQueries({queryKey:['global-songs']});
        setFeedback({error:false,text:`«${decision.song.name}» se publicó en el repertorio.`});
      }else{
        await discard({data:{id:decision.song.id}});
        setFeedback({error:false,text:`«${decision.song.name}» se descartó sin publicarse.`});
      }
      await refresh();
    }catch(error){setFeedback({error:true,text:errorText(error)})}
    finally{setDecision(null);setBusy(false)}
  }
  return <section className="rep-review" aria-label="Canciones pendientes de revisión">
    <header className="rep-review-head">
      <span className="rep-review-emblem"><Inbox aria-hidden="true"/></span>
      <div><div className="rep-review-badge"><LockKeyhole size={12} aria-hidden="true"/> Solo Owner</div><h3>Pendientes de aprobación</h3><p>Revisá las canciones antes de que aparezcan en el repertorio público.</p></div>
      <button className="rep-review-close" type="button" onClick={onClose} aria-label="Volver al repertorio"><X aria-hidden="true"/></button>
    </header>
    <div className="rep-review-toolbar">
      <label className="rep-review-search"><Search size={17} aria-hidden="true"/><input type="search" placeholder="Buscar canción o artista" aria-label="Buscar canción pendiente" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div className="rep-review-filters" aria-label="Filtrar pendientes">
        <button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')}>Todas</button>
        <button type="button" aria-pressed={filter==='key'} onClick={()=>setFilter('key')}>Con tono</button>
        <button type="button" aria-pressed={filter==='missing'} onClick={()=>setFilter('missing')}>Sin tono</button>
      </div>
      <button type="button" className="rep-review-creative-filter" aria-pressed={creativeOnly} onClick={()=>setCreativeOnly(v=>!v)}>Equipo creativo</button>
      <input ref={fileRef} type="file" hidden accept="application/json,.json" aria-label="Archivo de canciones pendientes" onChange={e=>void importFile(e)}/>
      <button type="button" className="rep-review-import" disabled={busy||query.isPending||query.isError} onClick={()=>fileRef.current?.click()}><Upload size={16} aria-hidden="true"/>Importar a revisión</button>
    </div>
    {feedback&&<p className={'rep-review-feedback '+(feedback.error?'error':'')} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
    {query.isError?<div className="rep-review-empty" role="alert">No se pudo abrir la bandeja de revisión. <button type="button" onClick={()=>void query.refetch()}>Reintentar</button></div>:query.isPending?<p role="status" className="rep-review-empty">Cargando pendientes…</p>:<>
      <div className="rep-review-summary" role="status">{matching.length} de {songs.length} pendientes · {songs.filter(s=>!s.note.trim()).length} sin tonalidad</div>
      {matching.length===0?<div className="rep-review-empty"><Inbox size={30} aria-hidden="true"/><strong>{songs.length?'No hay coincidencias':'No hay canciones pendientes'}</strong><span>{songs.length?'Probá con otra búsqueda.':'Importá una lista para comenzar.'}</span></div>:<ul className="rep-review-list">
        {matching.slice(activePage*PAGE_SIZE,(activePage+1)*PAGE_SIZE).map(song=><li key={song.id} className="rep-review-row">
          <div className="rep-review-song"><strong>{song.name}</strong><small>{song.source||'Artista no indicado'}</small>{song.submissionSource==='creative'&&<span className="rep-review-origin">Creado por Equipo creativo</span>}</div>
          <div className="rep-review-meta"><span className={'rep-review-tone '+(!song.note.trim()?'missing':'')}>{song.note||'Sin tono'}</span>{song.category&&<small>{songCategoryLabels[song.category]}</small>}</div>
          <div className="rep-review-actions">
            {song.link&&<a href={song.link} target="_blank" rel="noopener noreferrer" className="rep-review-icon" title="Abrir referencia" aria-label={'Abrir referencia de '+song.name}><ExternalLink size={16}/></a>}
            <button type="button" disabled={busy} className="rep-review-icon" title="Editar pendiente" aria-label={'Editar '+song.name} onClick={e=>{editedButton.current=e.currentTarget;setEditing(song)}}><Pencil size={16}/></button>
            <button type="button" disabled={busy} className="rep-review-approve" aria-label={'Aprobar '+song.name} onClick={()=>setDecision({kind:'approve',song})}><Check size={16}/>Aprobar</button>
            <button type="button" disabled={busy} className="rep-review-icon rep-review-discard" title="Descartar" aria-label={'Descartar '+song.name} onClick={()=>setDecision({kind:'discard',song})}><Trash2 size={16}/></button>
          </div>
        </li>)}
      </ul>}
      {pages>1&&<nav className="rep-review-pagination" aria-label="Páginas de pendientes"><button type="button" disabled={activePage===0} onClick={()=>setPage(activePage-1)} aria-label="Página anterior"><ChevronLeft size={17}/></button><span>Página {activePage+1} de {pages}</span><button type="button" disabled={activePage>=pages-1} onClick={()=>setPage(activePage+1)} aria-label="Página siguiente"><ChevronRight size={17}/></button></nav>}
    </>}
    {editing&&<CatalogSongEditorDialog song={editing} scope="Bandeja privada del Owner" onClose={()=>setEditing(null)} onReturnFocus={()=>editedButton.current?.focus()} onSave={async song=>{await save({data:{id:editing.id,song}});await refresh();setEditing(null);setFeedback({error:false,text:'Pendiente actualizado. Todavía no se publicó.'})}}/>}
    <AlertDialog open={decision!==null} onOpenChange={open=>{if(!open&&!busy)setDecision(null)}}>
      <AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{decision?.kind==='approve'?'Publicar canción':'Descartar canción'}</AlertDialogTitle>
        <AlertDialogDescription>{decision?.kind==='approve'? `«${decision.song.name}» pasará al repertorio y será visible para todos los usuarios.`:`«${decision?.song.name??''}» se eliminará de la bandeja privada sin afectar ninguna canción publicada.`}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e=>{e.preventDefault();void commitDecision()}}>{busy?'Procesando…':decision?.kind==='approve'?'Publicar canción':'Descartar canción'}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </section>
}
