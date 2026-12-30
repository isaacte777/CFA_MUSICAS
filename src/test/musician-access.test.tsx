import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(()=>({
  auth:{email:'',isAdmin:false,isChurchAdmin:false,isSuperAdmin:false,loading:false,error:'',musicianStatus:'signed_out',churches:[],refresh:vi.fn()},
  signIn:vi.fn(), setSession:vi.fn(), signOut:vi.fn(), invoke:vi.fn(), rpc:vi.fn(), pathname:'/',
}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{auth:{signInWithPassword:mocks.signIn,setSession:mocks.setSession,signOut:mocks.signOut},functions:{invoke:mocks.invoke},rpc:mocks.rpc}}));
vi.mock('@/lib/musician-device',()=>({deviceLoginProof:async()=>({action:'login',deviceKey:'fixture-public',challenge:'fixture-challenge',signature:'fixture-signature'}),PendingDeviceError:class extends Error{constructor(code:string){super('Pendiente '+code)}},listMusicianDevices:async()=>[],changeMusicianDevice:async()=>{}}));
vi.mock('@/components/AdminAuthProvider',()=>({useAdminAuth:()=>mocks.auth}));
vi.mock('@tanstack/react-router',async(importOriginal)=>({...await importOriginal<typeof import('@tanstack/react-router')>(),useRouterState:()=>mocks.pathname}));
import { AdminDialog } from '@/components/AdminDialog';
import { MusicianAccessGate } from '@/components/MusicianAccessGate';
import { musicianSessionExpired } from '@/lib/musician-session';
import { MusicianAccounts } from '@/components/MusicianAccounts';
import { checkMusicianStatus, makeMusicianPassword, validMusicianPassword } from '@/lib/musician-access';
const account={user_id:'22222222-2222-4222-8222-222222222222',church_id:'11111111-1111-4111-8111-111111111111',code:'cfa-demo',display_name:'Músico de prueba',status:'active',created_at:'',updated_at:''};
function renderOwner(){const client = new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<QueryClientProvider client={client}><MusicianAccounts /></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();sessionStorage.clear();Object.assign(mocks.auth,{email:'',isAdmin:false,isChurchAdmin:false,isSuperAdmin:false,loading:false,error:'',musicianStatus:'signed_out',churches:[]});mocks.pathname='/';mocks.invoke.mockImplementation(async(_name,opts)=>opts.body.action==='list'?{data:{accounts:[account]},error:null}:{data:{ok:true},error:null});});
afterEach(cleanup);
describe('musician authentication',()=>{
  it('uses exactly one numeric password and sets a server-issued session',async()=>{
    mocks.invoke.mockResolvedValue({data:{access_token:'fixture-access',refresh_token:'fixture-refresh'},error:null});
    mocks.setSession.mockResolvedValue({error:null});
    render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
    expect(screen.queryByLabelText('Código personal')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Correo electrónico')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Contraseña'),{target:{value:'4827'}});
    fireEvent.click(screen.getByRole('button',{name:'Iniciar sesión'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('musician-login',{body:{code:'4827',action:'login',deviceKey:'fixture-public',challenge:'fixture-challenge',signature:'fixture-signature'}}));
    expect(mocks.setSession).toHaveBeenCalledWith({access_token:'fixture-access',refresh_token:'fixture-refresh'});
  });
  it('preserves letter case, Unicode and punctuation in the musician login',async()=>{
    mocks.invoke.mockResolvedValue({data:{access_token:'fixture-access',refresh_token:'fixture-refresh'},error:null});
    mocks.setSession.mockResolvedValue({error:null});
    render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
    const input=screen.getByLabelText('Contraseña');
    fireEvent.change(input,{target:{value:' Ña!9 ' }});
    expect(input).toHaveValue(' Ña!9 ');
    expect(input).not.toHaveAttribute('inputmode','numeric');
    fireEvent.click(screen.getByRole('button',{name:'Mostrar contraseña'}));
    expect(input).toHaveAttribute('type','text');
    fireEvent.click(screen.getByRole('button',{name:'Iniciar sesión'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('musician-login',{body:{code:' Ña!9 ',action:'login',deviceKey:'fixture-public',challenge:'fixture-challenge',signature:'fixture-signature'}}));
  });
  it('uses native password manager semantics and captures autofilled DOM value on submit',async()=>{
    const original=Object.getOwnPropertyDescriptor(window,'PasswordCredential');
    const originalCred=Object.getOwnPropertyDescriptor(navigator,'credentials');
    const store=vi.fn().mockResolvedValue(undefined);
    class TestCredential {constructor(public data:unknown){}}
    Object.defineProperty(window,'PasswordCredential',{configurable:true,value:TestCredential});
    Object.defineProperty(navigator,'credentials',{configurable:true,value:{store}});
    try {
      mocks.invoke.mockResolvedValue({data:{access_token:'fixture-access',refresh_token:'fixture-refresh'},error:null});
      mocks.setSession.mockResolvedValue({error:null});
      render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
      const input=screen.getByLabelText('Contraseña') as HTMLInputElement;
      expect(input).toHaveAttribute('autocomplete','current-password');
      expect(input).toHaveAttribute('name','password');
      const username=input.form!.querySelector('[autocomplete=username]');
      expect(username).toHaveAttribute('name','username');
      input.value='Ab#9'; // Simulate manager that sets the DOM without onChange.
      fireEvent.submit(input.form!);
      await waitFor(()=>expect(store).toHaveBeenCalledTimes(1));
      expect(mocks.invoke).toHaveBeenCalledWith('musician-login',{body:{code:'Ab#9',action:'login',deviceKey:'fixture-public',challenge:'fixture-challenge',signature:'fixture-signature'}});
      expect(store.mock.calls[0][0].data).toEqual({id:'Músico CFA',name:'Músico CFA',password:'Ab#9'});
    }finally{
      if(original)Object.defineProperty(window,'PasswordCredential',original);else delete (window as any).PasswordCredential;
      if(originalCred)Object.defineProperty(navigator,'credentials',originalCred);else delete (navigator as any).credentials;
    }
  });
  it('shows the pending device code without assigning a session',async()=>{
    mocks.invoke.mockResolvedValue({data:{pending:true,request_code:'ABCD1234'},error:null});
    render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
    fireEvent.change(screen.getByLabelText('Contraseña'),{target:{value:'4827'}});
    fireEvent.click(screen.getByRole('button',{name:'Iniciar sesión'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('ABCD1234');
    expect(mocks.setSession).not.toHaveBeenCalled();
  });
  it('preserves the existing owner email sign-in option',()=>{
    render(<AdminDialog initialMode="musician" onClose={()=>{}} />);
    fireEvent.click(screen.getByRole('button',{name:'Administrador'}));
    expect(screen.getByLabelText('Correo electrónico')).toBeVisible();
  });
  it('shows the principal login and disallows visitor access',()=>{
    render(<MusicianAccessGate><p>Public view</p></MusicianAccessGate>);
    expect(screen.queryByText('Public view')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/continuar como visitante/i})).not.toBeInTheDocument();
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
    expect(validMusicianPassword('4827')).toBe(true);
    expect(validMusicianPassword('123')).toBe(false);
    expect(validMusicianPassword(makeMusicianPassword())).toBe(true);
    expect(validMusicianPassword('123456')).toBe(true);
    expect(validMusicianPassword('Ab#9')).toBe(true);
    expect(validMusicianPassword(' Ña! ')).toBe(true);
    expect(validMusicianPassword('a'.repeat(64))).toBe(true);
    expect(validMusicianPassword('a'.repeat(65))).toBe(false);
    expect(validMusicianPassword('    ')).toBe(false);
    expect(validMusicianPassword('abc\n')).toBe(false);
    expect(validMusicianPassword('🎸🎸')).toBe(false);
  });
});
describe('Owner access management',()=>{
  it('does not render or request accounts for a non-owner',()=>{
    renderOwner();expect(screen.queryByText('Acceso de músicos')).not.toBeInTheDocument();expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it('creates an access with mixed password, returning only the one-time display',async()=>{
    mocks.auth.isSuperAdmin=true;renderOwner();
    fireEvent.click(screen.getByRole('button',{name:'Nuevo músico'}));
    fireEvent.change(screen.getByLabelText('Nombre del músico'),{target:{value:'Nuevo ejemplo'}});
    const input=screen.getByLabelText('Contraseña');
    fireEvent.change(input,{target:{value:'Aa!9'}});
    expect(input).toHaveAttribute('type','password');
    fireEvent.click(screen.getByRole('button',{name:'Mostrar contraseña'}));
    expect(input).toHaveAttribute('type','text');
    expect(input).toHaveValue('Aa!9');
    fireEvent.click(screen.getByRole('button',{name:'Ocultar contraseña'}));
    expect(input).toHaveAttribute('type','password');
    fireEvent.click(screen.getByRole('button',{name:'Crear acceso'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('manage-musicians',{body:{action:'create',name:'Nuevo ejemplo',code:'Aa!9'}}));
    await waitFor(()=>expect(screen.getByText('Aa!9')).toBeVisible());
    fireEvent.click(screen.getByRole('button',{name:'Listo'}));
    expect(screen.queryByText('Aa!9')).not.toBeInTheDocument();
  });
  it('reveals only the current replacement password, never retrieves a stored secret',async()=>{
    mocks.auth.isSuperAdmin=true;renderOwner();
    await screen.findAllByText('Músico de prueba');
    fireEvent.click(screen.getByRole('button',{name:'Renovar contraseña de Músico de prueba'}));
    const input=screen.getByLabelText('Nueva contraseña');
    fireEvent.change(input,{target:{value:'B#2z'}});
    fireEvent.click(screen.getByRole('button',{name:'Mostrar nueva contraseña'}));
    expect(input).toHaveAttribute('type','text');expect(input).toHaveValue('B#2z');
    fireEvent.click(screen.getByRole('button',{name:'Guardar contraseña'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('manage-musicians',{body:{action:'password',userId:account.user_id,code:'B#2z'}}));
  });
  it('requires confirmation before changing the access state',async()=>{
    mocks.auth.isSuperAdmin=true;renderOwner();
    await screen.findAllByText('Músico de prueba');
    fireEvent.click(screen.getByRole('button',{name:'Revocar acceso de Músico de prueba'}));
    expect(screen.getByRole('alertdialog')).toBeVisible();
    expect(mocks.invoke).not.toHaveBeenCalledWith('manage-musicians',{body:{action:'revoke',userId:account.user_id}});
    fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));
    await waitFor(()=>expect(mocks.invoke).toHaveBeenCalledWith('manage-musicians',{body:{action:'revoke',userId:account.user_id}}));
  });
});

it('expires at five minutes but not before, even after a paused timer',()=>{expect(musicianSessionExpired(299999,{lastActive:0})).toBe(false);expect(musicianSessionExpired(300000,{lastActive:0})).toBe(true);expect(musicianSessionExpired(300000,{lastActive:10000})).toBe(false);expect(musicianSessionExpired(2,{lastActive:0,expired:true})).toBe(true);});
