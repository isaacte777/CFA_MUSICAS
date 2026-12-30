import { createFileRoute, Link, useBlocker, useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { CalendarDays, List, Grid2X2, Printer, LockKeyhole, ChevronLeft, ChevronRight, Clock, Check, ChevronDown, Music2, X, FileText, ZoomIn, ZoomOut, Maximize, Minus, Plus, Pencil, Save, Trash2, Copy, RotateCcw, Library, PlugZap, AudioLines, Building2, MessageSquare, EyeOff, Image, Users } from 'lucide-react';
import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useAdminAuth } from '@/components/AdminAuthProvider';
import { useDialog } from '@/lib/use-dialog';
import { hasBackPanel } from '@/lib/use-back-panel';
import { servicesOptions } from '@/lib/services-query';
import { saveService, deleteService, hidePastServices } from '@/lib/services.functions';
import { Button } from '@/components/ui/button';
import { ScheduleEditor } from '@/components/ScheduleEditor';
import { SongLyricsButton } from '@/components/SongLyrics';
import type { SongEditor } from '@/components/SongForm';
import { RepertorioContent } from '@/routes/repertorio';
import { ChurchesPage } from '@/routes/iglesias';
import { setActivitySection } from '@/lib/musician-activity';
import { MusicianProfileLink } from '@/components/MusicianProfileLink';
import { MusicianAccounts } from '@/components/MusicianAccounts';
import { PlaybackPanel } from '@/components/PlaybackPanel';
import { MusicAssistant } from '@/components/MusicAssistant';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cfaLogoUrl } from '@/lib/brand';
import { MONTHS, DAYS, defaults, emptyServiceTemplate, weekendDays, serviceSongs, dateKey, parseDate, longDate, songLink, isServicePublished, unpublishedServiceMessage, type Service } from '@/lib/cfa-data';
import { recordService, recordSavedServices, rememberPublishedSongs } from '@/lib/library-data';
import { APP_BACK_EVENT } from '@/lib/app-back-navigation';
import { exportSheetAsImage, exportSheetAsPdf } from '@/lib/export-sheet';
import { useServiceWeekend, serviceWeekend, serviceWeekendPeriod, weekendDateForYear } from '@/hooks/use-service-weekend';
import { WeekendJump } from '@/components/WeekendJump';
import { useOnline } from '@/hooks/use-online';
import { lastPublicCalendar, publicListsReady, readPublicLists, rememberCalendar } from '@/lib/offline-services';
import { CloudCheck, WifiOff } from 'lucide-react';
import { HolidayLights } from '@/components/HolidayLights';
import './offline.css';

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

function ServiceDayButton({ date, highlighted, children, 'aria-description': description, ...props }: ComponentProps<typeof Button> & {
  date: Date;
  highlighted: boolean | undefined;
}) {
  return (
    <SourceButton {...props} aria-label={longDate(date)} aria-description={[highlighted && 'Este fin de semana', description].filter(Boolean).join('. ') || undefined}>
      {children}
      {highlighted && (
        <svg className="weekend-halo" aria-hidden="true" focusable="false">
          <rect width="100%" height="100%" pathLength="100" />
          <g>
            <rect className="halo-trail" width="100%" height="100%" pathLength="100" />
            <rect className="halo-light" width="100%" height="100%" pathLength="100" />
          </g>
        </svg>
      )}
    </SourceButton>
  );
}

function AnnouncementAction() {
  return (
    <SourceButton asChild className="admin-btn message-btn">
      <a href={`${import.meta.env.BASE_URL}admin`} aria-label="Dejar mensaje" title="Dejar mensaje">
        <MessageSquare className="icon" />
        <span>Dejar mensaje</span>
      </a>
    </SourceButton>
  );
}

type Tab = 'calendar' | 'year' | 'repertorio' | 'playback' | 'churches' | 'musicians';
type MainLocation = {
  tab: Tab;
  period: { year: number; month: number } | null;
  dayFilter: 'sunday' | 'saturday';
  repertoireTab: 'songs' | 'people';
  selected: string | null;
};
const calendarStart: MainLocation = {
  tab: 'calendar', period: null, dayFilter: 'sunday', repertoireTab: 'songs', selected: null,
};
const mainHistoryKey = 'cfaCalendarView';
type CalendarHistoryEntry = { depth: number; view: MainLocation };
function readCalendarEntry(state: object) {
  return (state as { [mainHistoryKey]?: CalendarHistoryEntry })[mainHistoryKey];
}

function Index() {
  const { history } = useRouter();
  const initial = useRef(readCalendarEntry(history.location.state)?.view ?? calendarStart).current;
  const weekend = useServiceWeekend();
  const [browsingPeriod, setPeriod] = useState<MainLocation['period']>(initial.period);

  const [tab, setTab] = useState<Tab>(initial.tab);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [dayFilter, setDayFilter] = useState<MainLocation['dayFilter']>(initial.dayFilter);
  const [repertoireTab, setRepertoireTab] = useState<MainLocation['repertoireTab']>(initial.repertoireTab);
  const [selected, setSelected] = useState<string | null>(initial.selected);
  const selectedDate = selected ? parseDate(selected) : null;
  // Keep the active sheet's year loaded over midnight; return to the upcoming
  // service month when it closes, unless the visitor is manually browsing.
  const automaticPeriod = serviceWeekendPeriod(weekend ?? serviceWeekend(new Date()), tab === 'calendar' ? dayFilter : 'sunday');
  const period = browsingPeriod ?? (selectedDate ? {year: selectedDate.getFullYear(), month: selectedDate.getMonth()} : automaticPeriod);
  const jumpDate = tab === 'year' ? weekendDateForYear(weekend, period.year) : undefined;
  const auth = useAdminAuth();
  useEffect(()=>{switch(tab){case 'year':setActivitySection('Año completo');break;case 'repertorio':setActivitySection(repertoireTab==='people'?'Convocados':'Repertorio');break;case 'playback':setActivitySection('Playback');break;default:setActivitySection('Calendario');}},[tab,repertoireTab]);
  useEffect(() => {
    if (!auth.loading && ((tab === 'musicians' && !auth.isSuperAdmin) || (tab === 'churches' && auth.musicianStatus === 'active'))) setTab('calendar');
  }, [auth.loading, auth.isSuperAdmin, auth.musicianStatus, tab]);
  const assistantKey = JSON.stringify(['cfa-music-chat', auth.activeChurchId, auth.email]);
  const queryClient = useQueryClient();
  const hidePast = useServerFn(hidePastServices);
  const [hidePastBusy, setHidePastBusy] = useState(false);
  const [hidePastError, setHidePastError] = useState('');
  const [hidePastMessage, setHidePastMessage] = useState('');
  const online = useOnline();
  const churchId = auth.multiTenantReady ? auth.activeChurchId : null;
  // A remembered church selects a public copy only. It never grants access.
  const savedChurch = !online && !churchId ? lastPublicCalendar() : null;
  const options = servicesOptions(period.year, churchId, auth.isAdmin);
  const { data: rows } = useSuspenseQuery(savedChurch ? {
    ...options,
    queryKey: ['offline-calendar', savedChurch.id, period.year],
    queryFn: () => readPublicLists(period.year, savedChurch.id),
  } : options);
  const cachedAt = rows[0]?.cachedAt;
  const offline = !online || Boolean(cachedAt);
  const emptyLabel = offline ? 'Sin copia guardada' : 'Sin lista todavía';
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    if (!offline && rows.some(row => !row.isExample && row.content.publishSchedule)) {
      void publicListsReady(period.year, churchId).then(available => {
        if (!cancelled) setReady(available);
      });
    }
    return () => { cancelled = true; };
  }, [offline, period.year, churchId, rows]);
  useEffect(() => {
    if (!offline && !auth.loading && !auth.error) {
      rememberCalendar(auth.churches.find(item => item.id === churchId) ?? null);
    }
  }, [offline, auth.loading, auth.error, auth.churches, churchId]);
  useEffect(() => { if (auth.isAdmin && !auth.multiTenantReady) recordSavedServices(rows); }, [rows, auth.isAdmin, auth.multiTenantReady]);
  const services: Record<string, Service> = Object.fromEntries(rows.map(row => [row.date, row.content]));
  const versions = Object.fromEntries(rows.map(row => [row.date, row.updatedAt]));
  const examples = Object.fromEntries(rows.map(row => [row.date, Boolean(row.isExample)]));
  function monthDates(year: number, month: number) {
    const dates = new Map(weekendDays(year, month).map(day => [dateKey(day), day]));
    for (const row of rows) { const day = parseDate(row.date); if (day.getFullYear() === year && day.getMonth() === month) dates.set(row.date, day); }
    return [...dates.values()].sort((a,b) => a.getTime() - b.getTime());
  }
  const [expanded, setExpanded] = useState<string | null>(null);
  const applyView = useCallback((view: MainLocation) => {
    setTab(view.tab);
    setPeriod(view.period);
    setDayFilter(view.dayFilter);
    setRepertoireTab(view.repertoireTab);
    setSelected(view.selected);
    setMobileToolsOpen(false);
  }, []);
  const currentView: MainLocation = { tab, period: browsingPeriod, dayFilter, repertoireTab, selected };
  function openView(next: Partial<MainLocation>) {
    const { href, state } = history.location;
    const depth = readCalendarEntry(state)?.depth ?? 0;
    const view = { ...currentView, ...next };
    // Same URL, separate browser entries. Android's WebView and mobile browsers
    // can go back even when a tab swap never opened a new page.
    history.replace(href, { ...state, [mainHistoryKey]: { depth, view: currentView } });
    history.flush();
    history.push(href, { ...state, [mainHistoryKey]: { depth: depth + 1, view } });
    history.flush();
    applyView(view);
  }
  function openTab(nextTab: Tab) {
    if (nextTab === tab) return;
    openView({ tab: nextTab });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function openRepertoireTab(next: MainLocation['repertoireTab']) {
    if (next !== repertoireTab) openView({ repertoireTab: next });
  }
  function openService(day: string) {
    openView({ selected: day });
  }
  function replaceServiceDate(date: string) {
    const localDate = parseDate(date);
    const next = { ...currentView, period: { year: localDate.getFullYear(), month: localDate.getMonth() }, selected: date };
    const { href, state } = history.location;
    const entry = readCalendarEntry(state);
    if (entry) {
      history.replace(href, { ...state, [mainHistoryKey]: { ...entry, view: next } }, { ignoreBlocker: true });
      history.flush();
    }
    applyView(next);
  }
  function closeService() {
    const entry = readCalendarEntry(history.location.state);
    if (entry?.depth && entry.view.selected === selected) history.back({ ignoreBlocker: true });
    else setSelected(null);
  }
  useEffect(() => {
    let view = JSON.stringify(readCalendarEntry(history.location.state));
    return history.subscribe(({ action, location }) => {
      const entry = readCalendarEntry(location.state);
      const next = JSON.stringify(entry);
      // Closing a chat or another window must not reset the active calendar view.
      if (action.type !== 'PUSH' && action.type !== 'REPLACE' && view !== next) {
        applyView(entry?.view ?? calendarStart);
      }
      view = next;
    });
  }, [history, applyView]);
  useEffect(() => {
    function handleAppBack(event: Event) {
      // A focused sheet or a nested modal gets its own Back action before the section.
      if (event.defaultPrevented || selected || hasBackPanel(history.location.state) ||
          document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]')) return;
      if (mobileToolsOpen) {
        setMobileToolsOpen(false);
        event.preventDefault();
        return;
      }
      if (readCalendarEntry(history.location.state)?.depth) {
        event.preventDefault();
        history.back();
        return;
      }
      if (tab !== 'calendar') {
        setTab('calendar');
        event.preventDefault();
      }
    }
    window.addEventListener(APP_BACK_EVENT, handleAppBack);
    return () => window.removeEventListener(APP_BACK_EVENT, handleAppBack);
  }, [history, mobileToolsOpen, selected, tab]);
  const days = monthDates(period.year, period.month);
  const filtered = days.filter(d => (d.getDay() === 0 ? 'sunday' : d.getDay() === 6 ? 'saturday' : '') === dayFilter);
  const weekendDateCount = days.filter(d => d.getDay() === 0 || d.getDay() === 6).length;
  function move(delta: number) {
    const next = new Date(period.year, period.month + (tab === 'year' ? 12 * delta : delta), 1);
    setPeriod({ year: next.getFullYear(), month: next.getMonth() });
  }
  function today() { setPeriod(null); }
  async function hidePastMonths() {
    setHidePastError('');
    setHidePastMessage('');
    const churchId = auth.multiTenantReady ? auth.activeChurchId : null;
    if (auth.multiTenantReady && !churchId) {
      setHidePastError('Selecciona una iglesia antes de ocultar sus planillas.');
      return;
    }
    const now = new Date();
    const beforeDate = dateKey(new Date(now.getFullYear(), now.getMonth(), 1));
    const monthLabel = `${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    if (!window.confirm(`Se ocultarán para los usuarios todas las planillas anteriores a ${monthLabel}. El contenido se conservará y podrás volver a publicar cada fecha. ¿Continuar?`)) return;
    setHidePastBusy(true);
    try {
      const { hiddenCount } = await hidePast({ data: { beforeDate, churchId } });
      await queryClient.invalidateQueries({ queryKey: ['services'] });
      setHidePastMessage(hiddenCount === 0
        ? 'No había planillas guardadas publicadas de meses anteriores.'
        : `Se ocultaron ${hiddenCount} planilla${hiddenCount === 1 ? '' : 's'} de meses anteriores. El contenido se conservó.`);
    } catch (cause) {
      setHidePastError(cause instanceof Error ? cause.message : 'No se pudieron ocultar las planillas pasadas.');
    } finally {
      setHidePastBusy(false);
    }
  }
  const nav = [{ key: 'calendar' as const, label: 'Calendario', icon: CalendarDays }, { key: 'year' as const, label: 'Año completo', icon: Grid2X2 }, { key: 'repertorio' as const, label: 'Repertorio', icon: Library }, { key: 'playback' as const, label: 'Playback', icon: PlugZap }];
  const hasChurchSwitcher = auth.multiTenantReady && auth.churches.length > 0 && (auth.musicianStatus!=='active' || auth.churches.length>1);
  const hasAdminHeaderMenu = auth.isAdmin && (hasChurchSwitcher || (auth.multiTenantReady && Boolean(auth.email)));
  return <>
    <div className="cfa-holiday-header-shell">
    <header className="app-header cfa-holiday-header"><div className={`header-inner ${hasAdminHeaderMenu ? 'has-admin-dropdown' : ''}`}>
      <div className="brand"><div className="brand-logo"><img src={cfaLogoUrl} alt="CFA Artes" className="logo-img" /></div><div className="brand-text"><h1>CFA ARTES</h1><p>Calendario de Ministerio · Artes Caacupé</p></div><div className="mobile-header-tools" role="group" aria-label="Acciones rápidas">
        {auth.isSuperAdmin && <SourceButton className="admin-btn musician-nav-link" aria-label="Acceso de músicos" title="Acceso de músicos" aria-pressed={tab === 'musicians'} onClick={() => openTab('musicians')}><Users className="icon" /></SourceButton>}
        {auth.isSuperAdmin && <AnnouncementAction />}
        {auth.musicianStatus==='active' ? <MusicianProfileLink/> : <SourceButton asChild className={`admin-btn ${auth.isAdmin ? "is-admin" : ""}`}><a href={`${import.meta.env.BASE_URL}admin`} aria-label={auth.isAdmin ? "Administradores" : auth.email ? "Mi cuenta" : "Ingresar"} title={auth.isAdmin ? "Administradores" : auth.email ? "Mi cuenta" : "Ingresar"}><LockKeyhole className="icon" /></a></SourceButton>}
      </div></div>
      <nav className="main-nav section-dock" aria-label="Secciones">
        <div className="main-nav-tabs" role="tablist" aria-label="Secciones principales">
          <span
            className="nav-selection"
            aria-hidden="true"
            hidden={tab === 'churches' || tab === 'musicians'}
            style={{ transform: `translateX(${nav.findIndex(item => item.key === tab) * 100}%)` }}
          />
          {nav.map(item => (
            <SourceButton
              key={item.key}
              className={`nav-btn ${tab === item.key ? 'active' : ''}`}
              role="tab"
              aria-label={item.label}
              title={item.label}
              aria-selected={tab === item.key}
              aria-controls={`tab-${item.key}`}
              onClick={() => openTab(item.key)}
            >
              <span className="nav-symbol" aria-hidden="true">
                <item.icon className="icon" />
                {item.key === 'playback' && <AudioLines className="icon nav-wave" />}
              </span>
              <span className="nav-label">{item.label}</span>
              {item.key === 'year' && <span className="nav-short" aria-hidden="true">Anual</span>}
            </SourceButton>
          ))}
        </div>
      </nav>
      <div id="mobile-header-tools" className={`header-actions ${auth.isAdmin ? 'admin-actions' : 'public-actions'} ${auth.isAdmin && mobileToolsOpen ? 'mobile-tools-open' : ''} ${!auth.isAdmin && hasChurchSwitcher ? 'has-church-switcher' : ''}`}>
        {hasChurchSwitcher && <div className="church-switcher">
          <Building2 className="icon" aria-hidden="true" />
          <span className="church-label">Iglesia</span>
          <Select value={auth.activeChurchId ?? ''} onValueChange={auth.setActiveChurch}>
            <SelectTrigger aria-label="Iglesia activa" className="church-select-trigger"><SelectValue placeholder="Elegir iglesia" /></SelectTrigger>
            <SelectContent align="end" sideOffset={8} className="church-select-content">
              {auth.churches.map(church => <SelectItem key={church.id} value={church.id} className="church-select-item">{church.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>}
        <div className="header-tools" role="group" aria-label="Herramientas">
        {auth.multiTenantReady && auth.email && auth.musicianStatus !== 'active' && <button type="button" className={`church-manage-link ${tab === 'churches' ? 'active' : ''}`} aria-label="Administrar iglesias" title="Administrar iglesias" aria-pressed={tab === 'churches'} onClick={() => openTab('churches')}><Building2 className="icon" /><span className="church-link-label">Iglesias</span></button>}
        {auth.isSuperAdmin && <button type="button" className={`church-manage-link ${tab === 'musicians' ? 'active' : ''}`} aria-label="Acceso de músicos" title="Acceso de músicos" aria-pressed={tab === 'musicians'} onClick={() => openTab('musicians')}><Users className="icon" /><span className="church-link-label">Músicos</span></button>}
        {auth.isSuperAdmin && <AnnouncementAction />}
        {auth.musicianStatus==='active' ? <MusicianProfileLink/> : <SourceButton asChild className={`admin-btn ${auth.isAdmin ? "is-admin" : ""}`}><a href={`${import.meta.env.BASE_URL}admin`} aria-label={auth.isAdmin ? "Administradores" : auth.email ? "Mi cuenta" : "Ingresar"} title={auth.isAdmin ? "Administradores" : auth.email ? "Mi cuenta" : "Ingresar"}><LockKeyhole className="icon" /><span className="admin-label-full">{auth.isAdmin ? "Administradores" : auth.email ? "Mi cuenta" : "Ingresar"}</span><span className="admin-label-short">Admin</span></a></SourceButton>}
        </div>
      </div>
      {hasAdminHeaderMenu && <SourceButton
        className="mobile-tools-toggle"
        aria-label={mobileToolsOpen ? 'Ocultar controles' : 'Mostrar controles'}
        aria-expanded={mobileToolsOpen}
        aria-controls="mobile-header-tools"
        onClick={() => setMobileToolsOpen(open => !open)}
      >
        <ChevronDown className="icon" aria-hidden="true" />
      </SourceButton>}
    </div></header>
    <HolidayLights />
    </div>
    {(tab === 'calendar' || tab === 'year') && <div className="sub-bar"><div className="sub-bar-inner"><div className="period-nav">
      <SourceButton className="arrow-btn" aria-label="Anterior" onClick={() => move(-1)}><ChevronLeft className="icon" /></SourceButton>
      <div key={`${period.year}-${period.month}`} className="period-label">{tab !== 'year' && <span className="period-month">{MONTHS[period.month]}</span>}<span className="period-year">{period.year}</span></div>
      <SourceButton className="arrow-btn" aria-label="Siguiente" onClick={() => move(1)}><ChevronRight className="icon" /></SourceButton><SourceButton className="today-btn" onClick={today}><Clock className="icon" />Hoy</SourceButton>
    </div><div className="legend"><span className="legend-item"><i className="dot sunday" />Domingo</span><span className="legend-item"><i className="dot saturday" />Sábado</span><span className="legend-item"><Check className="legend-check" aria-hidden="true" />Con lista cargada</span></div></div></div>}
    <main className="app-main">
      {offline && (tab === 'calendar' || tab === 'year') && (
        <div className="offline-calendar" role="status">
          <WifiOff aria-hidden="true" size={18} />
          <span><strong>{online ? 'Sin sincronizar' : 'Sin conexión'}</strong>
            {savedChurch && ` · ${savedChurch.name}`}
            {cachedAt
              ? ` · Copia del ${new Date(cachedAt).toLocaleString('es-PY', { dateStyle: 'short', timeStyle: 'short' })}`
              : rows.length ? ' · Solo lectura' : ` · No hay listas guardadas de ${period.year} en este dispositivo.`}
          </span>
        </div>
      )}
      {!offline && auth.isAdmin && (tab === 'calendar' || tab === 'year') && <>
        <div className="calendar-admin-bar">
          <div><strong>Calendario de servicios</strong><span>Administrador</span></div>
          <div className="calendar-admin-actions">
            <SourceButton className="hide-past-btn" disabled={hidePastBusy || (auth.multiTenantReady && !auth.activeChurchId)} onClick={() => void hidePastMonths()}>
              <EyeOff className="icon" />{hidePastBusy ? 'Ocultando…' : 'Ocultar meses pasados'}
            </SourceButton>
            <SourceButton className="primary-btn" onClick={() => { const day = days.find(d => !services[dateKey(d)]) ?? new Date(period.year, period.month + 1, 1); openService(dateKey(day)); }}><Plus className="icon" />Nueva lista</SourceButton>
          </div>
        </div>
        {hidePastError && <p className="form-error" role="alert">{hidePastError}</p>}
        {hidePastMessage && <p className="form-success" role="status">{hidePastMessage}</p>}
      </>}
      {tab === 'calendar' && <section key={`c-${period.year}-${period.month}`} id="tab-calendar" className="tab-panel active" role="tabpanel"><div className="cal-toolbar"><div className="cal-month-heading"><h2>Servicios del mes</h2><span>{weekendDateCount} {weekendDateCount === 1 ? 'fecha' : 'fechas'}</span></div><div className="cal-filter-bar"><div className="day-toggle" role="group" aria-label="Filtrar por día"><SourceButton className={`filter-btn ${dayFilter === 'sunday' ? 'active' : ''}`} aria-pressed={dayFilter === 'sunday'} onClick={() => setDayFilter('sunday')}><span className="dot sunday" />Domingos</SourceButton><SourceButton className={`filter-btn ${dayFilter === 'saturday' ? 'active' : ''}`} aria-pressed={dayFilter === 'saturday'} onClick={() => setDayFilter('saturday')}><span className="dot saturday" />Sábados</SourceButton></div></div></div>
        <div className="calendar-grid">{filtered.map(date => {
          const key = dateKey(date), service = services[key], songs = serviceSongs(service), dow = date.getDay() === 0 ? 'sunday' : 'saturday';
          const published = isServicePublished(service);
          const showSchedule = auth.isAdmin || published;
          const showStatus = Boolean(service && (auth.isAdmin || published));
          const leads = showSchedule ? [...new Set(songs.map(s => s.lead).filter(Boolean))] : [];
          return <ServiceDayButton key={key} date={date} highlighted={weekend?.dates.has(key)} className={`cal-cell day ${dow}`} onClick={() => openService(key)}>
            <span className="cal-day-heading">
              <span className="cal-daynum">{date.getDate()}</span>
              <span className="cal-day-title">{DAYS[date.getDay()]}<small>{MONTHS[period.month]} {period.year}</small></span>
              <ChevronRight className="icon cal-open" aria-hidden="true" />
            </span>
            <span className="cal-status">
              {showStatus ? <span className="cal-loaded-label"><Check className="icon" />Lista cargada</span> : <span className="cal-empty-note">{emptyLabel}</span>}
              {auth.isAdmin && service && <span className="cal-count">{songs.length} {songs.length === 1 ? 'canción' : 'canciones'}</span>}
            </span>
            {auth.isAdmin && leads.length > 0 && <span className="cal-preview">{leads.slice(0,3).join(' · ')}</span>}
          </ServiceDayButton>;
        })}</div>
        <div className="cal-mobile-list" aria-label="Fines de semana del mes">{filtered.map(date => {
          const key = dateKey(date), service = services[key], songs = serviceSongs(service), dow = date.getDay() === 0 ? 'sunday' : 'saturday';
          const published = isServicePublished(service);
          const showStatus = Boolean(service && (auth.isAdmin || published));
          const summary = auth.isAdmin && !offline
            ? service ? `${songs.length} canciones · ${songs.slice(0,2).map(s => s.name).join(' · ')}` : 'Sin lista todavía'
            : null;
          return <ServiceDayButton key={key} date={date} highlighted={weekend?.dates.has(key)} className={`m-day ${showStatus ? 'has-list' : ''}`} onClick={() => openService(key)}><span className="m-day-num">{date.getDate()}</span><span className="m-day-info"><span className={`m-day-dow ${dow}`}>{DAYS[date.getDay()]} · {MONTHS[period.month]}</span><span className="m-day-sub">{summary ?? (showStatus ? 'Lista cargada' : emptyLabel)}</span></span><span className={`m-day-status ${showStatus ? 'ok' : ''}`}>{showStatus ? <Check className="icon" /> : <ChevronRight className="icon" />}</span></ServiceDayButton>;
        })}</div>{!filtered.length && <p className="hint">No hay servicios que coincidan con los filtros seleccionados.</p>}
      </section>}
      {tab === 'year' && <section key={`y-${period.year}`} id="tab-year" className="tab-panel active" role="tabpanel"><div className="year-grid">{MONTHS.map((month,m) => {
        const monthDays = monthDates(period.year,m);
        const visibleList = (service: Service | undefined) => Boolean(service && (auth.isAdmin || isServicePublished(service)));
        const filled = monthDays.filter(d => visibleList(services[dateKey(d)])).length;
        return <article className="month-card" key={month}><div className="month-card-head"><h3>{month}</h3><span>{filled}/{monthDays.length} listas</span></div><div className="month-card-body">{monthDays.map(date => {
          const key = dateKey(date), service = services[key], songs = serviceSongs(service);
          const hasList = visibleList(service);
          const scheduleInfo = auth.isAdmin
            ? service ? songs.slice(0,3).map(s => s.name).join(' · ') || 'Lista sin canciones' : '—'
            : '';
          const scheduleBadge = auth.isAdmin
            ? service ? `${songs.length} canciones` : 'vacía'
            : '';
          return <ServiceDayButton key={key} date={date} highlighted={weekend?.dates.has(key)} id={`year-day-${key}`} className="year-day" aria-description={hasList ? 'Lista cargada' : undefined} onClick={() => openService(key)}>
            <span className={`yd-dot ${date.getDay() === 0 ? 'sunday' : 'saturday'}`} />
            <span className="yd-date">{DAYS[date.getDay()]?.slice(0,3)} {date.getDate()} {month.slice(0,3).toUpperCase()}</span>
            {auth.isAdmin && <><span className="yd-info">{scheduleInfo}</span><span className={`yd-badge ${service ? '' : 'empty'}`}>{scheduleBadge}</span></>}
            {hasList && <span className="yd-list-status" aria-hidden="true"><Check className="icon" /></span>}
          </ServiceDayButton>;
        })}</div></article>;
      })}</div></section>}
      {jumpDate && <WeekendJump key={jumpDate} date={jumpDate} />}
      {!offline && ready && (tab === 'calendar' || tab === 'year') && (
        <p className="offline-ready" role="status">
          <CloudCheck size={16} aria-hidden="true" /> Listas publicadas disponibles sin conexión
        </p>
      )}
      {tab === 'repertorio' && <section id="tab-repertorio" className="tab-panel active" role="tabpanel"><RepertorioContent inline serviceYear={period.year} activeTab={repertoireTab} onActiveTabChange={openRepertoireTab} /></section>}
      {tab === 'playback' && <section id="tab-playback" className="tab-panel active" role="tabpanel"><PlaybackPanel inline year={period.year} /></section>}
      {tab === 'musicians' && auth.isSuperAdmin && <section id="tab-musicians" className="tab-panel active" role="region"><MusicianAccounts /></section>}
      {tab === 'churches' && auth.musicianStatus !== 'active' && <section id="tab-churches" className="tab-panel active" role="tabpanel"><ChurchesPage inline /></section>}
      <MusicAssistant key={assistantKey} memoryKey={assistantKey} rows={rows} year={period.year} />
    </main>
    <footer className="app-footer">
      <div className="footer-mark" aria-hidden="true"><Music2 className="icon" /></div>
      <p>
        <span className="footer-name">CFA ARTES</span>
        <span className="footer-divider" aria-hidden="true"> · </span>
        <span>Ministerio de alabanza y adoración</span>
      </p>
    </footer>
    {selected && <ServiceViewer key={`${churchId}:${selected}`} offline={offline} date={selected} service={services[selected]} version={versions[selected] ?? null} isExample={examples[selected] ?? false} isAdmin={!offline && (auth.multiTenantReady ? auth.isChurchAdmin : auth.isAdmin)} churchId={auth.multiTenantReady ? auth.activeChurchId : null} legacyMode={!auth.multiTenantReady} onClose={closeService} onSaved={replaceServiceDate} />}
  </>;
}

function ServiceViewer({ offline, date, service, version, isExample, isAdmin, churchId, legacyMode, onClose, onSaved }: { offline: boolean; date: string; service: Service | undefined; version: string | null; isExample: boolean; isAdmin: boolean; churchId: string | null; legacyMode: boolean; onClose: () => void; onSaved: (key: string) => void }) {
  const [changed, setChanged] = useState(false);
  const [targetDate, setTargetDate] = useState(date);
  const [copyDate, setCopyDate] = useState('');
  const [copyOpen, setCopyOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const save = useServerFn(saveService), remove = useServerFn(deleteService);
  const { email } = useAdminAuth();
  const queryClient = useQueryClient();
  const confirmClose = () => !changed || window.confirm('Hay cambios sin guardar. ¿Descartarlos y cerrar?');
  function close() { if (!busy && confirmClose()) onClose(); }
  useBlocker({
    disabled: !changed && !busy,
    shouldBlockFn: () => busy || !confirmClose(),
    enableBeforeUnload: changed || busy,
  });
  const ref = useDialog(close);
  const sheet = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const parsed = parseDate(targetDate);
  const [display, setDisplay] = useState<Service>(() => structuredClone(service ?? { roles: defaults.defaultRoles, voces: defaults.defaultVoces, sections: defaults.defaultSections, publishSchedule: false }));
  const showSchedule = isAdmin || service?.publishSchedule === true;
  const sheetContent = isAdmin ? display : showSchedule && service ? service : emptyServiceTemplate();
  const lyricSongs = serviceSongs(sheetContent);
  function lyricSongIndex(sectionIndex: number, songIndex: number) {
    const precedingSections = sheetContent.sections.slice(0, sectionIndex).reduce((count, section) => count + section.songs.filter(song => song.name).length, 0);
    const precedingSongs = sheetContent.sections[sectionIndex]?.songs.slice(0, songIndex).filter(song => song.name).length ?? 0;
    return precedingSections + precedingSongs;
  }
  const [editing, setEditing] = useState(isAdmin && !service);
  const originalVersion = useRef(version);
  useEffect(() => {
    if (isAdmin && !changed && !editing && !busy) {
      originalVersion.current = version;
      setDisplay(structuredClone(service ?? { roles: defaults.defaultRoles, voces: defaults.defaultVoces, sections: defaults.defaultSections, publishSchedule: false }));
    }
  }, [isAdmin, service, version, changed, editing, busy]);
  async function saveList(content: Service, destination: string, expectedUpdatedAt: string | null) {
    const result = await save({ data: { date: destination, content, originalDate: expectedUpdatedAt ? date : null, expectedUpdatedAt, churchId } });
    if (legacyMode) recordService(content);
    else if (churchId && email) rememberPublishedSongs(churchId, email, content);
    await queryClient.invalidateQueries({ queryKey: ['services'] });
    await queryClient.ensureQueryData(servicesOptions(parseDate(result.date).getFullYear(), churchId, isAdmin));
    return result;
  }
  function serviceSongEditor(index: number): SongEditor | undefined {
    if (!isAdmin || offline || !lyricSongs[index]) return;
    const expectedUpdatedAt = originalVersion.current;
    const scope = `Lista del ${longDate(parsed)}`;
    return {
      scope: changed ? `${scope} · Guarda la lista para conservar los cambios.` : scope,
      categoryFallbackLabel: 'Según la sección',
      saveLabel: changed ? 'Aplicar a la lista' : isExample ? 'Guardar borrador' : 'Guardar cambios',
      async save(input) {
        // Use the same ordered, non-empty rows as the arrows, even for repeated titles.
        const next = structuredClone(display);
        const selected = serviceSongs(next)[index];
        if (!selected) throw new Error('No se encontró la canción en esta lista.');
        Object.assign(selected, input);
        if (changed) {
          setDisplay(next);
          setMessage('');
          return;
        }
        setBusy(true);
        setError('');
        try {
          const content = isExample ? { ...next, publishSchedule: false } : next;
          await saveList(content, date, isExample ? null : expectedUpdatedAt);
          setDisplay(content);
          setMessage('Canción guardada');
        } finally {
          setBusy(false);
        }
      },
    };
  }
  async function persist(copy = false) {
    setError(''); setMessage(''); setBusy(true);
    try {
      // Las listas de ejemplo (que no existen en la BD) se guardan como INSERT nuevo,
      // sin optimistic lock: si se enviaran originalDate/expectedUpdatedAt, la función
      // save_service buscaría una fila que no existe y fallaría con "La lista cambió".
      const saveAsNew = copy || isExample;
      const content = saveAsNew ? { ...display, publishSchedule: false } : display;
      const result = await saveList(content, copy ? copyDate : targetDate, saveAsNew ? null : originalVersion.current);
      setChanged(false); setCopyOpen(false);
      setEditing(false); setMessage('Lista guardada'); onSaved(result.date);
      requestAnimationFrame(() => fitRef.current());
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar. Tus cambios siguen aquí.'); }
    finally { setBusy(false); }
  }
  async function erase() {
    if (!service || !version || !window.confirm('¿Eliminar esta lista completa? Esta acción no se puede deshacer.')) return;
    setBusy(true); setError('');
    try { await remove({ data: { date, updatedAt: version, churchId } }); await queryClient.invalidateQueries({ queryKey: ['services'] }); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar la lista.'); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (!isAdmin) setEditing(false); }, [isAdmin]);
  function scale(value: number) { setZoom(Math.min(4, Math.max(.35, value))); }

  // Exportación de la planilla como imagen y PDF, tal como se ve en la página.
  const [exporting, setExporting] = useState(false);
  const sheetFilename = `Lista ${DAYS[parsed.getDay()]} ${parsed.getDate()} ${MONTHS[parsed.getMonth()]} ${parsed.getFullYear()}`;
  async function doExport(kind: 'image' | 'pdf') {
    const node = sheet.current;
    if (!node || exporting) return;
    setExporting(true); setError('');
    try {
      // Pausar un帧 para que el sheet esté listo antes de capturar.
      await new Promise(r => requestAnimationFrame(() => r(null)));
      if (kind === 'image') await exportSheetAsImage(node, `${sheetFilename}.png`);
      else await exportSheetAsPdf(node, `${sheetFilename}.pdf`);
      setMessage(kind === 'image' ? 'Lista exportada como imagen' : 'Lista exportada como PDF');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo exportar la lista.');
    } finally { setExporting(false); }
  }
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
  return <div className="overlay" onClick={e => { if(e.target === e.currentTarget) close(); }}><div ref={ref} className={`service-panel pdf-viewer ${editing ? "is-editing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div className="pdf-toolbar"><SourceButton className="pdf-tool close" aria-label="Cerrar" title="Cerrar" onClick={close}><X className="icon" /></SourceButton><div className="pdf-filename"><FileText className="icon" /><span>Lista {DAYS[parsed.getDay()]} {parsed.getDate()} {MONTHS[parsed.getMonth()]} {parsed.getFullYear()}.pdf</span></div><div className="pdf-zoom-controls">
      {isAdmin ? (
        <SourceButton className="pdf-tool ed-toggle" aria-label={editing ? "Ver planilla" : "Editar"} aria-pressed={editing} disabled={busy} onClick={() => { setEditing(e => !e); if (editing) requestAnimationFrame(() => fitRef.current()); }}>
          {editing ? <Check className="icon" /> : <Pencil className="icon" />}
          <span className="ed-toggle-label">{editing ? 'Ver planilla' : 'Editar'}</span>
        </SourceButton>
      ) : (
        <span className="viewer-mode">{offline ? 'Copia local' : 'Modo lectura'}</span>
      )}
      <SourceButton className="pdf-tool" aria-label="Alejar" title="Alejar" onClick={() => scale(zoom/1.2)}><ZoomOut className="icon" /></SourceButton><span className="pdf-zoom-level">{Math.round(zoom*100)}%</span><SourceButton className="pdf-tool" aria-label="Acercar" title="Acercar" onClick={() => scale(zoom*1.2)}><ZoomIn className="icon" /></SourceButton><SourceButton className="pdf-tool fit" aria-label="Ver página completa" title="Ver página completa" onClick={fit}><Maximize className="icon" /><span className="fit-label">Página completa</span></SourceButton><SourceButton className="pdf-tool" aria-label="Exportar como imagen" title="Exportar lista como imagen" disabled={exporting} onClick={() => void doExport('image')}><Image className="icon" /></SourceButton><SourceButton className="pdf-tool" aria-label="Exportar como PDF" title="Exportar lista como PDF" disabled={exporting} onClick={() => void doExport('pdf')}><FileText className="icon" /></SourceButton><SourceButton className="pdf-tool" aria-label="Imprimir planilla" title="Imprimir / Guardar como PDF" onClick={() => window.print()}><Printer className="icon" /></SourceButton></div></div>
    {editing && isAdmin && <><div className="service-date-bar"><label htmlFor="service-date">Fecha del servicio</label><input id="service-date" type="date" value={targetDate} onChange={e => { setTargetDate(e.target.value); setChanged(true); }} /></div><ScheduleEditor value={display} onChange={value => { setDisplay(value); setChanged(true); setMessage(''); }} serviceYear={parsed.getFullYear()} /></>}
    {!showSchedule && <div className="service-feedback" role="status">{offline ? 'No hay una copia guardada para esta fecha.' : 'Sin lista todavía para esta fecha.'}</div>}
    <div className="pdf-canvas" ref={canvas} hidden={editing}><div className="pdf-stage"><div ref={sheet} className="sheet pdf-page cfa-sheet" style={{ zoom }}>
      <div className="cfa-head"><img src={cfaLogoUrl} alt="CFA Artes" className="cfa-logo" /><div className="cfa-title" id="sheet-title">CALENDARIO {MONTHS[parsed.getMonth()]?.toUpperCase()}</div></div>
      <div className="cfa-date">{longDate(parsed).toUpperCase()}</div>
      <div className="cfa-body">
        <div className="cfa-col cfa-left">
          <div className="cfa-cell cfa-teal cfa-center cfa-bold">CONVOCADOS</div>
          {sheetContent.roles.map((role,i) => <div className="cfa-pair" key={i}><div className="cfa-cell cfa-bold">{role.name}</div><div className={`cfa-cell ${!showSchedule || !role.person || /confirmar/i.test(role.person) ? 'cfa-italic' : ''}`}>{showSchedule ? role.person || 'A confirmar' : ''}</div></div>)}
          <div className="cfa-cell cfa-teal cfa-center cfa-bold cfa-tall">VOCES</div>
          {sheetContent.voces.length > 0
            ? sheetContent.voces.map((voice,i) => <div className={`cfa-cell cfa-center ${!showSchedule || !voice || /confirmar/i.test(voice) ? 'cfa-italic' : ''}`} key={i}>{showSchedule ? voice || 'Pendiente de confirmar' : ''}</div>)
            : <div className="cfa-cell cfa-center cfa-italic">Pendiente de confirmar</div>}
          <div className="cfa-fill" />
        </div>
        <div className="cfa-col cfa-right">
          {sheetContent.sections.map((section,i) => <div className="cfa-group" key={i}>
            <div className="cfa-row">{i === 0 ? <><div className="cfa-cell cfa-teal cfa-bold">{section.title}</div><div className="cfa-cell cfa-teal cfa-center cfa-bold">VOCES</div></> : <><div className="cfa-cell cfa-teal cfa-bold">{section.title}</div><div className="cfa-cell" /></>}</div>
            {section.songs.map((song,j) => <div className="cfa-row" key={j}><div className="cfa-cell cfa-song"><span>{song.name || '—'}{song.source && ` (${song.source})`}{song.note && <small className="song-note">{song.note}</small>}</span>{song.name && <SongLyricsButton song={song} songs={lyricSongs} songIndex={lyricSongIndex(i, j)} getEditor={isAdmin ? serviceSongEditor : undefined} />}</div><div className={`cfa-cell cfa-center ${!song.lead || /confirmar/i.test(song.lead) ? 'cfa-italic' : ''}`}>{song.lead || 'Pendiente de confirmar'}</div></div>)}
          </div>)}
          <div className="cfa-fill" />
        </div>
      </div>
    </div></div></div>
    {(error || message) && <div className={error ? "service-feedback error" : "service-feedback success"} role={error ? "alert" : "status"}>{error || message}</div>}
    {isAdmin && <div className="service-actions">
      <div className="save-state">{busy ? 'Guardando…' : changed ? 'Cambios sin guardar' : service ? 'Lista guardada' : 'Nueva lista'}</div>
      <div className="service-action-buttons">
        {service && !isExample && <SourceButton className="action-icon danger" aria-label="Eliminar lista" title="Eliminar lista" disabled={busy} onClick={() => void erase()}><Trash2 /></SourceButton>}
        <SourceButton className="action-icon" aria-label="Copiar a otra fecha" title="Copiar a otra fecha" disabled={busy} onClick={() => setCopyOpen(open => !open)}><Copy /></SourceButton>
        {changed && <SourceButton className="action-icon" aria-label="Descartar cambios" title="Descartar cambios" disabled={busy} onClick={() => { if (window.confirm('¿Descartar los cambios sin guardar?')) { setDisplay(structuredClone(service ?? { roles: defaults.defaultRoles, voces: defaults.defaultVoces, sections: defaults.defaultSections, publishSchedule: false })); setTargetDate(date); setChanged(false); setError(''); } }}><RotateCcw /></SourceButton>}
        <SourceButton className="primary-btn save-list-btn" disabled={busy || (!changed && Boolean(service))} onClick={() => void persist()}><Save className="icon" />{display.publishSchedule === true ? 'Guardar y publicar' : 'Guardar borrador'}</SourceButton>
      </div>
      {copyOpen && <form className="copy-date-form" onSubmit={e => { e.preventDefault(); void persist(true); }}><label htmlFor="copy-date">Copiar lista a</label><input id="copy-date" type="date" required value={copyDate} onChange={e => setCopyDate(e.target.value)} /><SourceButton className="primary-btn" disabled={busy}><Copy className="icon" />Copiar</SourceButton></form>}
    </div>}
    <div className="pdf-zoom-float"><SourceButton className="pdf-float-btn" aria-label="Alejar" onClick={() => scale(zoom/1.2)}><Minus className="icon" /></SourceButton><span>{Math.round(zoom*100)}%</span><SourceButton className="pdf-float-btn" aria-label="Acercar" onClick={() => scale(zoom*1.2)}><Plus className="icon" /></SourceButton></div>
  </div></div>;
}
