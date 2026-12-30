import { CircleUserRound } from 'lucide-react';
import { useAdminAuth } from './AdminAuthProvider';
import './musician-profile.css';
export function musicianDisplayName(auth:Pick<ReturnType<typeof useAdminAuth>,'churches'|'activeChurchId'>) {
  const name=(auth.churches.find(c=>c.id===auth.activeChurchId)?.displayName??auth.churches[0]?.displayName??'').trim();
  return name||'Músico';
}
export function MusicianProfileLink() {
 const auth=useAdminAuth();
 if(auth.musicianStatus!=='active')return null;
 const name=musicianDisplayName(auth),firstName=name.split(/\s+/)[0];
 return <a className="musician-profile-link" href={`${import.meta.env.BASE_URL}admin`} title={`Bienvenido, ${name}`} aria-label={`Mi cuenta: ${name}`}>
   <CircleUserRound size={20} aria-hidden="true"/><span>{firstName}</span>
 </a>;
}
