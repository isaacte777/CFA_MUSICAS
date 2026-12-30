import {render,screen,fireEvent,waitFor} from '@testing-library/react';
import {describe,it,expect,vi} from 'vitest';
import {LyricsOnlyForm} from '@/components/SongForm';
describe('creative lyrics only',()=>{
 it('renders only the authorized field, strips reserved stored metadata, and sends only edited text',async()=>{
  const save=vi.fn().mockResolvedValue(undefined);
  render(<LyricsOnlyForm song={{name:'Fixture',source:'Fixture Source',lead:'Fixture',note:'A',link:'https://example.invalid',lyrics:'Placeholder\n\n[[BATERIA_VIDEO]]\nhttps://example.invalid/drums\n[[/BATERIA_VIDEO]]'}} onSave={save} onCancel={()=>{}}/>);
  const field=screen.getByLabelText('Letra y acordes');
  expect(field).toHaveValue('Placeholder');expect(screen.queryByLabelText('Nombre')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Tonalidad / Nota')).not.toBeInTheDocument();expect(screen.queryByLabelText('Link (YouTube, Spotify…)')).not.toBeInTheDocument();
  fireEvent.change(field,{target:{value:'Placeholder updated'}});fireEvent.click(screen.getByRole('button',{name:'Guardar letra y acordes'}));
  await waitFor(()=>expect(save).toHaveBeenCalledWith('Placeholder updated'));
 });
});
