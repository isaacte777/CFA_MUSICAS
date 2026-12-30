import { createClient } from 'npm:@supabase/supabase-js@2.119.2';
const url = Deno.env.get('SUPABASE_URL')!;
const service = createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const origins = new Set(['https://cfa-musicas.pages.dev','https://isaacte777.github.io','http://localhost:4173','http://localhost:5173']);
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
    const {code}=await req.json();
    if(typeof code!=='string'||!/^\d{4,20}$/.test(code))return fail();
    const ip=(req.headers.get('cf-connecting-ip')??req.headers.get('x-forwarded-for')?.split(',').at(-1)??'unknown').trim().slice(0,128);
    const [digest,passwordHash,bucket]=await digests(code,ip);
    const {data:email,error:lookupError}=await service.rpc('resolve_numeric_musician',{p_digest:digest,p_bucket:bucket});
    if(lookupError||typeof email!=='string')return fail();
    const auth=createClient(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await auth.auth.signInWithPassword({email,password:'Cfa!9'+passwordHash});
    if(error||!data.session)return fail();
    return json({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  } catch {return fail();}
});
