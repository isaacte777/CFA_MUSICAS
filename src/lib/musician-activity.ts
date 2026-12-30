import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
export const ACTIVITY_INTERVAL=15000;
export const ACTIVITY_IDLE_LIMIT=120000;
export type ActivitySection='Calendario'|'Año completo'|'Repertorio'|'Convocados'|'Playback';
type Context={section:ActivitySection;song:string};
let context:Context={section:'Calendario',song:''};
const EVENT='cfa-app-activity-context';
export function setActivitySection(section:ActivitySection) {
  if(context.section!==section){ window.dispatchEvent(new Event(EVENT)); context={section,song:context.song}; }
}
export function setActivitySong(song:string) {
  song=song.trim().slice(0,160);
  if(context.song!==song){window.dispatchEvent(new Event(EVENT));context={...context,song};}
}
export function activeSeconds(start:number,now:number,lastInteraction:number) {
  return Math.max(0,Math.min(15,Math.floor((Math.min(now,lastInteraction+ACTIVITY_IDLE_LIMIT)-start)/1000)));
}
const call=(name:string,args:Record<string,unknown>)=>(supabase.rpc as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:unknown}>)(name,args);
export async function reportMusicianActivity(section:ActivitySection,song:string,seconds:number) {
  if(seconds>0) await call('record_musician_activity',{p_section:section,p_song:song,p_seconds:seconds});
}
export type ActivityMusician={user_id:string;display_name:string;status:string;active_seconds:number;practice_seconds:number;sessions:number;days:number;last_active:string|null};
export type ActivityDetail={user_id:string;day:string;section:ActivitySection;song:string;seconds:number;sessions:number};
export type ActivityReport={musicians:ActivityMusician[];detail:ActivityDetail[]};
export async function fetchMusicianActivity(days:number):Promise<ActivityReport>{
 const {data,error}=await call('owner_musician_activity',{p_days:days});
 if(error||!data)throw new Error('No se pudo cargar la actividad.');
 return data as ActivityReport;
}
export function MusicianActivityTracker() {
 const mounted=useRef(false);
 useEffect(()=>{
  if(mounted.current)return; mounted.current=true;
  let nativeActive=true, lastInteraction=Date.now(), start=Date.now();
  let foreground=document.visibilityState==='visible'&&document.hasFocus();
  let nativeListener:Promise<{remove:()=>Promise<void>}>|undefined;
  const flush=()=>{const now=Date.now();if(foreground){const seconds=activeSeconds(start,now,lastInteraction);void reportMusicianActivity(context.section,context.song,seconds).catch(()=>{});}start=now;};
  const update=()=>{flush();foreground=document.visibilityState==='visible'&&document.hasFocus()&&nativeActive;start=Date.now();if(foreground)lastInteraction=start;};
  const interact=()=>{if(foreground){const now=Date.now();if(now-lastInteraction>ACTIVITY_IDLE_LIMIT)start=now;lastInteraction=now;}};
  const hidden=()=>{flush();foreground=false;};
  const events=['pointerdown','touchstart','keydown','scroll','wheel'];
  for(const event of events)window.addEventListener(event,interact,{passive:true,capture:true});
  document.addEventListener('visibilitychange',update);
  window.addEventListener('focus',update);window.addEventListener('blur',update);
  window.addEventListener('pagehide',hidden);window.addEventListener('pageshow',update);
  window.addEventListener(EVENT,flush);
  if(Capacitor.isNativePlatform())nativeListener=App.addListener('appStateChange',({isActive})=>{nativeActive=isActive;update();});
  const timer=window.setInterval(flush,ACTIVITY_INTERVAL);
  return()=>{flush();mounted.current=false;clearInterval(timer);for(const event of events)window.removeEventListener(event,interact,true);
   document.removeEventListener('visibilitychange',update);window.removeEventListener('focus',update);window.removeEventListener('blur',update);
   window.removeEventListener('pagehide',hidden);window.removeEventListener('pageshow',update);window.removeEventListener(EVENT,flush);
   void nativeListener?.then(h=>h.remove()).catch(()=>{});
  };
 },[]);
 return null;
}


const NOTICE_EVENT='cfa-activity-acknowledgement';
export function useActivityAcknowledgement(account:string){
 const key='cfa-activity-notice-v1:'+account;
 const read=()=>{try{return localStorage.getItem(key)==='yes'}catch{return false}};
 const [acknowledged,setAcknowledged]=useState(read);
 useEffect(()=>{
  const sync=()=>setAcknowledged(read());
  sync();window.addEventListener(NOTICE_EVENT,sync);window.addEventListener('storage',sync);
  return()=>{window.removeEventListener(NOTICE_EVENT,sync);window.removeEventListener('storage',sync)};
 },[key]);
 const acknowledge=()=>{try{localStorage.setItem(key,'yes');window.dispatchEvent(new Event(NOTICE_EVENT))}catch{/* no metrics unless acknowledgement persists */}};
 return [acknowledged,acknowledge] as const;
}
