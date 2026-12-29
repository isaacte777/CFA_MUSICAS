import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe,it,expect,vi } from 'vitest';
import { PendingSongReview } from '@/components/PendingSongReview';
import { serializeLibraryBackup,type LibrarySong } from '@/lib/library-data';

const auth=vi.hoisted(()=>({multiTenantReady:true,isSuperAdmin:true,loading:false,email:'owner@example.test'}));
const fns=vi.hoisted(()=>({listPendingGlobalSongs:vi.fn(),stagePendingGlobalSongs:vi.fn(),savePendingGlobalSong:vi.fn(),approvePendingGlobalSong:vi.fn(),discardPendingGlobalSong:vi.fn()}));
vi.mock('@/components/AdminAuthProvider',()=>({useAdminAuth:()=>auth}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/lib/tenant.functions',()=>fns);
vi.mock('@/components/CatalogSongEditorDialog',()=>({CatalogSongEditorDialog:()=>null}));
const sample:LibrarySong={id:'draft',name:'Canción de prueba',source:'Artista de prueba',note:'D',lead:'',link:'https://www.youtube.com/results?search_query=prueba',lyrics:'',updatedAt:0};
const unknown={...sample,id:'other',name:'Pendiente sin clave',note:''};
let rows:LibrarySong[];
let client:QueryClient;
function setup(){client=new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<QueryClientProvider client={client}><PendingSongReview onClose={vi.fn()}/></QueryClientProvider>)}
beforeEach(()=>{Object.assign(auth,{multiTenantReady:true,isSuperAdmin:true,loading:false});rows=[sample,unknown];fns.listPendingGlobalSongs.mockReset().mockImplementation(async()=>rows);fns.stagePendingGlobalSongs.mockReset().mockResolvedValue({staged:1});fns.approvePendingGlobalSong.mockReset().mockImplementation(async()=>{rows=[unknown];return{published:true}});fns.discardPendingGlobalSong.mockReset().mockImplementation(async()=>{rows=[sample];return{discarded:true}})});
afterEach(()=>{cleanup();client?.clear()});
describe('Owner pending song review',()=>{
 it('does not mount or fetch the private review for a non-owner',()=>{auth.isSuperAdmin=false;setup();expect(screen.queryByRole('region',{name:'Canciones pendientes de revisión'})).toBeNull();expect(fns.listPendingGlobalSongs).not.toHaveBeenCalled()});
 it('shows pending items privately and can filter those without a key',async()=>{setup();await screen.findByText(sample.name);fireEvent.click(screen.getByRole('button',{name:'Sin tono'}));expect(screen.queryByText(sample.name)).toBeNull();expect(screen.getByText(unknown.name)).toBeInTheDocument();expect(fns.approvePendingGlobalSong).not.toHaveBeenCalled()});
 it('stages an import without approving any song or changing the public catalog',async()=>{setup();await screen.findByText(sample.name);const json=serializeLibraryBackup({songs:[sample],people:[],roles:[]});const file=new File([json],'test.json',{type:'application/json'});Object.defineProperty(file,'text',{value:()=>Promise.resolve(json)});fireEvent.change(screen.getByLabelText('Archivo de canciones pendientes'),{target:{files:[file]}});await screen.findByText(/Ninguna se publicó/);expect(fns.stagePendingGlobalSongs).toHaveBeenCalledOnce();expect(fns.approvePendingGlobalSong).not.toHaveBeenCalled()});
 it('publishes only after explicit per-song confirmation',async()=>{setup();await screen.findByText(sample.name);fireEvent.click(screen.getByRole('button',{name:'Aprobar '+sample.name}));const dialog=await screen.findByRole('alertdialog');expect(fns.approvePendingGlobalSong).not.toHaveBeenCalled();fireEvent.click(within(dialog).getByRole('button',{name:'Publicar canción'}));await screen.findByText(/se publicó en el repertorio/);expect(fns.approvePendingGlobalSong).toHaveBeenCalledWith({data:{id:sample.id}});await waitFor(()=>expect(screen.queryByText(sample.name)).toBeNull())});
 it('discards one draft only, without calling publish',async()=>{setup();await screen.findByText(unknown.name);fireEvent.click(screen.getByRole('button',{name:'Descartar '+unknown.name}));fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button',{name:'Descartar canción'}));await screen.findByText(/se descartó sin publicarse/);expect(fns.discardPendingGlobalSong).toHaveBeenCalledWith({data:{id:unknown.id}});expect(fns.approvePendingGlobalSong).not.toHaveBeenCalled()});
});
