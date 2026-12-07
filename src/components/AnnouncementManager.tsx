import { useEffect, useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { deleteAnnouncement, listAnnouncements, saveAnnouncement, type Announcement, type DisplayMode } from '@/lib/announcements';
import '@/components/announcements.css';

const empty = { title: '', body: '', display_mode: 'once' as DisplayMode, max_views: 3, active: true };
const modeLabel = (a: Announcement) => a.display_mode === 'once' ? 'Una sola vez' : a.display_mode === 'times' ? `${a.max_views} veces` : 'Siempre';

/** Super Admin panel to create, edit, pause and delete announcements. */
export function AnnouncementManager() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | undefined>();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function load() {
    try { setItems(await listAnnouncements(false)); setError(''); }
    catch { setError('No se pudieron cargar los avisos.'); }
  }
  useEffect(() => { void load(); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) { setError('Escribe un título y un mensaje.'); return; }
    setBusy(true);
    try { await saveAnnouncement(form, editing); setForm(empty); setEditing(undefined); await load(); }
    catch { setError('No se pudo guardar el aviso.'); }
    finally { setBusy(false); }
  }
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); await load(); } catch { setError('No se pudo completar la acción.'); } finally { setBusy(false); }
  }
  return <section className="announcement-manager">
    <h2>Avisos para usuarios</h2>
    {error && <p className="form-error" role="alert">{error}</p>}
    <form className="auth-form" onSubmit={submit}>
      <label htmlFor="ann-title">Título</label>
      <input id="ann-title" maxLength={160} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
      <label htmlFor="ann-body">Mensaje</label>
      <textarea id="ann-body" rows={4} maxLength={4000} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
      <label htmlFor="ann-mode">¿Cuántas veces se muestra?</label>
      <select id="ann-mode" value={form.display_mode} onChange={e => setForm({ ...form, display_mode: e.target.value as DisplayMode })}>
        <option value="once">Una sola vez</option>
        <option value="times">Un número de veces</option>
        <option value="always">Siempre</option>
      </select>
      {form.display_mode === 'times' && <>
        <label htmlFor="ann-times">Número de veces</label>
        <input id="ann-times" type="number" min={1} max={100} value={form.max_views} onChange={e => setForm({ ...form, max_views: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} />
      </>}
      <label className="announcement-check"><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> Activo</label>
      <Button variant="source" size="source" className="primary-btn wide announcement-submit" disabled={busy}>
        <Send className="icon" aria-hidden="true" />
        {busy ? editing ? 'Guardando aviso…' : 'Publicando aviso…' : editing ? 'Guardar cambios' : 'Publicar aviso'}
      </Button>
      {editing && <Button variant="source" size="source" type="button" className="account-link" onClick={() => { setEditing(undefined); setForm(empty); }}>Cancelar edición</Button>}
    </form>
    <ul className="announcement-list">
      {items.map(a => <li key={a.id}>
        <strong>{a.title}</strong>
        <span>{modeLabel(a)} · {a.active ? 'Activo' : 'Pausado'}</span>
        <div>
          <Button variant="source" size="source" type="button" className="account-link" disabled={busy} onClick={() => { setEditing(a.id); setForm({ title: a.title, body: a.body, display_mode: a.display_mode, max_views: a.max_views, active: a.active }); }}>Editar</Button>
          <Button variant="source" size="source" type="button" className="account-link" disabled={busy} onClick={() => act(() => saveAnnouncement({ ...a, active: !a.active }, a.id))}>{a.active ? 'Pausar' : 'Activar'}</Button>
          <Button variant="source" size="source" type="button" className="account-link" disabled={busy} onClick={() => { if (confirm('¿Eliminar este aviso?')) void act(() => deleteAnnouncement(a.id)); }}>Eliminar</Button>
        </div>
      </li>)}
    </ul>
  </section>;
}
