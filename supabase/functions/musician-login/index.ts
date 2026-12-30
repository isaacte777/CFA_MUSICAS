import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
const url = Deno.env.get('SUPABASE_URL')!;
const service = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const origins = new Set(['https://cfa-musicas.pages.dev','https://isaacte777.github.io','http://localhost:4173','http://localhost:5173']);
function validMusicianPassword(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const characters=Array.from(value);
  return characters.length>=4 && characters.length<=64 && !/[\u0000-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(value);
}
const keyPattern=/^[A-Za-z0-9_-]{100,180}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bytes=(v:string)=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'=')),c=>c.charCodeAt(0));
function sessionId(token:string) {
 const payload=JSON.parse(new TextDecoder().decode(bytes(token.split('.')[1])));
 return typeof payload.session_id==='string'&&uuidPattern.test(payload.session_id)?payload.session_id:null;
}
async function verifyProof(publicKey:string,challenge:string,signature:string){
 const key=await crypto.subtle.importKey('spki',bytes(publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,bytes(signature),new TextEncoder().encode('CFA-device-v1:'+challenge));
}
const hex = (x:ArrayBuffer) => Array.from(new Uint8Array(x),v=>v.toString(16).padStart(2,'0')).join('');
async function digests(code:string, bucket:string) {
  const {data:secret,error} = await service.rpc('numeric_musician_key');
  if(error || typeof secret!=='string' || !/^[a-f0-9]{64}$/.test(secret)) throw Error('Missing key');
  const key=await crypto.subtle.importKey('raw',new Uint8Array(secret.match(/../g)!.map((v:string)=>parseInt(v,16))),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return await Promise.all(['lookup:'+code,'password:'+code,'ip:'+bucket].map(async value=>hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)))));
}
Deno.serve(async (req:Request)=>{
  const origin=req.headers.get('origin')??'';
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Origin':origins.has(origin)?origin:'https://cfa-musicas.pages.dev','Access-Control-Allow-Headers':'authorization,x-client-info,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
  const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return json({error:'Método no permitido.'},405);
  const fail=()=>json({error:'Contraseña no válida o acceso no habilitado. Consultá al Owner.'},401);
  try {
    const {code,action,deviceKey,challenge,signature}=await req.json();
    if(typeof deviceKey!=='string'||!keyPattern.test(deviceKey))return fail();
    if(action==='challenge'){
      const {data,error}=await service.rpc('issue_musician_device_challenge',{p_key:deviceKey});
      if(error||typeof data!=='string')return fail();
      return json({challenge:data});
    }
    if(action!=='login'||!validMusicianPassword(code)||typeof challenge!=='string'||!uuidPattern.test(challenge)
      ||typeof signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(signature))return fail();
    if(!await verifyProof(deviceKey,challenge,signature))return fail();
    const {data:consume,error:consumeError}=await service.rpc('consume_musician_device_challenge',{p_id:challenge,p_key:deviceKey});
    if(consumeError||consume!==true)return fail();
    const ip=(req.headers.get('cf-connecting-ip')??req.headers.get('x-forwarded-for')?.split(',').at(-1)??'unknown').trim().slice(0,128);
    const [digest,passwordHash,bucket]=await digests(code,ip);
    const {data:email,error:lookupError}=await service.rpc('resolve_numeric_musician',{p_digest:digest,p_bucket:bucket});
    if(lookupError||typeof email!=='string')return fail();
    const auth=createClient(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await auth.auth.signInWithPassword({email,password:'Cfa!9'+passwordHash});
    if(error||!data.session)return fail();
    const id=sessionId(data.session.access_token);
    if(!id||!data.user){await auth.auth.signOut({scope:'local'});return fail();}
    const {data:binding,error:bindingError}=await service.rpc('bind_musician_device_login',{p_user_id:data.user.id,p_session_id:id,p_key:deviceKey});
    if(bindingError||binding?.status!=='approved'){
      await auth.auth.signOut({scope:'local'}).catch(()=>{});
      if(binding?.status==='pending')return json({pending:true,request_code:binding.request_code});
      return fail();
    }
    return json({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  } catch {return fail();}
});
