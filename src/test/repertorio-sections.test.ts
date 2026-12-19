import { describe, expect, it } from 'vitest';
import { indexRepertoireSections } from '@/lib/repertorio-sections';
import { songKey } from '@/lib/library-data';
import type { Service } from '@/lib/cfa-data';

describe('Secciones del repertorio desde listas guardadas', () => {
  it('asigna las secciones por encabezado y permite que un tema pertenezca a varias', () => {
    const first = { name: 'El Señor', source: 'CFA', lead: '', note: '' };
    const other = { ...first, source: 'Otro ministerio' };
    const blank = { ...first, name: ' ' };
    const saved: Service = {
      roles: [], voces: [], sections: [
        { title: 'ALABANZAS', songs: [first, blank] },
        { title: 'Adoraciones — cierre', songs: [{...first,name:' EL Señor '}] },
        { title: 'Intermedio (instrumental)', songs: [other] },
        { title: 'Diezmos y ofrendas', songs: [{ ...first, name: 'Ofrenda' }] },
      ],
    };
    const demo: Service = { ...saved, sections: [{ title: 'Adoración', songs: [other] }] };
    const index = indexRepertoireSections([{ content: saved }, { content: demo, isExample: true }]);
    expect([...index.get(songKey(first))!]).toEqual(['praise', 'worship']);
    expect([...index.get(songKey(other))!]).toEqual(['interlude']);
    expect(index.size).toBe(2);
  });
});
