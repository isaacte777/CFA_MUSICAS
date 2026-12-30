import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe,it,expect,vi } from 'vitest';
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('@/integrations/supabase/client',()=>({supabase:{rpc}}));
import { activeSeconds, reportMusicianActivity, ACTIVITY_IDLE_LIMIT } from '@/lib/musician-activity';
import { MusicianActivity } from '@/components/MusicianActivity';
describe('first-party musician usage',()=>{
 it('uses only actual time elapsed, capped at 15 seconds, excludes idle time',()=>{
   expect(activeSeconds(0,7000,0)).toBe(7);
   expect(activeSeconds(0,500000,0)).toBe(15);
   expect(activeSeconds(ACTIVITY_IDLE_LIMIT-3000,ACTIVITY_IDLE_LIMIT+7000,0)).toBe(3);
   expect(activeSeconds(ACTIVITY_IDLE_LIMIT+1000,ACTIVITY_IDLE_LIMIT+15000,0)).toBe(0);
 });
 it('submits a duration with no user identity, content or input data',async()=>{
   rpc.mockResolvedValue({error:null});
   await reportMusicianActivity('Repertorio','Fixture',0);expect(rpc).not.toHaveBeenCalled();
   await reportMusicianActivity('Repertorio','Fixture',8);
   expect(rpc).toHaveBeenCalledWith('record_musician_activity',{p_section:'Repertorio',p_song:'Fixture',p_seconds:8});
 });
 it('shows overall stats and allows filtering per musician',async()=>{
   rpc.mockResolvedValue({data:{musicians:[{user_id:'a',display_name:'Ejemplo A',active_seconds:180,practice_seconds:120,sessions:2,days:1},{user_id:'b',display_name:'Ejemplo B',active_seconds:60,practice_seconds:0,sessions:1,days:1}],detail:[{user_id:'a',day:'2026-12-30',section:'Repertorio',song:'Canción ejemplo',seconds:120},{user_id:'b',day:'2026-12-30',section:'Calendario',song:'',seconds:60}]},error:null});
   render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MusicianActivity/></QueryClientProvider>);
   await screen.findByText('4 min');
   fireEvent.change(screen.getByLabelText('Músico'),{target:{value:'a'}});
   expect(screen.getByText('3 min')).toBeInTheDocument();
   expect(screen.queryByText('Calendario')).not.toBeInTheDocument();
   expect(screen.getByText('Canción ejemplo')).toBeInTheDocument();
 });
});
