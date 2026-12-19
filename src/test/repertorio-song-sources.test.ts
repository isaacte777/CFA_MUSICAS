import { describe, expect, it } from 'vitest';
import { indexSongOccurrences, updateSongOccurrence } from '@/lib/repertorio-song-sources';
import { songKey, readSavedSongs, rememberPublishedSongs, updateSavedSongCopy } from '@/lib/library-data';
import type { Service } from '@/lib/cfa-data';

const song = { name:'Ángeles cantando están', source:'CFA', lead:'', note:'A', lyrics:'[Coro]\nA\nEjemplo' };
const content: Service = {
  roles:[{name:'Voces',person:'Ana'}], voces:['Ana'], publishSchedule:false,
  sections:[{title:'Alabanza',songs:[song,{...song, source:'Otro artista'}]}, {title:'Adoración',songs:[song]}],
};
const row = {date:'2026-12-19',updatedAt:'2026-12-19T15:00:00Z',content};
describe('Orígenes del repertorio',()=>{
  it('identifies exact scoped occurrences, excluding example rows',()=>{
    const list = indexSongOccurrences([row,{...row,date:'2026-12-20',isExample:true}]).get(songKey(song));
    expect(list?.map(x=>[x.date,x.sectionIndex,x.songIndex])).toEqual([['2026-12-19',0,0],['2026-12-19',1,0]]);
    const newSong = {...song, name:'Corregida'};
    expect(updateSongOccurrence(row,list![1]!,newSong)).toEqual({
      ...content, sections:[content.sections[0],{title:'Adoración',songs:[newSong]}],
    });
    expect(updateSongOccurrence(row,list![0]!,null).sections[0]?.songs).toEqual([{...song,source:'Otro artista'}]);
    expect(row.content.sections[1]?.songs[0]).toEqual(song);
    expect(()=>updateSongOccurrence({...row,updatedAt:'otra versión'},list![0]!,null)).toThrow('Esta lista cambió');
  });

  it('removes or edits only the copy for that user and church',()=>{
    localStorage.clear();
    const published={...content,publishSchedule:true};
    rememberPublishedSongs('iglesia-1','a@example.test',published);
    rememberPublishedSongs('iglesia-2','a@example.test',published);
    updateSavedSongCopy('iglesia-1','a@example.test',songKey(song),{...song,note:'C'});
    expect(readSavedSongs('iglesia-1','a@example.test').find(copy=>songKey(copy)===songKey(song))?.note).toBe('C');
    updateSavedSongCopy('iglesia-1','a@example.test',songKey(song),null);
    expect(readSavedSongs('iglesia-1','a@example.test').some(copy=>songKey(copy)===songKey(song))).toBe(false);
    expect(readSavedSongs('iglesia-2','a@example.test').some(copy=>songKey(copy)===songKey(song))).toBe(true);
  });
});
