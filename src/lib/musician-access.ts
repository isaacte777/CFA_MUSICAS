import { supabase } from '@/integrations/supabase/client';

export const musicianCodePattern = /^[a-z0-9][a-z0-9-]{5,31}$/;
export const musicianEmailSuffix = '@musicos.cfa.invalid';
export type MusicianStatus = 'signed_out' | 'legacy' | 'active' | 'suspended' | 'revoked';
export type MusicianAccount = {
  user_id: string; church_id: string; code: string; display_name: string;
  status: 'active' | 'suspended' | 'revoked'; created_at: string; updated_at: string;
};
export function normalizeMusicianCode(code: string) { return code.trim().toLowerCase(); }
export function musicianCredentials(code: string, password: string) {
  const cleaned = normalizeMusicianCode(code);
  if (!musicianCodePattern.test(cleaned) || !password || password.length > 1024) return null;
  return { email: cleaned + musicianEmailSuffix, password };
}
export function makeMusicianCode() {
  return 'cfa-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), n => n.toString(16).padStart(2,'0')).join('');
}
export function makeMusicianPassword() {
  return 'M-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2,'0')).join('') + '!';
}
export function validMusicianPassword(value: string) {
  return value.length >= 12 && new TextEncoder().encode(value).length <= 72;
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
type Command = {action:'list'} | {action:'create';name:string;code:string;password:string} |
  {action:'suspend'|'restore'|'revoke';userId:string} | {action:'password';userId:string;password:string};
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
