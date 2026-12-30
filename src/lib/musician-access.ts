import { supabase } from '@/integrations/supabase/client';
import { deviceLoginProof, PendingDeviceError } from './musician-device';

export const musicianEmailSuffix = '@musicos.cfa.invalid';
export type MusicianStatus = 'signed_out' | 'legacy' | 'active' | 'suspended' | 'revoked';
export type MusicianAccount = {
  user_id: string; church_id: string; display_name: string; roster_person_id?:string|null;
  status: 'active' | 'suspended' | 'revoked'; created_at: string; updated_at: string;
};
export function validMusicianPassword(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim()) return false;
  const characters=Array.from(value);
  return characters.length>=4 && characters.length<=64 && !/[\u0000-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(value);
}
export function makeMusicianPassword() {
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@';
  return Array.from(crypto.getRandomValues(new Uint8Array(14)),n=>alphabet[n & 63]).join('');
}
export async function signInMusician(code:string) {
  if (!validMusicianPassword(code)) throw new Error('Ingresá la contraseña que te asignó el Owner (mínimo 4 caracteres).');
  const proof=await deviceLoginProof();
  const {data,error}=await supabase.functions.invoke('musician-login',{body:{code,...proof}});
  if(!error&&data?.pending===true&&typeof data.request_code==='string')throw new PendingDeviceError(data.request_code);
  if (error || !data?.access_token || !data?.refresh_token) throw new Error('Contraseña no válida o acceso no habilitado. Consultá al Owner.');
  const {error:sessionError}=await supabase.auth.setSession({access_token:data.access_token,refresh_token:data.refresh_token});
  if(sessionError) throw new Error('No se pudo iniciar sesión. Intentá nuevamente.');
}
export async function checkMusicianStatus(): Promise<MusicianStatus> {
  // RPC is deliberately not part of generated legacy types.
  const rpc = supabase.rpc.bind(supabase) as unknown as (name: string) => Promise<{data: unknown; error: unknown}>;
  const { data, error } = await rpc('musician_access_status');
  if (error || !['legacy','active','suspended','revoked','signed_out'].includes(String(data))) {
    throw new Error('No se pudo verificar el acceso.');
  }
  return data as MusicianStatus;
}
export type RosterAccessPerson={id:string;church_id:string;name:string;repertoire_functions:string[];creative_lyrics_access?:boolean};
type Command = {action:'list';churchId?:string} | {action:'create';name:string;code:string;rosterPersonId?:string;churchId?:string} | {action:'link';userId:string;rosterPersonId:string} |
  {action:'suspend'|'restore'|'revoke'|'delete';userId:string} | {action:'password';userId:string;code:string};
export async function manageMusicians(body: Command): Promise<{ accounts?: MusicianAccount[]; roster?:RosterAccessPerson[]; churchId?:string; ok?: boolean; warning?:string }> {
  const { data, error } = await supabase.functions.invoke('manage-musicians', { body });
  if (error) {
    let detail = '';
    try {
      const response = (error as { context?: Response }).context;
      if (response instanceof Response) {
        const payload = await response.json();
        if (typeof payload.error === 'string') detail = payload.error;
      }
    } catch { /* generic error below */ }
    throw new Error(detail || 'No se pudo administrar el acceso. Verificá tu sesión.');
  }
  if (!data || (body.action === 'list' ? !Array.isArray(data.accounts) : data.ok !== true)) {
    throw new Error('No se recibió una respuesta válida.');
  }
  return data;
}
