import { supabase } from '@/integrations/supabase/client';
const dbName='cfa-device-credential-v1';
const storeName='installation';
const b64=(buffer:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function openDB():Promise<IDBDatabase> {
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(dbName,1);
  r.onupgradeneeded=()=>r.result.createObjectStore(storeName);
  r.onerror=()=>reject(new Error('No se pudo guardar la clave de este dispositivo.'));
  r.onsuccess=()=>resolve(r.result);
 });
}
async function devicePair():Promise<CryptoKeyPair>{
 const db=await openDB();
 try{
  const candidate=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
  // Read-write transaction serializes first creation across tabs; existing key wins.
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction(storeName,'readwrite'),store=tx.objectStore(storeName);
   const r=store.get('key');let resolved:CryptoKeyPair;
   r.onsuccess=()=>{resolved=r.result??candidate;if(!r.result)store.put(candidate,'key');};
   tx.oncomplete=()=>resolve(resolved);
   tx.onerror=()=>reject(new Error('No se pudo guardar la clave de este dispositivo.'));
   tx.onabort=()=>reject(new Error('No se pudo guardar la clave de este dispositivo.'));
  });
 }finally{db.close();}
}
export async function deviceLoginProof(){
 if(!window.isSecureContext||!crypto.subtle||!window.indexedDB)throw new Error('Usá un navegador seguro que permita guardar la clave del dispositivo.');
 const key=await devicePair();
 const deviceKey=b64(await crypto.subtle.exportKey('spki',key.publicKey));
 const {data,error}=await supabase.functions.invoke('musician-login',{body:{action:'challenge',deviceKey}});
 if(error||typeof data?.challenge!=='string')throw new Error('No se pudo verificar el dispositivo. Intentá nuevamente.');
 const challenge=data.challenge;
 const signature=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode('CFA-device-v1:'+challenge)));
 return {action:'login' as const,deviceKey,challenge,signature};
}
export class PendingDeviceError extends Error {
 constructor(readonly requestCode:string){super('Este dispositivo está pendiente de autorización del Owner. Código: '+requestCode);}
}
type DeviceStatus='pending'|'approved';
export type MusicianDevice={id:string;user_id:string;status:DeviceStatus;request_code:string;requested_at:string;approved_at:string|null;last_login:string|null};
type DeviceAction='approve'|'reject'|'revoke'|'reset';
const rpc=(name:string,args:Record<string,unknown>)=>(supabase.rpc as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown;error:{message?:string}|null}>)(name,args);
export async function listMusicianDevices(userId:string|null):Promise<MusicianDevice[]> {
 const {data,error}=await rpc('owner_musician_devices',{p_user_id:userId});
 if(error||!Array.isArray(data))throw Error('No se pudieron cargar los dispositivos.');
 return data as MusicianDevice[];
}
export async function changeMusicianDevice(userId:string,deviceId:string|null,action:DeviceAction){
 const {data,error}=await rpc('owner_change_musician_device',{p_user_id:userId,p_device_id:deviceId,p_action:action});
 if(error||data!==true)throw Error(error?.message||'La solicitud venció o cambió de estado. Actualizá la lista.');
}
