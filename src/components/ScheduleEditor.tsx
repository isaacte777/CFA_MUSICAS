import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Service, Song } from '@/lib/cfa-data';

type Props = { value: Service; onChange: (next: Service) => void };

function move<T>(list: T[], i: number, d: number) {
  const j = i + d; if (j < 0 || j >= list.length) return list;
  const current = list[i], target = list[j]; if (current === undefined || target === undefined) return list;
  const next = [...list]; next[i] = target; next[j] = current; return next;
}

function IconBtn({ label, onClick, children, danger }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return <Button variant="source" size="source" type="button" className={`ed-icon ${danger ? 'danger' : ''}`} aria-label={label} title={label} onClick={onClick}>{children}</Button>;
}

export function ScheduleEditor({ value, onChange }: Props) {
  const set = (patch: Partial<Service>) => onChange({ ...value, ...patch });
  const setSong = (s: number, j: number, patch: Partial<Song>) => set({ sections: value.sections.map((sec, i) => i !== s ? sec : { ...sec, songs: sec.songs.map((song, k) => k === j ? { ...song, ...patch } : song) }) });
  return <div className="ed-wrap">
    <div className="ed-grid">
      <div className="ed-col">
        <section className="ed-card"><h3>Convocados</h3>
          {value.roles.map((r, i) => <div className="ed-line ed-pair" key={i}>
            <input aria-label="Instrumento o rol" value={r.name} placeholder="Rol" onChange={e => set({ roles: value.roles.map((x, k) => k === i ? { ...x, name: e.target.value } : x) })} />
            <input aria-label={`Persona en ${r.name}`} value={r.person} placeholder="A confirmar" onChange={e => set({ roles: value.roles.map((x, k) => k === i ? { ...x, person: e.target.value } : x) })} />
            <IconBtn label="Subir músico" onClick={() => set({ roles: move(value.roles, i, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar músico" onClick={() => set({ roles: move(value.roles, i, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar músico" danger onClick={() => set({ roles: value.roles.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ roles: [...value.roles, { name: '', person: '' }] })}><Plus />Agregar músico</Button>
        </section>
        <section className="ed-card"><h3>Voces</h3>
          {value.voces.map((v, i) => <div className="ed-line" key={i}>
            <input aria-label={`Voz ${i + 1}`} value={v} placeholder="Nombre" onChange={e => set({ voces: value.voces.map((x, k) => k === i ? e.target.value : x) })} />
            <IconBtn label="Subir voz" onClick={() => set({ voces: move(value.voces, i, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar voz" onClick={() => set({ voces: move(value.voces, i, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar voz" danger onClick={() => set({ voces: value.voces.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ voces: [...value.voces, ''] })}><Plus />Agregar voz</Button>
        </section>
      </div>
      <div className="ed-col">
        {value.sections.map((sec, s) => <section className="ed-card" key={s}>
          <div className="ed-line ed-section">
            <input aria-label="Nombre de la sección" className="ed-title" value={sec.title} onChange={e => set({ sections: value.sections.map((x, k) => k === s ? { ...x, title: e.target.value } : x) })} />
            <IconBtn label="Subir sección" onClick={() => set({ sections: move(value.sections, s, -1) })}><ArrowUp /></IconBtn>
            <IconBtn label="Bajar sección" onClick={() => set({ sections: move(value.sections, s, 1) })}><ArrowDown /></IconBtn>
            <IconBtn label="Quitar sección" danger onClick={() => set({ sections: value.sections.filter((_, k) => k !== s) })}><Trash2 /></IconBtn>
          </div>
          {sec.songs.map((song, j) => <div className="ed-song" key={j}>
            <input aria-label="Canción" value={song.name} placeholder="Canción" onChange={e => setSong(s, j, { name: e.target.value })} />
            <input aria-label="Artista" value={song.source} placeholder="Artista" onChange={e => setSong(s, j, { source: e.target.value })} />
            <input aria-label="Voces de la canción" value={song.lead} placeholder="Voces" onChange={e => setSong(s, j, { lead: e.target.value })} />
            <input className="ed-link" type="url" inputMode="url" aria-label="Link de la canción" value={song.link ?? ''} placeholder="Link (YouTube, Spotify…)" onChange={e => setSong(s, j, { link: e.target.value })} />
            <input className="ed-song-note" aria-label="Nota de la canción" value={song.note} placeholder="Nota / tonalidad" onChange={e => setSong(s, j, { note: e.target.value })} />
            <details className="ed-lyrics" open={Boolean(song.lyrics) || undefined}>
              <summary>Letra{song.lyrics?.trim() ? ' · cargada' : ' · sin cargar'}</summary>
              <textarea aria-label="Letra de la canción" rows={6} maxLength={20000} value={song.lyrics ?? ''} placeholder="Pega aquí la letra de la canción" onChange={e => setSong(s, j, { lyrics: e.target.value })} />
            </details>
            <div className="ed-song-actions">
              <IconBtn label="Subir" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: move(x.songs, j, -1) } : x) })}><ArrowUp /></IconBtn>
              <IconBtn label="Bajar" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: move(x.songs, j, 1) } : x) })}><ArrowDown /></IconBtn>
              <IconBtn label="Quitar canción" danger onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: x.songs.filter((_, m) => m !== j) } : x) })}><Trash2 /></IconBtn>
            </div>
          </div>)}
          <Button variant="source" size="source" type="button" className="ed-add" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: [...x.songs, { name: '', source: '', lead: '', note: '', link: '', lyrics: '' }] } : x) })}><Plus />Agregar canción</Button>
        </section>)}
        <Button variant="source" size="source" type="button" className="ed-add ed-add-big" onClick={() => set({ sections: [...value.sections, { title: 'NUEVA SECCIÓN', songs: [] }] })}><Plus />Agregar sección</Button>
      </div>
    </div>
  </div>;
}
