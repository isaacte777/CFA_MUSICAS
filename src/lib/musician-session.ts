export const MUSICIAN_BACKGROUND_TIMEOUT=5*60*1000;
const keyPrefix='cfa-musician-session-v1:';
export type SessionStamp={lastActive:number;expired?:boolean};
export function musicianSessionExpired(now:number,stamp:SessionStamp|null):boolean {
  return Boolean(stamp&&(stamp.expired||now-stamp.lastActive>=MUSICIAN_BACKGROUND_TIMEOUT));
}
export function sessionIdentity(jwt:string,userId:string) {
  try {
    const value=jwt.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    const claim=JSON.parse(atob(value.padEnd(Math.ceil(value.length/4)*4,'=')));
    if(typeof claim.session_id==='string')return claim.session_id;
  } catch { /* local tracking only, not auth */ }
  return userId;
}
const memory=new Map<string,SessionStamp>();
export function readSessionStamp(id:string):SessionStamp|null {
  try {
    const raw=localStorage.getItem(keyPrefix+id);
    if(raw) {
      const value=JSON.parse(raw);
      if(Number.isFinite(value.lastActive))return value;
    }
  }catch { /* fallback for disabled storage */ }
  return memory.get(id)??null;
}
export function writeSessionStamp(id:string,stamp:SessionStamp) {
  memory.set(id,stamp);
  try {localStorage.setItem(keyPrefix+id,JSON.stringify(stamp));}catch { /* memory fallback */ }
}
