import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const url = Deno.env.get('SUPABASE_URL')!;
const secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const publicKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const clientOptions = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, secret, clientOptions);
const allowedOrigins = new Set(['https://cfa-musicas.pages.dev', 'https://isaacte777.github.io', 'http://localhost:4173', 'http://localhost:5173']);
function validMusicianPassword(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const characters=Array.from(value);
  return characters.length>=4 && characters.length<=64 && !/[\u0000-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(value);
}
const hex = (x: ArrayBuffer) => Array.from(new Uint8Array(x),v=>v.toString(16).padStart(2,'0')).join('');
async function codeDigests(code:string) {
  const {data:secret,error} = await admin.rpc('numeric_musician_key');
  if(error || typeof secret!=='string' || !/^[a-f0-9]{64}$/.test(secret)) throw Error('Missing key');
  const key=await crypto.subtle.importKey('raw',new Uint8Array(secret.match(/../g)!.map((v:string)=>parseInt(v,16))),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return await Promise.all(['lookup:'+code,'password:'+code].map(async value=>hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(value)))));
}
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rowFields = 'user_id,church_id,roster_person_id,display_name,status,created_at,updated_at';
Deno.serve(async (req: Request) => {
  const origin = req.headers.get('origin') ?? '';
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
    'Access-Control-Allow-Origin': allowedOrigins.has(origin) ? origin : 'https://cfa-musicas.pages.dev',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
  const bearer = req.headers.get('authorization');
  if (!bearer?.startsWith('Bearer ')) return json({ error: 'Inicia sesión.' }, 401);
  try {
    const ownerClient = createClient(url, publicKey, { ...clientOptions, global: { headers: { Authorization: bearer } } });
    const { data: { user }, error: authError } = await ownerClient.auth.getUser(bearer.slice(7));
    if (authError || !user) return json({ error: 'Sesión no válida.' }, 401);
    const { data: owner, error: roleError } = await ownerClient.rpc('is_super_admin');
    if (roleError || owner !== true) return json({ error: 'Solo el Owner puede administrar accesos.' }, 403);
    const body = await req.json();
    if (!body || typeof body !== 'object') return json({ error: 'Solicitud no válida.' }, 400);
    if (body.action === 'list') {
      const churchQuery=admin.from('churches').select('id');
      const {data:church,error:churchError}=await (typeof body.churchId==='string'&&uuidPattern.test(body.churchId)?churchQuery.eq('id',body.churchId):churchQuery.eq('slug','cfa-artes-caacupe')).single();
      if(churchError||!church)return json({error:'No se pudo determinar la iglesia.'},400);
      const [accounts,roster]=await Promise.all([
        admin.from('managed_musicians').select(rowFields).order('display_name'),
        admin.from('church_roster_people').select('id,church_id,name,repertoire_functions,creative_lyrics_access').eq('church_id',church.id).order('name')
      ]);
      if(accounts.error||roster.error)throw accounts.error??roster.error;
      return json({accounts:accounts.data??[],roster:roster.data??[],churchId:church.id});
    }
    if(body.action==='link'){
      if(typeof body.userId!=='string'||!uuidPattern.test(body.userId)||typeof body.rosterPersonId!=='string'||!uuidPattern.test(body.rosterPersonId))return json({error:'Solicitud no válida.'},400);
      const {data,error}=await ownerClient.rpc('link_owner_musician_roster',{p_user_id:body.userId,p_roster_person_id:body.rosterPersonId});
      if(error||data!==true)return json({error:'La cuenta o la persona ya está vinculada, o no pertenece a esta iglesia.'},409);
      return json({ok:true});
    }
    if (body.action === 'create') {
      const number = body.code;
      let name = typeof body.name === 'string' ? body.name.trim() : '';
      let churchId:string;
      const rosterPersonId=typeof body.rosterPersonId==='string'?body.rosterPersonId:null;
      if(!validMusicianPassword(number))return json({error:'Ingresá una contraseña de 4 a 64 caracteres.'},400);
      if(rosterPersonId){
        if(!uuidPattern.test(rosterPersonId))return json({error:'Persona no válida.'},400);
        const {data:person,error:personError}=await admin.from('church_roster_people').select('id,church_id,name').eq('id',rosterPersonId).maybeSingle();
        if(personError||!person||['a confirmar','confirmar','por confirmar','track'].includes(person.name.trim().toLowerCase()))return json({error:'La persona ya no está disponible en Convocados.'},404);
        const {data:existing,error:existingError}=await admin.from('managed_musicians').select('user_id').eq('roster_person_id',rosterPersonId).maybeSingle();
        if(existingError)throw existingError;if(existing)return json({error:'Esta persona ya tiene acceso. Actualizá el listado.'},409);
        churchId=person.church_id;name=person.name;
      }else{
        const churchQuery=admin.from('churches').select('id');
        const {data:church,error:churchError}=await (typeof body.churchId==='string'&&uuidPattern.test(body.churchId)?churchQuery.eq('id',body.churchId):churchQuery.eq('slug','cfa-artes-caacupe')).single();
        if(churchError||!church)throw new Error('Iglesia no disponible.');
        churchId=church.id;
      }
      if(!name||name.length>160)return json({error:'Ingresá un nombre válido.'},400);
      const [digest,passwordHash] = await codeDigests(number);
      const {data:code,error:provisionError}=await admin.rpc('prepare_owner_musician_auth');
      if(provisionError||typeof code!=='string'||!/^acct-[a-f0-9]{24}$/.test(code))return json({error:'No se pudo preparar el acceso. Intentá nuevamente.'},500);
      const { data, error } = await admin.auth.admin.createUser({
        email: code + '@musicos.cfa.invalid', password: 'Cfa!9'+passwordHash, email_confirm: true,
        app_metadata: { cfa_managed_musician: true },
      });
      if (error || !data.user) return json({ error: 'No se pudo crear la cuenta. Intentá nuevamente.' }, 400);
      const { error: registerError } = rosterPersonId
        ? await admin.rpc('register_roster_musician',{p_user_id:data.user.id,p_code:code,p_roster_person_id:rosterPersonId})
        : await admin.rpc('register_managed_musician',{p_user_id:data.user.id,p_code:code,p_name:name,p_church_id:churchId});
      if (registerError) {
        await admin.auth.admin.deleteUser(data.user.id).catch(() => {});
        return json({error:registerError.code==='23505'?'Esta persona ya tiene acceso. Actualizá el listado.':'No se pudo registrar el músico. No se habilitó su acceso.'},registerError.code==='23505'?409:500);
      }
      const {error:codeError}=await admin.rpc('reserve_numeric_musician_secret',{p_user_id:data.user.id,p_digest:digest});
      if(codeError){
        await admin.auth.admin.deleteUser(data.user.id).catch(()=>{});
        return json({error:'La contraseña ya está asignada o no se pudo registrar. Generá otra.'},409);
      }
      return json({ok:true});
    }
    if (!['suspend','restore','revoke','password','delete'].includes(body.action) ||
        typeof body.userId !== 'string' || !uuidPattern.test(body.userId) || body.userId === user.id) {
      return json({ error: 'Solicitud no válida.' }, 400);
    }
    const { data: account, error: accountError } = await admin.from('managed_musicians').select(rowFields).eq('user_id',body.userId).maybeSingle();
    if (accountError) throw accountError;
    if (!account) return json({error:'El acceso no existe.'},404);
    if(body.action==='delete'){
      if(account.status!=='revoked')return json({error:'Primero revocá el acceso antes de eliminarlo.'},409);
      // Defend against deleting any Owner, legacy or unrelated Auth account.
      const [identity,superAdmin,registry]=await Promise.all([
        admin.auth.admin.getUserById(account.user_id),
        admin.from('super_admin_users').select('user_id').eq('user_id',account.user_id).maybeSingle(),
        admin.from('managed_musicians').select('code,status').eq('user_id',account.user_id).maybeSingle()
      ]);
      if(identity.error||superAdmin.error||registry.error||superAdmin.data||registry.data?.status!=='revoked'
        ||!registry.data?.code||identity.data.user?.email!==registry.data.code+'@musicos.cfa.invalid'){
        return json({error:'No se pudo verificar una cuenta revocada de músico.'},403);
      }
      // Supabase Auth hard delete is atomic: existing foreign keys remove the
      // managed account, membership, digest, devices, sessions and activity.
      // The roster is the parent reference and remains untouched.
      const {error:deleteError}=await admin.auth.admin.deleteUser(account.user_id,false);
      if(deleteError)return json({error:'No se pudo eliminar el registro. La cuenta sigue revocada.'},500);
      const {data:remaining,error:verifyError}=await admin.from('managed_musicians').select('user_id').eq('user_id',account.user_id).maybeSingle();
      if(verifyError||remaining)return json({error:'No se pudo confirmar la eliminación. Actualizá la lista.'},500);
      return json({ok:true});
    }
    if (account.status === 'revoked') return json({error:'El acceso ya fue revocado.'},404);
    if (body.action === 'password') {
      if (!validMusicianPassword(body.code)) return json({error:'Ingresá una contraseña de 4 a 64 caracteres.'},400);
      const [digest,passwordHash]=await codeDigests(body.code);
      const {error:reserveError}=await admin.rpc('reserve_numeric_musician_secret',{p_user_id:account.user_id,p_digest:digest});
      if(reserveError)return json({error:'Esta contraseña ya está asignada. Generá otra.'},409);
      const {error}=await admin.auth.admin.updateUserById(account.user_id,{password:'Cfa!9'+passwordHash});
      await admin.rpc('finalize_numeric_musician_secret',{p_user_id:account.user_id,p_digest:digest,p_success:!error});
      if (error) return json({error:'No se pudo renovar la contraseña.'},400);
      return json({ok:true});
    }
    const next = body.action === 'suspend' ? 'suspended' : body.action === 'revoke' ? 'revoked' : 'active';
    if (next === account.status) return json({ok:true});
    // Restore authentication first; access remains blocked until database status changes.
    if (next === 'active') {
      const {error} = await admin.auth.admin.updateUserById(account.user_id,{ban_duration:'none'});
      if(error) return json({error:'No se pudo reactivar el acceso. Sigue suspendido.'},500);
    }
    const {data:changed,error:statusError} = await admin.from('managed_musicians')
      .update({status:next,updated_at:new Date().toISOString()}).eq('user_id',account.user_id).eq('status',account.status).select('user_id');
    if (statusError || !changed?.length) return json({error:'El estado cambió. Actualizá la lista y volvé a intentar.'},409);
    if (next !== 'active') {
      // RLS blocks stale tokens immediately, independent of this secondary Auth ban.
      const {error} = await admin.auth.admin.updateUserById(account.user_id,{ban_duration:'876000h'});
      if(error) return json({ok:true,warning:'El acceso ya está bloqueado en CFA; la restricción de inicio de sesión quedó pendiente.'});
    }
    return json({ok:true});
  } catch {
    // No log of request body, credentials, or token.
    return json({ error: 'No se pudo completar la solicitud. Intentá nuevamente.' }, 500);
  }
});
