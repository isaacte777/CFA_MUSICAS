import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(()=>({
  auth:{email:'',isAdmin:false,isChurchAdmin:false,isSuperAdmin:false,loading:false,error:'',musicianStatus:'signed_out',churches:[],refresh:vi.fn()},
  signIn:vi.fn(), signOut:vi.fn(), invoke:vi.fn(), rpc:vi.fn(), pathname:'/',
}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{signInWithPassword:mocks.signIn,signOut:mocks.signOut},functions:{invoke:mocks.invoke},rpc:mocks.rpc}}));
vi.mock('@/components/AdminAuthProvider',()=>({useAdminAuth:()=>mocks.auth}));
vi.mock('@tanstack/react-router',async(importOriginal)=>({...await importOriginal<typeof import('@tanstack/react-router')>(),useRouterState:()=>mocks.pathname}));
import { AdminDialog } from '@/components/AdminDialog';
import { MusicianAccessGate } from '@/components/MusicianAccessGate';
import { MusicianAccounts } from '@/components/MusicianAccounts';
import { checkMusicianStatus, musicianCredentials, makeMusicianCode, makeMusicianPassword, validMusicianPassword } from '@/lib/musician-access';
const account={user_id:'22222222-2222-4222-8222-222222222222',church_id:'11111111-1111-4111-8111-111111111111',code:'cfa-demo',display_name:'Músico de prueba',status:'active',created_at:'',updated_at:''};
function renderOwner(){const client = new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<QueryClientProvider client={client}><MusicianAccounts /></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();sessionStorage.clear();Object.assign(mocks.auth,{email:'',isAdmin:false,isChurchAdmin:false,isSuperAdmin:false,loading:false,error:'',musicianStatus:'signed_out',churches:[]});mocks.pathname='/';mocks.invoke.mockImplementation(async(_name,opts)=>opts.body.action==='list'?{data:{accounts:[account]},error:null}:{data:{ok:true},error:null});});
afterEach(cleanup);
describe('musician authentication',()=>{
  it('uses a normalized code and a separate password, not a local flag',async()=>{
    mocks.signIn.mockResolvedValue({error:null});
    render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
    fireEvent.change(screen.getByLabelText('Código personal'),{target:{value:'CFA-DEMO'}});
    fireEvent.change(screen.getByLabelText('Contraseña'),{target:{value:'private-test-password'}});
    fireEvent.click(screen.getByRole('button',{name:'Iniciar sesión'}));
    await waitFor(()=>expect(mocks.signIn).toHaveBeenCalledWith({email:'cfa-demo@musicos.cfa.invalid',password:'private-test-password'}));
    expect(mocks.auth.refresh).toHaveBeenCalled();
  });
  it('preserves the existing owner email sign-in option',()=>{
    render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
    fireEvent.click(screen.getByRole('button',{name:'Administrador'}));
    expect(screen.getByLabelText('Correo electrónico')).toBeVisible();
  });
  it('shows the principal login before the app, permits explicit read-only visitor choice',()=>{
    render(<MusicianAccessGate><p>Public view</p></MusicianAccessGate>);
    expect(screen.queryByText('Public view')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:/continuar como visitante/i}));
    expect(screen.getByText('Public view')).toBeVisible();
  });
  it('blocks a suspended musician, even with a visitor preference',()=>{
    sessionStorage.setItem('cfa-readonly-visitor','true');
    Object.assign(mocks.auth,{email:'cfa-demo@musicos.cfa.invalid',musicianStatus:'suspended',error:'Tu acceso está suspendido.'});
    render(<MusicianAccessGate><p>Protected view</p></MusicianAccessGate>);
    expect(screen.queryByText('Protected view')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('suspendido');
  });
  it('admits a verified owner and never requires a new code from legacy accounts',()=>{
    Object.assign(mocks.auth,{email:'legacy@example.test',musicianStatus:'legacy',isSuperAdmin:true});
    render(<MusicianAccessGate><p>Owner view</p></MusicianAccessGate>);
    expect(screen.getByText('Owner view')).toBeVisible();
  });
  it('fails closed when the remote status cannot be verified',async()=>{
    mocks.rpc.mockResolvedValue({data:null,error:{message:'network'}});
    await expect(checkMusicianStatus()).rejects.toThrow();
    mocks.rpc.mockResolvedValue({data:'revoked',error:null});
    await expect(checkMusicianStatus()).resolves.toBe('revoked');
  });
  it('generates valid nontrivial credentials and rejects malformed codes',()=>{
    expect(musicianCredentials('wrong@domain.test','test')).toBeNull();
    expect(musicianCredentials(makeMusicianCode(), 'test')).not.toBeNull();
    expect(validMusicianPassword(makeMusicianPassword())).toBe(true);
    expect(validMusicianPassword('123456')).toBe(false);
  });
});
describe('Owner access management',()=>{
  it('does not render or request accounts for a non-owner',()=>{
    renderOwner();expect(screen.queryByText('Acceso de músicos')).not.toBeInTheDocument();expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it('creates an access with independent credentials, returning only the one-time display',async()=>{
    mocks.auth.isSuperAdmin=true;renderOwner();
    fireEvent.click(screen.getByRole('button',{name:'Nuevo músico'}));
    fireEvent.change(screen.getByLabelText('Nombre del músico'),{target:{value:'Nuevo ejemplo'}});
    fireEvent.change(screen.getByLabelText('Código personal'),{target:{value:'CFA-EXAMPLE'}});
    fireEvent.change(screen.getByLabelText('Contraseña'),{target:{value:'test-strong-password'}});
    fireEvent.click(screen.getByRole('button',{name:'Crear acceso'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('manage-musicians',{body:{action:'create',name:'Nuevo ejemplo',code:'cfa-example',password:'test-strong-password'}}));
    await waitFor(()=>expect(screen.getByText('test-strong-password')).toBeVisible());
    fireEvent.click(screen.getByRole('button',{name:'Listo'}));
    expect(screen.queryByText('test-strong-password')).not.toBeInTheDocument();
  });
  it('requires confirmation before changing the access state',async()=>{
    mocks.auth.isSuperAdmin=true;renderOwner();
    await screen.findByText('Músico de prueba');
    fireEvent.click(screen.getByRole('button',{name:'Revocar acceso de Músico de prueba'}));
    expect(screen.getByRole('alertdialog')).toBeVisible();
    expect(mocks.invoke).not.toHaveBeenCalledWith('manage-musicians',{body:{action:'revoke',userId:account.user_id}});
    fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('manage-musicians',{body:{action:'revoke',userId:account.user_id}}));
  });
});
