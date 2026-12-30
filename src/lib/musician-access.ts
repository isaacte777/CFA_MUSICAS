import { supabase } from '@/integrations/supabase/client';
import { deviceLoginProof, PendingDeviceError } from './musician-device';

export const musicianEmailSuffix = '@musicos.cfa.invalid';
export type MusicianStatus = 'signed_out' | 'legacy' | 'active' | 'suspended' | 'revoked';
export type MusicianAccount = {
  user_id: string; church_id: string; display_name: string;
  status: 'active' | 'suspended' | 'revoked'; created_at: string; updated_at: string;
};
export function validMusicianPassword(value: string) {
  return /^\d{4,20}$/.test(value) && new Set(value).size >= 2 &&
    !'012345678901234567890123456789'.includes(value) && !'987654321098765432109876543210'.includes(value);
}
export function makeMusicianPassword() {
  let code = '';
  do {
    code = '';
    while (code.length < 12) {
      for (const n of crypto.getRandomValues(new Uint8Array(24))) {
        if(n < 250 && code.length < 12) code += String(n % 10);
      }
    }
  } while (!validMusicianPassword(code));
  return code;
}
export async function signInMusician(code:string) {
  if (!/^\d{4,20}$/.test(code)) throw new Error('Ingresá la contraseña numérica que te asignó el Owner.');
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
type Command = {action:'list'} | {action:'create';name:string;code:string} |
  {action:'suspend'|'restore'|'revoke';userId:string} | {action:'password';userId:string;code:string};
export async function manageMusicians(body: Command): Promise<{ accounts?: MusicianAccount[]; ok?: boolean; warning?:string }> {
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
