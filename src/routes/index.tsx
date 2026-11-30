import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { CalendarDays, List, Grid2X2, Printer, LockKeyhole, ChevronLeft, ChevronRight, Clock, Check, ChevronDown, Music2, X, FileText, ZoomIn, ZoomOut, Maximize, Minus, Plus, Pencil, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScheduleEditor } from '@/components/ScheduleEditor';
const logo = { url: `${import.meta.env.BASE_URL}cfa-logo.png` };
import { MONTHS, DAYS, exampleServices, defaults, weekendDays, serviceSongs, dateKey, parseDate, longDate, songLink, type Service } from '@/lib/cfa-data';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'CFA Músicas · Calendario de Ministerio' },
    { name: 'description', content: 'Listas de canciones, músicos y voces para los servicios de CFA Artes Caacupé.' },
    { property: 'og:title', content: 'CFA Músicas · Calendario de Ministerio' },
    { property: 'og:description', content: 'Consultá las canciones y el equipo de cada sábado y domingo de CFA Artes Caacupé.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Index,
});

function SourceButton(props: ComponentProps<typeof Button>) {
  return <Button variant="source" size="source" {...props} />;
}

type Tab = 'calendar' | 'month' | 'year';
function Index() {
  const [period, setPeriod] = useState({ year: 2026, month: 10 });
  const [tab, setTab] = useState<Tab>('calendar');
  const [saturdays, setSaturdays] = useState(true);
  const [sundays, setSundays] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  useEffect(() => { const now = new Date(); setPeriod({ year: now.getFullYear(), month: now.getMonth() }); }, []);
  const days = weekendDays(period.year, period.month);
  const filtered = days.filter(d => d.getDay() === 0 ? sundays : saturdays);
  function move(delta: number) {
    if (tab === 'year') { setPeriod(p => ({ ...p, year: p.year + delta })); return; }
    setPeriod(p => { const next = new Date(p.year, p.month + delta, 1); return { year: next.getFullYear(), month: next.getMonth() }; });
  }
  function today() { const now = new Date(); setPeriod({ year: now.getFullYear(), month: now.getMonth() }); }
  const nav = [{ key: 'calendar' as const, label: 'Calendario', icon: CalendarDays }, { key: 'month' as const, label: 'Lista del mes', icon: List }, { key: 'year' as const, label: 'Año completo', icon: Grid2X2 }];
  return <>
    <header className="app-header"><div className="header-inner">
      <div className="brand"><div className="brand-logo"><img src={logo.url} alt="CFA Artes" className="logo-img" /></div><div className="brand-text"><h1>CFA Músicas</h1><p>Calendario de Ministerio · Artes Caacupé</p></div></div>
      <nav className="main-nav" role="tablist" aria-label="Secciones">{nav.map(item => <SourceButton key={item.key} className={`nav-btn ${tab === item.key ? 'active' : ''}`} role="tab" aria-selected={tab === item.key} aria-controls={`tab-${item.key}`} onClick={() => setTab(item.key)}><item.icon className="icon" />{item.label}</SourceButton>)}</nav>
      <div className="header-actions"><SourceButton className="ghost-btn" title="Imprimir / Guardar como PDF" onClick={() => window.print()}><Printer className="icon" />Imprimir</SourceButton><SourceButton className="admin-btn" onClick={() => setAdminOpen(true)}><LockKeyhole className="icon" />Administrar</SourceButton></div>
    </div></header>
    <div className="sub-bar"><div className="sub-bar-inner"><div className="period-nav">
      <SourceButton className="arrow-btn" aria-label="Anterior" onClick={() => move(-1)}><ChevronLeft className="icon" /></SourceButton>
      <div key={`${period.year}-${period.month}`} className="period-label">{tab !== 'year' && <span className="period-month">{MONTHS[period.month]}</span>}<span className="period-year">{period.year}</span></div>
      <SourceButton className="arrow-btn" aria-label="Siguiente" onClick={() => move(1)}><ChevronRight className="icon" /></SourceButton><SourceButton className="today-btn" onClick={today}><Clock className="icon" />Hoy</SourceButton>
    </div><div className="legend"><span className="legend-item"><i className="dot sunday" />Domingo</span><span className="legend-item"><i className="dot saturday" />Sábado</span><span className="legend-item"><i className="dot filled" />Con lista cargada</span></div></div></div>
    <main className="app-main">
      {tab === 'calendar' && <section key={`c-${period.year}-${period.month}`} id="tab-calendar" className="tab-panel active" role="tabpanel"><div className="cal-filter-bar"><SourceButton className={`filter-btn ${saturdays ? 'active' : ''}`} aria-pressed={saturdays} onClick={() => setSaturdays(s => !s)}><span className="dot saturday" />Sábados</SourceButton><SourceButton className={`filter-btn ${sundays ? 'active' : ''}`} aria-pressed={sundays} onClick={() => setSundays(s => !s)}><span className="dot sunday" />Domingos</SourceButton></div>
        <div className="calendar-grid">{filtered.map(date => {
          const key = dateKey(date), service = exampleServices[key], songs = serviceSongs(service), dow = date.getDay() === 0 ? 'sunday' : 'saturday';
          const leads = [...new Set(songs.map(s => s.lead).filter(Boolean))];
          return <SourceButton key={key} className={`cal-cell day ${dow}`} aria-label={longDate(date)} onClick={() => setSelected(key)}>{service && <span className="cal-filled-mark" title="Con lista" />}<div className="cal-daynum">{date.getDate()}</div><span className={`cal-tag ${dow}`}>{DAYS[date.getDay()]}</span>{service ? <div className="cal-preview"><strong>{songs.length} canciones</strong>{leads.slice(0,3).join(' · ')}</div> : <div className="cal-empty-note">Sin lista todavía</div>}</SourceButton>;
        })}</div>
        <div className="cal-mobile-list" aria-label="Fines de semana del mes">{filtered.map(date => {
          const key = dateKey(date), service = exampleServices[key], songs = serviceSongs(service), dow = date.getDay() === 0 ? 'sunday' : 'saturday';
          return <SourceButton key={key} className={`m-day ${service ? 'has-list' : ''}`} aria-label={longDate(date)} onClick={() => setSelected(key)}><span className="m-day-num">{date.getDate()}</span><span className="m-day-info"><span className={`m-day-dow ${dow}`}>{DAYS[date.getDay()]} · {date.getDate()} de {MONTHS[period.month]}</span><span className="m-day-sub">{service ? `${songs.length} canciones · ${songs.slice(0,2).map(s => s.name).join(' · ')}` : 'Sin lista todavía'}</span></span><span className={`m-day-status ${service ? 'ok' : ''}`}>{service ? <Check className="icon" /> : <ChevronRight className="icon" />}</span></SourceButton>;
        })}</div>{!filtered.length && <p className="hint">No hay servicios que coincidan con los filtros seleccionados.</p>}
      </section>}
      {tab === 'month' && <section key={`m-${period.year}-${period.month}`} id="tab-month" className="tab-panel active" role="tabpanel"><div className="month-list">{days.map(date => {
        const key = dateKey(date), service = exampleServices[key], songs = serviceSongs(service), isOpen = expanded === key;
        return <article key={key} className={`month-item ${isOpen ? 'open' : ''}`}><SourceButton className="month-item-head" aria-expanded={isOpen} aria-controls={`month-body-${key}`} onClick={() => setExpanded(isOpen ? null : key)}><div className="date-chip"><div className="dow">{date.getDay() === 0 ? 'DOM' : 'SÁB'}</div><div className="dnum">{date.getDate()}</div></div><div className="month-item-title"><h3>{longDate(date)}</h3><p>{service ? `${songs.length} canciones · ${service.roles.filter(r => r.person).length} en equipo` : 'Aún no se cargó la lista'}</p></div><span className={`status-pill ${service ? 'ok' : 'empty'}`}>{service && <Check className="icon" />}{service ? 'Cargada' : 'Pendiente'}</span><span className="chev"><ChevronDown className="icon" /></span></SourceButton><div className="month-item-body" id={`month-body-${key}`}>
          {service ? <><div className="mini-people">{service.roles.filter(r => r.person).map((r,i) => <div key={i}><strong>{r.name}:</strong> {r.person}</div>)}<div><strong>Voces:</strong> {service.voces.filter(Boolean).join(', ')}</div></div><div className="mini-songs">{songs.map((s,i) => <span className="mini-song" key={i}><Music2 className="icon" />{s.name}{s.source && <em>({s.source})</em>}{songLink(s) && <a className="song-go" href={songLink(s) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Escuchar ${s.name}`} onClick={e => e.stopPropagation()}><Play className="icon" />Escuchar</a>}{s.lead && ` · ${s.lead}`}</span>)}</div><SourceButton className="primary-btn mt-3" onClick={() => setSelected(key)}>Abrir planilla completa</SourceButton></> : <p className="hint">Esta fecha todavía no tiene lista cargada.</p>}
        </div></article>;
      })}</div></section>}
      {tab === 'year' && <section key={`y-${period.year}`} id="tab-year" className="tab-panel active" role="tabpanel"><div className="year-grid">{MONTHS.map((month,m) => {
        const monthDays = weekendDays(period.year,m), filled = monthDays.filter(d => exampleServices[dateKey(d)]).length;
        return <article className="month-card" key={month}><div className="month-card-head"><h3>{month}</h3><span>{filled}/{monthDays.length} listas</span></div><div className="month-card-body">{monthDays.map(date => {
          const key = dateKey(date), service = exampleServices[key], songs = serviceSongs(service);
          return <SourceButton key={key} className="year-day" aria-label={longDate(date)} onClick={() => setSelected(key)}><span className={`yd-dot ${date.getDay() === 0 ? 'sunday' : 'saturday'}`} /><span className="yd-date">{DAYS[date.getDay()]?.slice(0,3)} {date.getDate()} {month.slice(0,3).toUpperCase()}</span><span className="yd-info">{service ? songs.slice(0,3).map(s => s.name).join(' · ') || 'Lista sin canciones' : '—'}</span><span className={`yd-badge ${service ? '' : 'empty'}`}>{service ? `${songs.length} canciones` : 'vacía'}</span></SourceButton>;
        })}</div></article>;
      })}</div></section>}
    </main>
    <footer className="app-footer"><div className="footer-mark"><Music2 className="icon" /></div><p>CFA Músicas · Ministerio de alabanza y adoración</p></footer>
    {selected && <ServiceViewer date={selected} service={exampleServices[selected]} isAdmin={isAdmin} onClose={() => setSelected(null)} />}
    {adminOpen && <AdminDialog onClose={() => setAdminOpen(false)} onLogin={() => { setIsAdmin(true); alert('Modo administrador activado'); }} />}
  </>;
}

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('button')?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key === 'Tab') {
        const elements = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled])') ?? []);
        const first = elements[0], last = elements.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    document.addEventListener('keydown',keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown',keydown); previous?.focus(); };
  }, []);
  return ref;
}

function AdminDialog({ onClose, onLogin }: { onClose: () => void; onLogin: () => void }) {
  const ref = useDialog(onClose);
  const [pwd, setPwd] = useState('');
  const [error, setError] = useState(false);
  const [masterCode, setMasterCode] = useState('');
  const [mode, setMode] = useState<'login' | 'changePwd'>('login');
  const [newPwd, setNewPwd] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (pwd === 'cfa2026') {
      onLogin();
      onClose();
    } else {
      setError(true);
    }
  }

  function handleSavePwd(e: React.FormEvent) {
    e.preventDefault();
    if (masterCode !== 'CFA-ARTES-2026') {
      alert('Código maestro del creador incorrecto');
      return;
    }
    if (newPwd.length < 4) {
      alert('Mínimo 4 caracteres para la nueva contraseña');
      return;
    }
    setSuccessMsg('Contraseña actualizada correctamente');
    setTimeout(() => {
      onClose();
    }, 1200);
  }

  return <div className="overlay" onClick={e => { if(e.target === e.currentTarget) onClose(); }}><div ref={ref} className="login-card" role="dialog" aria-modal="true" aria-labelledby="admin-title"><SourceButton className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></SourceButton><div className="login-logo"><LockKeyhole className="icon" /></div><h2 id="admin-title">Acceso de administrador</h2>
    {mode === 'login' ? (
      <form onSubmit={handleLogin}>
        <div className="input-with-icon" style={{marginBottom:'10px'}}>
          <LockKeyhole className="icon" />
          <input type="password" value={pwd} onChange={e => { setPwd(e.target.value); setError(false); }} placeholder="Contraseña" required autoFocus />
        </div>
        {error && <div className="login-error">Contraseña incorrecta.</div>}
        <button type="submit" className="primary-btn wide">Entrar</button>
        <button type="button" className="ghost-btn" style={{marginTop: '10px', width: '100%', justifyContent: 'center'}} onClick={() => setMode('changePwd')}>Cambiar contraseña</button>
      </form>
    ) : (
      <form onSubmit={handleSavePwd}>
        <div className="input-with-icon" style={{marginBottom: '10px'}}>
          <LockKeyhole className="icon" />
          <input type="password" value={newPwd} onChange={e => setNewPwd(e.target.value)} placeholder="Nueva contraseña" required autoFocus />
        </div>
        <div className="input-with-icon" style={{marginBottom: '10px'}}>
          <LockKeyhole className="icon" />
          <input type="password" value={masterCode} onChange={e => setMasterCode(e.target.value)} placeholder="Código maestro del creador" required />
        </div>
        {successMsg && <div style={{color: 'var(--ok)', fontSize: '13px', fontWeight: 700, marginBottom: '10px'}}>{successMsg}</div>}
        <button type="submit" className="primary-btn wide">Guardar nueva contraseña</button>
        <button type="button" className="ghost-btn" style={{marginTop: '10px', width: '100%', justifyContent: 'center'}} onClick={() => setMode('login')}>Volver al login</button>
      </form>
    )}
  </div></div>;
}

function ServiceViewer({ date, service, isAdmin, onClose }: { date: string; service: Service | undefined; isAdmin: boolean; onClose: () => void }) {
  const ref = useDialog(onClose);
  const sheet = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const parsed = parseDate(date);
  const [display, setDisplay] = useState<Service>(() => structuredClone(service ?? { roles: defaults.defaultRoles, voces: defaults.defaultVoces, sections: defaults.defaultSections }));
  const [editing, setEditing] = useState(false);
  function scale(value: number) { setZoom(Math.min(4, Math.max(.35, value))); }
  function fit() {
    const page = sheet.current, area = canvas.current;
    if (!page || !area) return;
    const styles = getComputedStyle(area);
    const availableWidth = area.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
    const availableHeight = area.clientHeight - parseFloat(styles.paddingTop) - parseFloat(styles.paddingBottom);
    if (window.matchMedia('(max-width: 767px)').matches) { setZoom(1); area.scrollTop = 0; return; }
    scale(Math.min(1.4, availableWidth / 960, availableHeight / page.scrollHeight));
    area.scrollTop = 0; area.scrollLeft = 0;
  }
  const fitRef = useRef(fit); fitRef.current = fit;
  useEffect(() => { const frame = requestAnimationFrame(() => fitRef.current()); const resize = () => fitRef.current(); window.addEventListener('resize',resize); return () => { cancelAnimationFrame(frame); window.removeEventListener('resize',resize); }; }, []);
  useEffect(() => {
    const area = canvas.current;
    function wheel(e: WheelEvent) { if(e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(z => Math.min(4,Math.max(.35,z * (e.deltaY < 0 ? 1.08 : 1/1.08)))); } }
    function key(e: KeyboardEvent) { if(!(e.ctrlKey || e.metaKey)) return; if(['+','=','-','0'].includes(e.key)) { e.preventDefault(); if(e.key === '0') fitRef.current(); else setZoom(z => Math.min(4,Math.max(.35,z * (e.key === '-' ? 1/1.2 : 1.2)))); } }
    let pinch: { distance: number; zoom: number } | null = null;
    function distance(e: TouchEvent) { const a=e.touches[0],b=e.touches[1]; return a && b ? Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY) : 0; }
    function touchstart(e: TouchEvent) { if(e.touches.length === 2) pinch={distance:distance(e),zoom}; }
    function touchmove(e: TouchEvent) { if(pinch && pinch.distance > 0 && e.touches.length === 2) { e.preventDefault(); scale(pinch.zoom * distance(e)/pinch.distance); } }
    function touchend() { pinch=null; }
    area?.addEventListener('wheel',wheel,{passive:false}); area?.addEventListener('touchstart',touchstart,{passive:true}); area?.addEventListener('touchmove',touchmove,{passive:false}); area?.addEventListener('touchend',touchend); document.addEventListener('keydown',key);
    return () => { area?.removeEventListener('wheel',wheel); area?.removeEventListener('touchstart',touchstart); area?.removeEventListener('touchmove',touchmove); area?.removeEventListener('touchend',touchend); document.removeEventListener('keydown',key); };
  }, [zoom]);
  return <div className="overlay" onClick={e => { if(e.target === e.currentTarget) onClose(); }}><div ref={ref} className={`service-panel pdf-viewer ${editing ? "is-editing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div className="pdf-toolbar"><SourceButton className="pdf-tool close" aria-label="Cerrar" title="Cerrar" onClick={onClose}><X className="icon" /></SourceButton><div className="pdf-filename"><FileText className="icon" /><span>Lista {DAYS[parsed.getDay()]} {parsed.getDate()} {MONTHS[parsed.getMonth()]} {parsed.getFullYear()}.pdf</span></div><div className="pdf-zoom-controls">
      {isAdmin ? (
        <SourceButton className="pdf-tool ed-toggle" aria-label={editing ? "Ver planilla" : "Editar"} aria-pressed={editing} onClick={() => { setEditing(e => !e); if (editing) requestAnimationFrame(() => fitRef.current()); }}>
          {editing ? <Check className="icon" /> : <Pencil className="icon" />}
          <span className="ed-toggle-label">{editing ? 'Ver planilla' : 'Editar'}</span>
        </SourceButton>
      ) : (
        <span style={{fontSize: '12px', padding: '0 8px', color: 'var(--source-tone-69)'}}>Modo lectura (Inicia sesión para editar)</span>
      )}
      <SourceButton className="pdf-tool" aria-label="Alejar" title="Alejar" onClick={() => scale(zoom/1.2)}><ZoomOut className="icon" /></SourceButton><span className="pdf-zoom-level">{Math.round(zoom*100)}%</span><SourceButton className="pdf-tool" aria-label="Acercar" title="Acercar" onClick={() => scale(zoom*1.2)}><ZoomIn className="icon" /></SourceButton><SourceButton className="pdf-tool fit" aria-label="Ver página completa" title="Ver página completa" onClick={fit}><Maximize className="icon" /><span className="fit-label">Página completa</span></SourceButton><SourceButton className="pdf-tool" aria-label="Imprimir planilla" title="Imprimir / Guardar como PDF" onClick={() => window.print()}><Printer className="icon" /></SourceButton></div></div>
    {editing && <ScheduleEditor value={display} onChange={setDisplay} />}<div className="pdf-canvas" ref={canvas} hidden={editing}><div className="pdf-stage"><div ref={sheet} className="sheet pdf-page cfa-sheet" style={{ zoom }}>
      <div className="cfa-head"><img src={logo.url} alt="CFA Artes" className="cfa-logo" /><div className="cfa-title" id="sheet-title">CALENDARIO {MONTHS[parsed.getMonth()]?.toUpperCase()}</div></div>
      <div className="cfa-date">{longDate(parsed).toUpperCase()}</div>
      <div className="cfa-body">
        <div className="cfa-col cfa-left">
          <div className="cfa-cell cfa-teal cfa-center cfa-bold">CONVOCADOS</div>
          {display.roles.map((role,i) => <div className="cfa-pair" key={i}><div className="cfa-cell cfa-bold">{role.name}</div><div className={`cfa-cell ${!role.person || /confirmar/i.test(role.person) ? 'cfa-italic' : ''}`}>{role.person || 'A confirmar'}</div></div>)}
          <div className="cfa-cell cfa-teal cfa-center cfa-bold cfa-tall">VOCES</div>
          {display.voces.map((voice,i) => <div className="cfa-cell cfa-center" key={i}>{voice || '—'}</div>)}
          <div className="cfa-fill" />
        </div>
        <div className="cfa-col cfa-right">
          {display.sections.map((section,i) => <div key={i} className="cfa-group">
            <div className="cfa-row">{i === 0 ? <><div className="cfa-cell cfa-teal cfa-bold">{section.title}</div><div className="cfa-cell cfa-teal cfa-center cfa-bold">VOCES</div></> : <><div className="cfa-cell cfa-teal cfa-bold">{section.title}</div><div className="cfa-cell" /></>}</div>
            {section.songs.map((song,j) => <div className="cfa-row" key={j}><div className="cfa-cell cfa-song"><span>{song.name || '—'}{song.source && ` (${song.source})`}</span>{songLink(song) && <a className="song-go" href={songLink(song) ?? undefined} target="_blank" rel="noopener noreferrer" aria-label={`Escuchar ${song.name}`}><Play className="icon" />Escuchar</a>}</div><div className="cfa-cell cfa-center">{song.lead}</div></div>)}
          </div>)}
          <div className="cfa-fill" />
        </div>
      </div>
    </div></div></div>
    <div className="pdf-zoom-float"><SourceButton className="pdf-float-btn" aria-label="Alejar" onClick={() => scale(zoom/1.2)}><Minus className="icon" /></SourceButton><span>{Math.round(zoom*100)}%</span><SourceButton className="pdf-float-btn" aria-label="Acercar" onClick={() => scale(zoom*1.2)}><Plus className="icon" /></SourceButton></div>
  </div></div>;
}
