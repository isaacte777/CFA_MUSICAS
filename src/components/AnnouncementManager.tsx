import { useEffect, useState, type FormEvent } from 'react';
import { Megaphone, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { deleteAnnouncement, listAnnouncements, saveAnnouncement, type Announcement, type DisplayMode } from '@/lib/announcements';
import '@/components/announcements.css';

const empty = { title: '', body: '', display_mode: 'once' as DisplayMode, max_views: 3, active: true };
const modeLabel = (a: Announcement) => a.display_mode === 'once' ? 'Una sola vez' : a.display_mode === 'times' ? `${a.max_views} veces` : 'Siempre';

function describeFailure(error: unknown, fallback: string) {
  const message = typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : '';
  const normalized = message.toLowerCase();
  if (code === '42P01' || code === 'PGRST205' || normalized.includes('schema cache')) {
    return 'La tabla de avisos no está configurada en Supabase. Pídele a Lovable revisar public.announcements y sus políticas.';
  }
  if (code === '42501' || normalized.includes('row-level security') || normalized.includes('permission denied')) {
    return 'La base de datos rechazó el aviso por permisos. Verifica en Lovable que tu cuenta tenga el rol Super Admin y permiso para publicar.';
  }
  return message ? `${fallback} Detalle: ${message}${code ? ` (${code})` : ''}` : fallback;
}

/** Super Admin panel to create, edit, pause and delete announcements. */
export function AnnouncementManager() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | undefined>();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  async function load() {
    setLoading(true);
    setLoadError('');
    try { setItems(await listAnnouncements(false)); setError(''); }
    catch (cause) { setLoadError(describeFailure(cause, 'No se pudieron cargar los avisos. Comprueba tu conexión e inténtalo de nuevo.')); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) { setError('Escribe un título y un mensaje.'); return; }
    setBusy(true);
    try { await saveAnnouncement(form, editing); setForm(empty); setEditing(undefined); await load(); }
    catch (cause) { setError(describeFailure(cause, 'No se pudo guardar el aviso.')); }
    finally { setBusy(false); }
  }
  async function act(fn: () => Promise<void>) {
    setBusy(true);
    try { await fn(); await load(); } catch (cause) { setError(describeFailure(cause, 'No se pudo completar la acción.')); } finally { setBusy(false); }
  }
  return <section className="announcement-manager">
    <header className="announcement-manager-header">
      <span className="announcement-manager-icon"><Megaphone aria-hidden="true" /></span>
      <div>
        <p className="announcement-eyebrow">MENSAJES PARA USUARIOS</p>
        <h2 id="announcement-manager-title">Centro de avisos</h2>
        <p className="announcement-description">Publica novedades para quienes usan CFA Músicas.</p>
      </div>
    </header>
    {error && <p className="form-error announcement-error" role="alert">{error}</p>}
    <form className="auth-form announcement-form" onSubmit={submit}>
      <div className="announcement-section-heading">
        <div>
          <h3>{editing ? 'Editar aviso' : 'Crear un aviso'}</h3>
          <p>Completa el contenido y elige cuándo volver a mostrarlo.</p>
        </div>
      </div>
      <label htmlFor="ann-title">Título</label>
      <input id="ann-title" maxLength={160} required value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
      <label htmlFor="ann-body">Mensaje</label>
      <textarea id="ann-body" rows={4} maxLength={4000} required value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} />
      <div className="announcement-display-options">
        <div className="announcement-frequency">
          <label htmlFor="ann-mode">Frecuencia de visualización</label>
          <select id="ann-mode" value={form.display_mode} onChange={e => setForm({ ...form, display_mode: e.target.value as DisplayMode })}>
            <option value="once">Una sola vez</option>
            <option value="times">Un número de veces</option>
            <option value="always">Siempre</option>
          </select>
        </div>
        <label className={`announcement-check${form.active ? ' is-active' : ''}`}>
          <span className="announcement-check-label">Aviso activo</span>
          <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
          <span className="announcement-switch" aria-hidden="true" />
        </label>
      </div>
      {form.display_mode === 'times' && <>
        <label htmlFor="ann-times">Número de veces</label>
        <input id="ann-times" type="number" min={1} max={100} value={form.max_views} onChange={e => setForm({ ...form, max_views: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} />
      </>}
      <Button variant="source" size="source" className="primary-btn wide announcement-submit" disabled={busy}>
        <Send className="icon" aria-hidden="true" />
        {busy ? editing ? 'Guardando aviso…' : 'Publicando aviso…' : editing ? 'Guardar cambios' : 'Publicar aviso'}
      </Button>
      {editing && <Button variant="source" size="source" type="button" className="announcement-cancel" onClick={() => { setEditing(undefined); setForm(empty); }}>Cancelar edición</Button>}
    </form>
    <section className="announcement-existing" aria-labelledby="announcement-existing-title">
      <div className="announcement-section-heading">
        <div>
          <h3 id="announcement-existing-title">Avisos existentes</h3>
          <p>Administra los mensajes publicados y pausados.</p>
        </div>
        {!loading && <span className="announcement-count">{items.length}</span>}
      </div>
      {loading ? <p className="announcement-list-state" role="status">Cargando avisos…</p> : loadError ? <div className="announcement-load-error" role="alert">
        <p>{loadError}</p>
        <Button variant="source" size="source" type="button" className="announcement-action" disabled={busy} onClick={() => void load()}>Reintentar</Button>
      </div> : items.length ? <ul className="announcement-list">
        {items.map(a => <li key={a.id}>
          <div className="announcement-item-copy">
            <strong>{a.title}</strong>
            <p>{a.body}</p>
          </div>
          <div className="announcement-item-meta">
            <span className={`announcement-status${a.active ? ' is-active' : ' is-paused'}`}>{a.active ? 'Activo' : 'Pausado'}</span>
            <span>{modeLabel(a)}</span>
          </div>
          <div className="announcement-item-actions">
            <Button variant="source" size="source" type="button" className="announcement-action" disabled={busy} onClick={() => { setEditing(a.id); setForm({ title: a.title, body: a.body, display_mode: a.display_mode, max_views: a.max_views, active: a.active }); }}>Editar</Button>
            <Button variant="source" size="source" type="button" className="announcement-action" disabled={busy} onClick={() => act(() => saveAnnouncement({ ...a, active: !a.active }, a.id))}>{a.active ? 'Pausar' : 'Activar'}</Button>
            <Button variant="source" size="source" type="button" className="announcement-action is-danger" disabled={busy} onClick={() => { if (confirm('¿Eliminar este aviso?')) void act(() => deleteAnnouncement(a.id)); }}>Eliminar</Button>
          </div>
        </li>)}
      </ul> : <p className="announcement-list-state">Todavía no hay avisos. Publica el primero con el formulario.</p>}
    </section>
  </section>;
}
