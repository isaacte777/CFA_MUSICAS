import { render,screen,fireEvent,waitFor } from '@testing-library/react';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { it,expect,vi } from 'vitest';
const mock=vi.hoisted(()=>({list:vi.fn(),change:vi.fn()}));
vi.mock('@/lib/musician-device',()=>({listMusicianDevices:mock.list,changeMusicianDevice:mock.change}));
import { MusicianDevices } from '@/components/MusicianDevices';
it('shows pending request code and requires owner confirmation before approving',async()=>{
 mock.list.mockResolvedValue([{id:'d1',user_id:'m1',status:'pending',request_code:'ABCD1234',requested_at:'2026-12-30T12:00:00Z'}]);
 mock.change.mockResolvedValue(undefined);
 render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MusicianDevices accounts={[{user_id:'m1',church_id:'church',display_name:'Fixture',status:'active',created_at:'',updated_at:''}]}/></QueryClientProvider>);
 await screen.findByText(/ABCD1234/);
 fireEvent.click(screen.getByRole('button',{name:'Autorizar'}));
 expect(screen.getByRole('alertdialog')).toBeVisible();
 expect(mock.change).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Confirmar'}));
 await waitFor(()=>expect(mock.change).toHaveBeenCalledWith('m1','d1','approve'));
});
