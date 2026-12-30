import { render,screen } from '@testing-library/react';
import { it,expect,vi } from 'vitest';
const auth=vi.hoisted(()=>({musicianStatus:'active',churches:[{id:'c1',displayName:'Noé Duarte'},{id:'c2',displayName:'Otra persona'}],activeChurchId:'c1',email:'opaque-label@musicos.cfa.invalid'}));
vi.mock('@/components/AdminAuthProvider',()=>({useAdminAuth:()=>auth}));
import { MusicianProfileLink,musicianDisplayName } from '@/components/MusicianProfileLink';
it('shows compact first name, accessible full name and no credential/email',()=>{
 render(<MusicianProfileLink/>);
 const link=screen.getByRole('link',{name:'Mi cuenta: Noé Duarte'});
 expect(link).toHaveTextContent('Noé');
 expect(link).not.toHaveTextContent('Duarte');
 expect(link).not.toHaveTextContent(auth.email);
 expect(link).toHaveAttribute('title','Bienvenido, Noé Duarte');
});
it('uses the active church display name and not login email',()=>{
 expect(musicianDisplayName({...auth,activeChurchId:'c2'} as any)).toBe('Otra persona');
 expect(musicianDisplayName({...auth,churches:[]} as any)).toBe('Músico');
});
it('does not change the Owner header',()=>{
 auth.musicianStatus='legacy';render(<MusicianProfileLink/>);
 expect(screen.queryByRole('link')).not.toBeInTheDocument();
});
