# CFA Músicas — Código editado y explicación

Proyecto: **TanStack Start (React 19 + Vite + TypeScript + Tailwind CSS v4)**. Es la migración del repositorio estático `CFA_MUSICAS` (HTML/CSS/JS) a React.

## Resumen para la IA
1. **`src/lib/cfa-data.ts`** — Tipos (`Service`, `Song`), meses/días en español, utilidades de fecha (`dateKey`, `parseDate`, `longDate`, `weekendDays`, `serviceSongs`), valores por defecto (roles, voces, secciones) y 5 servicios de ejemplo sin credenciales.
2. **`src/routes/index.tsx`** — Página principal: encabezado con logo, pestañas *Calendario / Lista del mes / Año completo*, filtros sábado/domingo, navegación por período, lista móvil, visor de planilla (`ServiceViewer`) con zoom (botones, Ctrl+rueda, pellizco, ajustar a página), impresión, y botón **Editar / Ver planilla**.
3. **Planilla estilo hoja de cálculo** (`.cfa-sheet`): barra verde azulado con logo y "CALENDARIO MES", fila de fecha, columna izquierda CONVOCADOS + VOCES, columna derecha con secciones (INICIO, ALABANZAS, ADORACIÓN, …) y canciones "Nombre (Artista)" con columna VOCES. En pantallas ≤767px pasa a una sola columna.
4. **`src/components/ScheduleEditor.tsx`** — Editor temporal (en memoria): editar convocados, voces, secciones y canciones; agregar, quitar y reordenar. **No guarda**: al cerrar se pierde. En PC 2 columnas, en móvil todo apilado con campos táctiles de 44px.
5. **`src/routes/__root.tsx`** — Título, `lang="es"`, fuentes Inter + Playfair Display.
6. **`src/styles.css`** — Tokens de color del original (oklch), CSS original completo adaptado, y estilos nuevos `.cfa-*` (planilla) y `.ed-*` (editor) con breakpoints responsive e impresión.
7. **`src/components/ui/button.tsx`** — Se añadió la variante/tamaño `source`.
8. **`src/test/cfa-calendar.test.ts`** — Pruebas de las utilidades de fecha.

## Pendiente
- Guardado compartido y acceso de administrador: requieren una base de datos con inicio de sesión y roles controlados por el servidor (no contraseñas en el código ni localStorage).
- El logo se importa desde `src/assets/cfa-logo.asset.json` (archivo alojado); reemplázalo por tu propia imagen si usas otro entorno.


---

## `src/lib/cfa-data.ts`

```ts
export type Song = { name: string; source: string; lead: string; note: string };
export type Service = { roles: { name: string; person: string }[]; voces: string[]; sections: { title: string; songs: Song[] }[] };
export const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const DAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export function dateKey(date: Date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`; }
export function parseDate(key: string) { const [y=2026,m=1,d=1]=key.split("-").map(Number); return new Date(y,m-1,d); }
export function longDate(date: Date) { return `${DAYS[date.getDay()]} ${date.getDate()} de ${MONTHS[date.getMonth()]} ${date.getFullYear()}`; }
export function weekendDays(year: number, month: number) { return Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>new Date(year,month,i+1)).filter(d=>d.getDay()===0 || d.getDay()===6); }
export function serviceSongs(service: Service | undefined) { return service?.sections.flatMap(s=>s.songs).filter(s=>s.name) ?? []; }
export const defaults = {
  "church": "CFA ARTES CAACUPÉ",
  "defaultRoles": [
    {
      "name": "Teclado",
      "person": ""
    },
    {
      "name": "Guitarra Eléctrica",
      "person": ""
    },
    {
      "name": "Guitarra Acústica",
      "person": ""
    },
    {
      "name": "Batería",
      "person": ""
    },
    {
      "name": "Bajo",
      "person": ""
    },
    {
      "name": "Multimedia",
      "person": ""
    },
    {
      "name": "Redes",
      "person": ""
    },
    {
      "name": "Sonido",
      "person": ""
    }
  ],
  "defaultVoces": [
    "",
    "",
    ""
  ],
  "defaultSections": [
    {
      "title": "INICIO",
      "songs": []
    },
    {
      "title": "ALABANZAS",
      "songs": []
    },
    {
      "title": "ADORACIONES",
      "songs": []
    },
    {
      "title": "DIEZMOS Y OFRENDAS",
      "songs": []
    },
    {
      "title": "FINAL",
      "songs": []
    }
  ]
};
export const exampleServices: Record<string, Service> = {
  "2026-11-08": {
    "roles": [
      {
        "name": "Teclado",
        "person": "Track"
      },
      {
        "name": "Guitarra Eléctrica",
        "person": "Track"
      },
      {
        "name": "Guitarra Acústica",
        "person": "Rubén"
      },
      {
        "name": "Batería",
        "person": "Track"
      },
      {
        "name": "Bajo",
        "person": "Isaac"
      },
      {
        "name": "Multimedia",
        "person": "Yoel"
      },
      {
        "name": "Redes",
        "person": "Equipo Creativo"
      },
      {
        "name": "Sonido",
        "person": "Santiago"
      }
    ],
    "voces": [
      "Rubén",
      "Cecia",
      "Luz"
    ],
    "sections": [
      {
        "title": "INICIO",
        "songs": [
          {
            "name": "Júbilo",
            "source": "MSM",
            "lead": "Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "ALABANZAS",
        "songs": [
          {
            "name": "En ti",
            "source": "Cfa Music",
            "lead": "Cecia",
            "note": ""
          },
          {
            "name": "Hoy Danzo",
            "source": "Cfa Music",
            "lead": "Rubén",
            "note": ""
          },
          {
            "name": "No has perdido",
            "source": "Elevation Worship",
            "lead": "Cecia - Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "ADORACIONES",
        "songs": [
          {
            "name": "Como no voy a creer?",
            "source": "Cristine D'Clario",
            "lead": "Luz - Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "DIEZMOS Y OFRENDAS",
        "songs": [
          {
            "name": "Celebraremos",
            "source": "Cfa Music",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "FINAL",
        "songs": [
          {
            "name": "A conversar",
            "source": "",
            "lead": "",
            "note": ""
          }
        ]
      }
    ]
  },
  "2026-11-14": {
    "roles": [
      {
        "name": "Teclado",
        "person": "Track"
      },
      {
        "name": "Guitarra Eléctrica",
        "person": "Track"
      },
      {
        "name": "Guitarra Acústica",
        "person": "Rubén"
      },
      {
        "name": "Batería",
        "person": "Track"
      },
      {
        "name": "Bajo",
        "person": "Isaac"
      },
      {
        "name": "Multimedia",
        "person": "Yoel"
      },
      {
        "name": "Redes",
        "person": "Equipo Creativo"
      },
      {
        "name": "Sonido",
        "person": "Santiago"
      }
    ],
    "voces": [
      "Rubén",
      "Cecia",
      "Luz"
    ],
    "sections": [
      {
        "title": "INICIO",
        "songs": [
          {
            "name": "Alegría",
            "source": "Cfa Music",
            "lead": "Cecia",
            "note": ""
          }
        ]
      },
      {
        "title": "ALABANZAS",
        "songs": [
          {
            "name": "Bendeciré",
            "source": "Danilo Montero",
            "lead": "Rubén",
            "note": ""
          },
          {
            "name": "Corre",
            "source": "Cfa Music",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "ADORACIONES",
        "songs": [
          {
            "name": "Cuán grande es Él",
            "source": "Chris Tomlin",
            "lead": "Cecia - Rubén",
            "note": ""
          },
          {
            "name": "Tu gracia me basta",
            "source": "Marcos Witt",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "DIEZMOS Y OFRENDAS",
        "songs": [
          {
            "name": "Ofrenda de alabanza",
            "source": "Cfa Music",
            "lead": "Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "FINAL",
        "songs": [
          {
            "name": "Bendición",
            "source": "",
            "lead": "Todo el equipo",
            "note": ""
          }
        ]
      }
    ]
  },
  "2026-11-22": {
    "roles": [
      {
        "name": "Teclado",
        "person": "Track"
      },
      {
        "name": "Guitarra Eléctrica",
        "person": "Track"
      },
      {
        "name": "Guitarra Acústica",
        "person": "Rubén"
      },
      {
        "name": "Batería",
        "person": "Track"
      },
      {
        "name": "Bajo",
        "person": "Isaac"
      },
      {
        "name": "Multimedia",
        "person": "Yoel"
      },
      {
        "name": "Redes",
        "person": "Equipo Creativo"
      },
      {
        "name": "Sonido",
        "person": "Santiago"
      }
    ],
    "voces": [
      "Rubén",
      "Cecia",
      "Luz"
    ],
    "sections": [
      {
        "title": "INICIO",
        "songs": [
          {
            "name": "Júbilo",
            "source": "MSM",
            "lead": "Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "ALABANZAS",
        "songs": [
          {
            "name": "En ti",
            "source": "Cfa Music",
            "lead": "Cecia",
            "note": ""
          },
          {
            "name": "Hoy Danzo",
            "source": "Cfa Music",
            "lead": "Rubén",
            "note": ""
          },
          {
            "name": "No has perdido",
            "source": "Elevation Worship",
            "lead": "Cecia - Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "ADORACIONES",
        "songs": [
          {
            "name": "Como no voy a creer?",
            "source": "Cristine D'Clario",
            "lead": "Luz - Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "DIEZMOS Y OFRENDAS",
        "songs": [
          {
            "name": "Celebraremos",
            "source": "Cfa Music",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "FINAL",
        "songs": [
          {
            "name": "A conversar",
            "source": "",
            "lead": "",
            "note": ""
          }
        ]
      }
    ]
  },
  "2026-11-28": {
    "roles": [
      {
        "name": "Teclado",
        "person": "Track"
      },
      {
        "name": "Guitarra Eléctrica",
        "person": "Track"
      },
      {
        "name": "Guitarra Acústica",
        "person": "Rubén"
      },
      {
        "name": "Batería",
        "person": "Track"
      },
      {
        "name": "Bajo",
        "person": "Isaac"
      },
      {
        "name": "Multimedia",
        "person": "Yoel"
      },
      {
        "name": "Redes",
        "person": "Equipo Creativo"
      },
      {
        "name": "Sonido",
        "person": "Santiago"
      }
    ],
    "voces": [
      "Cecia",
      "Luz"
    ],
    "sections": [
      {
        "title": "INICIO",
        "songs": [
          {
            "name": "Casa de alabanza",
            "source": "Cfa Music",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "ALABANZAS",
        "songs": [
          {
            "name": "Tu amor no se acaba",
            "source": "Miel San Marcos",
            "lead": "Cecia",
            "note": ""
          },
          {
            "name": "Fiel",
            "source": "Cfa Music",
            "lead": "Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "ADORACIONES",
        "songs": [
          {
            "name": "Aquí está la presencia",
            "source": "Esteban Dutra",
            "lead": "Cecia - Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "DIEZMOS Y OFRENDAS",
        "songs": [
          {
            "name": "Doy gracias",
            "source": "Cfa Music",
            "lead": "Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "FINAL",
        "songs": [
          {
            "name": "A conversar",
            "source": "",
            "lead": "",
            "note": ""
          }
        ]
      }
    ]
  },
  "2026-12-06": {
    "roles": [
      {
        "name": "Teclado",
        "person": "Track"
      },
      {
        "name": "Guitarra Eléctrica",
        "person": "Track"
      },
      {
        "name": "Guitarra Acústica",
        "person": "Rubén"
      },
      {
        "name": "Batería",
        "person": "Track"
      },
      {
        "name": "Bajo",
        "person": "Isaac"
      },
      {
        "name": "Multimedia",
        "person": "Yoel"
      },
      {
        "name": "Redes",
        "person": "Equipo Creativo"
      },
      {
        "name": "Sonido",
        "person": "Santiago"
      }
    ],
    "voces": [
      "Rubén",
      "Cecia",
      "Luz"
    ],
    "sections": [
      {
        "title": "INICIO",
        "songs": [
          {
            "name": "Gozo del Señor",
            "source": "Cfa Music",
            "lead": "Cecia",
            "note": ""
          }
        ]
      },
      {
        "title": "ALABANZAS",
        "songs": [
          {
            "name": "Cristo basta",
            "source": "Marco Barrientos",
            "lead": "Rubén",
            "note": ""
          },
          {
            "name": "Nada me separa",
            "source": "Elevation Worship",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "ADORACIONES",
        "songs": [
          {
            "name": "Santo Espíritu",
            "source": "Casa de alabanza",
            "lead": "Cecia - Rubén",
            "note": ""
          }
        ]
      },
      {
        "title": "DIEZMOS Y OFRENDAS",
        "songs": [
          {
            "name": "Mi ofrenda",
            "source": "Cfa Music",
            "lead": "Luz",
            "note": ""
          }
        ]
      },
      {
        "title": "FINAL",
        "songs": [
          {
            "name": "A conversar",
            "source": "",
            "lead": "",
            "note": ""
          }
        ]
      }
    ]
  }
};

```

---

## `src/routes/index.tsx`

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { CalendarDays, List, Grid2X2, Printer, LockKeyhole, ChevronLeft, ChevronRight, Clock, Check, ChevronDown, Music2, X, FileText, ZoomIn, ZoomOut, Maximize, Minus, Plus, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ScheduleEditor } from '@/components/ScheduleEditor';
import logo from '@/assets/cfa-logo.asset.json';
import { MONTHS, DAYS, exampleServices, defaults, weekendDays, serviceSongs, dateKey, parseDate, longDate, type Service } from '@/lib/cfa-data';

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
      <div className="period-label">{tab !== 'year' && <span className="period-month">{MONTHS[period.month]}</span>}<span className="period-year">{period.year}</span></div>
      <SourceButton className="arrow-btn" aria-label="Siguiente" onClick={() => move(1)}><ChevronRight className="icon" /></SourceButton><SourceButton className="today-btn" onClick={today}><Clock className="icon" />Hoy</SourceButton>
    </div><div className="legend"><span className="legend-item"><i className="dot sunday" />Domingo</span><span className="legend-item"><i className="dot saturday" />Sábado</span><span className="legend-item"><i className="dot filled" />Con lista cargada</span></div></div></div>
    <main className="app-main">
      {tab === 'calendar' && <section id="tab-calendar" className="tab-panel active" role="tabpanel"><div className="cal-filter-bar"><SourceButton className={`filter-btn ${saturdays ? 'active' : ''}`} aria-pressed={saturdays} onClick={() => setSaturdays(s => !s)}><span className="dot saturday" />Sábados</SourceButton><SourceButton className={`filter-btn ${sundays ? 'active' : ''}`} aria-pressed={sundays} onClick={() => setSundays(s => !s)}><span className="dot sunday" />Domingos</SourceButton></div>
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
      {tab === 'month' && <section id="tab-month" className="tab-panel active" role="tabpanel"><div className="month-list">{days.map(date => {
        const key = dateKey(date), service = exampleServices[key], songs = serviceSongs(service), isOpen = expanded === key;
        return <article key={key} className={`month-item ${isOpen ? 'open' : ''}`}><SourceButton className="month-item-head" aria-expanded={isOpen} aria-controls={`month-body-${key}`} onClick={() => setExpanded(isOpen ? null : key)}><div className="date-chip"><div className="dow">{date.getDay() === 0 ? 'DOM' : 'SÁB'}</div><div className="dnum">{date.getDate()}</div></div><div className="month-item-title"><h3>{longDate(date)}</h3><p>{service ? `${songs.length} canciones · ${service.roles.filter(r => r.person).length} en equipo` : 'Aún no se cargó la lista'}</p></div><span className={`status-pill ${service ? 'ok' : 'empty'}`}>{service && <Check className="icon" />}{service ? 'Cargada' : 'Pendiente'}</span><span className="chev"><ChevronDown className="icon" /></span></SourceButton><div className="month-item-body" id={`month-body-${key}`}>
          {service ? <><div className="mini-people">{service.roles.filter(r => r.person).map((r,i) => <div key={i}><strong>{r.name}:</strong> {r.person}</div>)}<div><strong>Voces:</strong> {service.voces.filter(Boolean).join(', ')}</div></div><div className="mini-songs">{songs.map((s,i) => <span className="mini-song" key={i}><Music2 className="icon" />{s.name}{s.source && <em>({s.source})</em>}{s.lead && ` · ${s.lead}`}</span>)}</div><SourceButton className="primary-btn mt-3" onClick={() => setSelected(key)}>Abrir planilla completa</SourceButton></> : <p className="hint">Esta fecha todavía no tiene lista cargada.</p>}
        </div></article>;
      })}</div></section>}
      {tab === 'year' && <section id="tab-year" className="tab-panel active" role="tabpanel"><div className="year-grid">{MONTHS.map((month,m) => {
        const monthDays = weekendDays(period.year,m), filled = monthDays.filter(d => exampleServices[dateKey(d)]).length;
        return <article className="month-card" key={month}><div className="month-card-head"><h3>{month}</h3><span>{filled}/{monthDays.length} listas</span></div><div className="month-card-body">{monthDays.map(date => {
          const key = dateKey(date), service = exampleServices[key], songs = serviceSongs(service);
          return <SourceButton key={key} className="year-day" aria-label={longDate(date)} onClick={() => setSelected(key)}><span className={`yd-dot ${date.getDay() === 0 ? 'sunday' : 'saturday'}`} /><span className="yd-date">{DAYS[date.getDay()]?.slice(0,3)} {date.getDate()} {month.slice(0,3).toUpperCase()}</span><span className="yd-info">{service ? songs.slice(0,3).map(s => s.name).join(' · ') || 'Lista sin canciones' : '—'}</span><span className={`yd-badge ${service ? '' : 'empty'}`}>{service ? `${songs.length} canciones` : 'vacía'}</span></SourceButton>;
        })}</div></article>;
      })}</div></section>}
    </main>
    <footer className="app-footer"><div className="footer-mark"><Music2 className="icon" /></div><p>CFA Músicas · Ministerio de alabanza y adoración</p></footer>
    {selected && <ServiceViewer date={selected} service={exampleServices[selected]} onClose={() => setSelected(null)} />}
    {adminOpen && <AdminDialog onClose={() => setAdminOpen(false)} />}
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

function AdminDialog({ onClose }: { onClose: () => void }) {
  const ref = useDialog(onClose);
  return <div className="overlay" onClick={e => { if(e.target === e.currentTarget) onClose(); }}><div ref={ref} className="login-card" role="dialog" aria-modal="true" aria-labelledby="admin-title"><SourceButton className="close-btn" aria-label="Cerrar" onClick={onClose}><X className="icon" /></SourceButton><div className="login-logo"><LockKeyhole className="icon" /></div><h2 id="admin-title">Acceso de administrador</h2><div className="cloud-status" role="status">Acceso no disponible: falta activar Lovable Cloud. La edición y el guardado compartido están pendientes de configuración.</div></div></div>;
}

function ServiceViewer({ date, service, onClose }: { date: string; service: Service | undefined; onClose: () => void }) {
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
    <div className="pdf-toolbar"><SourceButton className="pdf-tool close" aria-label="Cerrar" title="Cerrar" onClick={onClose}><X className="icon" /></SourceButton><div className="pdf-filename"><FileText className="icon" /><span>Lista {DAYS[parsed.getDay()]} {parsed.getDate()} {MONTHS[parsed.getMonth()]} {parsed.getFullYear()}.pdf</span></div><div className="pdf-zoom-controls"><SourceButton className="pdf-tool ed-toggle" aria-label={editing ? "Ver planilla" : "Editar"} aria-pressed={editing} onClick={() => { setEditing(e => !e); if (editing) requestAnimationFrame(() => fitRef.current()); }}>{editing ? <Check className="icon" /> : <Pencil className="icon" />}<span className="ed-toggle-label">{editing ? 'Ver planilla' : 'Editar'}</span></SourceButton><SourceButton className="pdf-tool" aria-label="Alejar" title="Alejar" onClick={() => scale(zoom/1.2)}><ZoomOut className="icon" /></SourceButton><span className="pdf-zoom-level">{Math.round(zoom*100)}%</span><SourceButton className="pdf-tool" aria-label="Acercar" title="Acercar" onClick={() => scale(zoom*1.2)}><ZoomIn className="icon" /></SourceButton><SourceButton className="pdf-tool fit" aria-label="Ver página completa" title="Ver página completa" onClick={fit}><Maximize className="icon" /><span className="fit-label">Página completa</span></SourceButton><SourceButton className="pdf-tool" aria-label="Imprimir planilla" title="Imprimir / Guardar como PDF" onClick={() => window.print()}><Printer className="icon" /></SourceButton></div></div>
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
            {section.songs.map((song,j) => <div className="cfa-row" key={j}><div className="cfa-cell">{song.name || '—'}{song.source && ` (${song.source})`}</div><div className="cfa-cell cfa-center">{song.lead}</div></div>)}
          </div>)}
          <div className="cfa-fill" />
        </div>
      </div>
    </div></div></div>
    <div className="pdf-zoom-float"><SourceButton className="pdf-float-btn" aria-label="Alejar" onClick={() => scale(zoom/1.2)}><Minus className="icon" /></SourceButton><span>{Math.round(zoom*100)}%</span><SourceButton className="pdf-float-btn" aria-label="Acercar" onClick={() => scale(zoom*1.2)}><Plus className="icon" /></SourceButton></div>
  </div></div>;
}

```

---

## `src/components/ScheduleEditor.tsx`

```tsx
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { Service, Song } from '@/lib/cfa-data';

type Props = { value: Service; onChange: (next: Service) => void };

function move<T>(list: T[], i: number, d: number) {
  const j = i + d; if (j < 0 || j >= list.length) return list;
  const next = [...list]; [next[i], next[j]] = [next[j]!, next[i]!]; return next;
}

function IconBtn({ label, onClick, children, danger }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return <button type="button" className={`ed-icon ${danger ? 'danger' : ''}`} aria-label={label} title={label} onClick={onClick}>{children}</button>;
}

export function ScheduleEditor({ value, onChange }: Props) {
  const set = (patch: Partial<Service>) => onChange({ ...value, ...patch });
  const setSong = (s: number, j: number, patch: Partial<Song>) => set({ sections: value.sections.map((sec, i) => i !== s ? sec : { ...sec, songs: sec.songs.map((song, k) => k === j ? { ...song, ...patch } : song) }) });
  return <div className="ed-wrap">
    <p className="ed-note">Los cambios se ven en la planilla para imprimir o guardar como PDF. Todavía no se guardan: se pierden al cerrar.</p>
    <div className="ed-grid">
      <div className="ed-col">
        <section className="ed-card"><h3>Convocados</h3>
          {value.roles.map((r, i) => <div className="ed-line ed-pair" key={i}>
            <input aria-label="Instrumento o rol" value={r.name} placeholder="Rol" onChange={e => set({ roles: value.roles.map((x, k) => k === i ? { ...x, name: e.target.value } : x) })} />
            <input aria-label={`Persona en ${r.name}`} value={r.person} placeholder="A confirmar" onChange={e => set({ roles: value.roles.map((x, k) => k === i ? { ...x, person: e.target.value } : x) })} />
            <IconBtn label="Quitar" danger onClick={() => set({ roles: value.roles.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <button type="button" className="ed-add" onClick={() => set({ roles: [...value.roles, { name: '', person: '' }] })}><Plus />Agregar músico</button>
        </section>
        <section className="ed-card"><h3>Voces</h3>
          {value.voces.map((v, i) => <div className="ed-line" key={i}>
            <input aria-label={`Voz ${i + 1}`} value={v} placeholder="Nombre" onChange={e => set({ voces: value.voces.map((x, k) => k === i ? e.target.value : x) })} />
            <IconBtn label="Quitar" danger onClick={() => set({ voces: value.voces.filter((_, k) => k !== i) })}><Trash2 /></IconBtn>
          </div>)}
          <button type="button" className="ed-add" onClick={() => set({ voces: [...value.voces, ''] })}><Plus />Agregar voz</button>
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
            <div className="ed-song-actions">
              <IconBtn label="Subir" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: move(x.songs, j, -1) } : x) })}><ArrowUp /></IconBtn>
              <IconBtn label="Bajar" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: move(x.songs, j, 1) } : x) })}><ArrowDown /></IconBtn>
              <IconBtn label="Quitar canción" danger onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: x.songs.filter((_, m) => m !== j) } : x) })}><Trash2 /></IconBtn>
            </div>
          </div>)}
          <button type="button" className="ed-add" onClick={() => set({ sections: value.sections.map((x, k) => k === s ? { ...x, songs: [...x.songs, { name: '', source: '', lead: '', note: '' }] } : x) })}><Plus />Agregar canción</button>
        </section>)}
        <button type="button" className="ed-add ed-add-big" onClick={() => set({ sections: [...value.sections, { title: 'NUEVA SECCIÓN', songs: [] }] })}><Plus />Agregar sección</button>
      </div>
    </div>
  </div>;
}

```

---

## `src/routes/__root.tsx`

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CFA Músicas · Calendario de Ministerio" },
      { name: "description", content: "Calendario de canciones y equipos de CFA Artes Caacupé." },
      { property: "og:title", content: "CFA Músicas" },
      { property: "og:description", content: "Calendario de canciones y equipos de CFA Artes Caacupé." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Playfair+Display:wght@600;700&display=swap" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
    </QueryClientProvider>
  );
}

```

---

## `src/components/ui/button.tsx`

```tsx
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        source: "",
        default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        source: "",
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };

```

---

## `src/test/cfa-calendar.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { dateKey, weekendDays, exampleServices, serviceSongs } from '@/lib/cfa-data';
describe('Imported calendar behavior', () => {
  it('preserves all nine November 2026 weekend dates', () => {
    expect(weekendDays(2026,10).map(dateKey)).toEqual(['2026-11-01','2026-11-07','2026-11-08','2026-11-14','2026-11-15','2026-11-21','2026-11-22','2026-11-28','2026-11-29']);
  });
  it('preserves the five included services and November 22 song assignments', () => {
    expect(Object.keys(exampleServices)).toHaveLength(5);
    expect(serviceSongs(exampleServices['2026-11-22'])).toHaveLength(7);
    expect(serviceSongs(exampleServices['2026-11-22'])[0]).toEqual({name:'Júbilo',source:'MSM',lead:'Rubén',note:''});
  });
  it('keeps missing services empty instead of creating a record during viewing', () => {
    expect(serviceSongs(exampleServices['2026-11-01'])).toEqual([]);
    expect(exampleServices['2026-11-01']).toBeUndefined();
  });
});

```

---

## `src/styles.css`

```css
/*
 * Tailwind v4 entry: config lives here, with no tailwind.config.js or PostCSS plugin.
 * - Keep every @import in this top block, above @theme and the rest of the file. Install an
 *   npm package before @importing its CSS. Never @import a remote URL (web fonts, CDN CSS): the
 *   build resolves @import from the filesystem. Load those with a <link> in the head() of
 *   src/routes/__root.tsx and name the family in a --font-* token in @theme inline below.
 */
@import "tailwindcss" source(none);
@source "../src";
@import "tw-animate-css";

@custom-variant dark (&:is(.dark *));

/*
 * Design system definition.
 *
 * The design lives in this file: oklch color tokens on the shadcn variables
 * (--background, --foreground, --primary, --secondary, --muted, --accent, ...) plus
 * new tokens as needed, font tokens, and custom styles and animations.
 *
 * The @theme inline block maps CSS custom properties to Tailwind utility
 * classes (e.g. --color-primary -> bg-primary, text-primary).
 *
 * The :root and .dark blocks define the actual color values using oklch.
 * All colors MUST use oklch format.
 *
 * To add a new semantic color:
 * 1. Add the variable to :root (light value) and .dark (dark value)
 * 2. Register it in @theme inline as --color-<name>: var(--<name>)
 */

@theme inline {
  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
  --radius-xl: calc(var(--radius) + 4px);
  --radius-2xl: calc(var(--radius) + 8px);
  --radius-3xl: calc(var(--radius) + 12px);
  --radius-4xl: calc(var(--radius) + 16px);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  --color-ring-offset-background: var(--background);
  --color-chart-1: var(--chart-1);
  --color-chart-2: var(--chart-2);
  --color-chart-3: var(--chart-3);
  --color-chart-4: var(--chart-4);
  --color-chart-5: var(--chart-5);
  --color-sidebar: var(--sidebar);
  --color-sidebar-foreground: var(--sidebar-foreground);
  --color-sidebar-primary: var(--sidebar-primary);
  --color-sidebar-primary-foreground: var(--sidebar-primary-foreground);
  --color-sidebar-accent: var(--sidebar-accent);
  --color-sidebar-accent-foreground: var(--sidebar-accent-foreground);
  --color-sidebar-border: var(--sidebar-border);
  --color-sidebar-ring: var(--sidebar-ring);
}

:root {
  --radius: 0.625rem;
  --background: oklch(1 0 0);
  --foreground: oklch(0.129 0.042 264.695);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.129 0.042 264.695);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.129 0.042 264.695);
  --primary: oklch(0.208 0.042 265.755);
  --primary-foreground: oklch(0.984 0.003 247.858);
  --secondary: oklch(0.968 0.007 247.896);
  --secondary-foreground: oklch(0.208 0.042 265.755);
  --muted: oklch(0.968 0.007 247.896);
  --muted-foreground: oklch(0.554 0.046 257.417);
  --accent: oklch(0.968 0.007 247.896);
  --accent-foreground: oklch(0.208 0.042 265.755);
  --destructive: oklch(0.577 0.245 27.325);
  --destructive-foreground: oklch(0.984 0.003 247.858);
  --border: oklch(0.929 0.013 255.508);
  --input: oklch(0.929 0.013 255.508);
  --ring: oklch(0.704 0.04 256.788);
  --chart-1: oklch(0.646 0.222 41.116);
  --chart-2: oklch(0.6 0.118 184.704);
  --chart-3: oklch(0.398 0.07 227.392);
  --chart-4: oklch(0.828 0.189 84.429);
  --chart-5: oklch(0.769 0.188 70.08);
  --sidebar: oklch(0.984 0.003 247.858);
  --sidebar-foreground: oklch(0.129 0.042 264.695);
  --sidebar-primary: oklch(0.208 0.042 265.755);
  --sidebar-primary-foreground: oklch(0.984 0.003 247.858);
  --sidebar-accent: oklch(0.968 0.007 247.896);
  --sidebar-accent-foreground: oklch(0.208 0.042 265.755);
  --sidebar-border: oklch(0.929 0.013 255.508);
  --sidebar-ring: oklch(0.704 0.04 256.788);
}

.dark {
  color-scheme: dark;
  --background: oklch(0.129 0.042 264.695);
  --foreground: oklch(0.984 0.003 247.858);
  --card: oklch(0.208 0.042 265.755);
  --card-foreground: oklch(0.984 0.003 247.858);
  --popover: oklch(0.208 0.042 265.755);
  --popover-foreground: oklch(0.984 0.003 247.858);
  --primary: oklch(0.929 0.013 255.508);
  --primary-foreground: oklch(0.208 0.042 265.755);
  --secondary: oklch(0.279 0.041 260.031);
  --secondary-foreground: oklch(0.984 0.003 247.858);
  --muted: oklch(0.279 0.041 260.031);
  --muted-foreground: oklch(0.704 0.04 256.788);
  --accent: oklch(0.279 0.041 260.031);
  --accent-foreground: oklch(0.984 0.003 247.858);
  --destructive: oklch(0.704 0.191 22.216);
  --destructive-foreground: oklch(0.984 0.003 247.858);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.551 0.027 264.364);
  --chart-1: oklch(0.488 0.243 264.376);
  --chart-2: oklch(0.696 0.17 162.48);
  --chart-3: oklch(0.769 0.188 70.08);
  --chart-4: oklch(0.627 0.265 303.9);
  --chart-5: oklch(0.645 0.246 16.439);
  --sidebar: oklch(0.208 0.042 265.755);
  --sidebar-foreground: oklch(0.984 0.003 247.858);
  --sidebar-primary: oklch(0.488 0.243 264.376);
  --sidebar-primary-foreground: oklch(0.984 0.003 247.858);
  --sidebar-accent: oklch(0.279 0.041 260.031);
  --sidebar-accent-foreground: oklch(0.984 0.003 247.858);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.551 0.027 264.364);
}

@layer base {
  * {
    border-color: var(--color-border);
  }

  body {
    background-color: var(--color-background);
    color: var(--color-foreground);
  }
}

/* CFA source palette, retained during repository migration. */
:root {
  --source-tone-1: oklch(0.20041 0.01918 266.022);
  --source-tone-2: oklch(0.38832 0.02453 260.107);
  --source-tone-3: oklch(0.60436 0.02190 260.157);
  --source-tone-4: oklch(0.74947 0.01715 262.736);
  --source-tone-5: oklch(1.00000 0.00000 89.876);
  --source-tone-6: oklch(0.97295 0.00287 264.542);
  --source-tone-7: oklch(0.94873 0.00578 264.532);
  --source-tone-8: oklch(0.92711 0.00749 260.732);
  --source-tone-9: oklch(0.87813 0.01055 261.787);
  --source-tone-10: oklch(0.24731 0.02048 264.095);
  --source-tone-11: oklch(0.25143 0.05012 265.035);
  --source-tone-12: oklch(0.29863 0.06308 265.408);
  --source-tone-13: oklch(0.36512 0.07522 264.206);
  --source-tone-14: oklch(0.49060 0.12831 258.661);
  --source-tone-15: oklch(0.95577 0.01540 257.197);
  --source-tone-16: oklch(0.88042 0.03621 257.393);
  --source-tone-17: oklch(0.43501 0.11404 260.567);
  --source-tone-18: oklch(0.46448 0.04575 297.692);
  --source-tone-19: oklch(0.49121 0.08135 161.542);
  --source-tone-20: oklch(0.95123 0.01410 162.469);
  --source-tone-21: oklch(0.49260 0.13597 23.520);
  --source-tone-22: oklch(0.95385 0.01528 22.399);
  --source-tone-23: oklch(0.59802 0.10074 86.403);
  --source-tone-24: oklch(0.20041 0.01918 266.022 / 0.05);
  --source-tone-25: oklch(0.20041 0.01918 266.022 / 0.07);
  --source-tone-26: oklch(0.20041 0.01918 266.022 / 0.22);
  --source-tone-27: oklch(0.97276 0.00574 264.533);
  --source-tone-28: oklch(1.00000 0.00000 89.876 / 0.08);
  --source-tone-29: oklch(0.20041 0.01918 266.022 / 0.18);
  --source-tone-30: oklch(0.97893 0.00287 264.542);
  --source-tone-31: oklch(0.20041 0.01918 266.022 / 0.1);
  --source-tone-32: oklch(1.00000 0.00000 89.876);
  --source-tone-33: oklch(0.97276 0.00574 264.533 / 0.55);
  --source-tone-34: oklch(1.00000 0.00000 89.876 / 0.07);
  --source-tone-35: oklch(0.97276 0.00574 264.533 / 0.72);
  --source-tone-36: oklch(1.00000 0.00000 89.876 / 0.1);
  --source-tone-37: oklch(1.00000 0.00000 89.876 / 0.22);
  --source-tone-38: oklch(0.97276 0.00574 264.533 / 0.9);
  --source-tone-39: oklch(1.00000 0.00000 89.876 / 0.4);
  --source-tone-40: oklch(0.94095 0.01561 86.426);
  --source-tone-41: oklch(0.41803 0.06570 86.929);
  --source-tone-42: oklch(1.00000 0.00000 89.876 / 0.5);
  --source-tone-43: oklch(0.20041 0.01918 266.022 / 0.15);
  --source-tone-44: oklch(0.55102 0.02336 264.364);
  --source-tone-45: oklch(0.48820 0.21717 264.376);
  --source-tone-46: oklch(0.54615 0.21521 262.881);
  --source-tone-47: oklch(0.54615 0.21521 262.881 / 0.05);
  --source-tone-48: oklch(0.54134 0.24659 293.009);
  --source-tone-49: oklch(0.54134 0.24659 293.009 / 0.05);
  --source-tone-50: oklch(0.00000 0.00000 0.000 / 0.05);
  --source-tone-51: oklch(0.49121 0.08135 161.542 / 0.14);
  --source-tone-52: oklch(0.98789 0.00286 264.542);
  --source-tone-53: oklch(0.49121 0.08135 161.542 / 0.22);
  --source-tone-54: oklch(0.97276 0.00574 264.533 / 0.6);
  --source-tone-55: oklch(1.00000 0.00000 89.876 / 0.14);
  --source-tone-56: oklch(0.49121 0.08135 161.542 / 0.25);
  --source-tone-57: oklch(0.88954 0.03150 22.642);
  --source-tone-58: oklch(0.49060 0.12831 258.661 / 0.12);
  --source-tone-59: oklch(0.25143 0.05012 265.035 / 0.2);
  --source-tone-60: oklch(0.91958 0.02671 23.371);
  --source-tone-61: oklch(0.82266 0.05360 22.645);
  --source-tone-62: oklch(0.36609 0.01534 259.811);
  --source-tone-63: oklch(0.30412 0.01384 261.709);
  --source-tone-64: oklch(0.22979 0.01069 260.684);
  --source-tone-65: oklch(0.93637 0.00458 258.325);
  --source-tone-66: oklch(0.88137 0.00759 260.732);
  --source-tone-67: oklch(1.00000 0.00000 89.876 / 0.12);
  --source-tone-68: oklch(1.00000 0.00000 89.876 / 0.2);
  --source-tone-69: oklch(0.84728 0.01065 261.787);
  --source-tone-70: oklch(0.65450 0.01827 259.421);
  --source-tone-71: oklch(0.00000 0.00000 0.000 / 0.28);
  --source-tone-72: oklch(1.00000 0.00000 89.876 / 0.09);
  --source-tone-73: oklch(1.00000 0.00000 89.876 / 0.04);
  --source-tone-74: oklch(0.00000 0.00000 0.000 / 0.35);
  --source-tone-75: oklch(0.00000 0.00000 0.000 / 0.4);
  --source-tone-76: oklch(0.84418 0.01066 261.787);
  --source-tone-77: oklch(0.21634 0.01331 258.369 / 0.92);
  --source-tone-78: oklch(1.00000 0.00000 89.876 / 0.15);
  --source-tone-79: oklch(1.00000 0.00000 89.876 / 0.25);
  --source-tone-80: oklch(0.20041 0.01918 266.022 / 0.55);
  --source-tone-81: oklch(0.27950 0.03685 260.031);
  --source-tone-82: oklch(0.81713 0.02214 245.907);
  --source-tone-83: oklch(0.37170 0.03916 257.287);
  --source-tone-84: oklch(0.44553 0.03745 257.281);
  --source-tone-85: oklch(0.49060 0.12831 258.661 / 0.13);
  --source-tone-86: oklch(0.93324 0.02353 256.103);
  --source-tone-87: oklch(0.94095 0.01561 86.426 / 0.12);
  --source-tone-88: oklch(0.89680 0.03945 87.567);
  --source-tone-89: oklch(0.94095 0.01561 86.426 / 0.28);
  --source-tone-90: oklch(0.80273 0.07697 87.027);
  --source-tone-91: oklch(1.00000 0.00000 89.876 / 0.18);
  --source-tone-92: oklch(0.92678 0.01333 262.378);
  --source-tone-93: oklch(1.00000 0.00000 89.876 / 0.16);
  --source-tone-94: oklch(0.49260 0.13597 23.520 / 0.3);
  --source-tone-95: oklch(0.85807 0.05047 21.234);
  --source-tone-96: oklch(0.85807 0.05047 21.234 / 0.4);
  --source-tone-97: oklch(0.20041 0.01918 266.022 / 0.75);
  --source-tone-98: oklch(0.00000 0.00000 0.000);
}
/* ═══════════════════════════════════════════════
   CFA Músicas · Calendario de Ministerio
   Diseño elegante · íconos vectoriales monocromo
   ═══════════════════════════════════════════════ */

:root {
  /* Paleta sobria y elegante */
  --ink: var(--source-tone-1);
  --ink-2: var(--source-tone-2);
  --ink-3: var(--source-tone-3);
  --ink-4: var(--source-tone-4);

  --paper: var(--source-tone-5);
  --canvas: var(--source-tone-6);
  --canvas-2: var(--source-tone-7);

  --line: var(--source-tone-8);
  --line-strong: var(--source-tone-9);
  --line-ink: var(--source-tone-10);

  --navy: var(--source-tone-11);
  --navy-2: var(--source-tone-12);
  --navy-3: var(--source-tone-13);
  --accent: var(--source-tone-14);
  --accent-soft: var(--source-tone-15);
  --accent-line: var(--source-tone-16);

  --sunday: var(--source-tone-17);
  --saturday: var(--source-tone-18);
  --ok: var(--source-tone-19);
  --ok-soft: var(--source-tone-20);
  --danger: var(--source-tone-21);
  --danger-soft: var(--source-tone-22);
  --gold: var(--source-tone-23);

  --radius: 14px;
  --radius-sm: 9px;
  --shadow-xs: 0 1px 2px var(--source-tone-24);
  --shadow: 0 8px 28px var(--source-tone-25);
  --shadow-lg: 0 28px 70px var(--source-tone-26);

  --font: "Inter", system-ui, -apple-system, sans-serif;
  --font-display: "Playfair Display", Georgia, serif;
}

* { box-sizing: border-box; }
html {
  scroll-behavior: smooth;
  -webkit-text-size-adjust: 100%;
  -webkit-tap-highlight-color: transparent;
}

body {
  margin: 0;
  font-family: var(--font);
  background: var(--canvas);
  color: var(--ink);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  overflow-x: hidden;
}

button, a, input, select, textarea {
  font-family: inherit;
  touch-action: manipulation;
}
button { cursor: pointer; }
input, select, textarea { font-size: 14px; }
img, svg { max-width: 100%; }

/* Evitar desbordes de texto largo (canciones, notas) */
.song-name, .song-source, .mini-song, .yd-info, .month-item-title h3 {
  overflow-wrap: anywhere;
}

code {
  background: var(--accent-soft);
  color: var(--accent);
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 12.5px;
  font-weight: 600;
}

/* ─────────── ÍCONOS VECTORIALES ─────────── */
.icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  stroke-width: 1.7;
  color: inherit;
  vertical-align: -3px;
}
.icon.inline { display: inline-block; vertical-align: -3px; margin-right: 5px; }

/* ─────────── HEADER ─────────── */
.app-header {
  background: linear-gradient(180deg, var(--navy) 0%, var(--navy-2) 100%);
  color: var(--source-tone-27);
  position: sticky;
  top: 0;
  z-index: 50;
  border-bottom: 1px solid var(--source-tone-28);
  box-shadow: 0 10px 30px var(--source-tone-29);
}

.header-inner {
  max-width: 1240px;
  margin: 0 auto;
  padding: 14px 26px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 22px;
}

.brand { display: flex; align-items: center; gap: 13px; min-width: 0; }

.brand-logo {
  width: 46px;
  height: 46px;
  border-radius: 11px;
  background: var(--source-tone-30);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  font-weight: 800;
  font-size: 15px;
  letter-spacing: 0;
  white-space: nowrap;
  box-shadow: inset 0 0 0 1px var(--source-tone-31);
  flex-shrink: 0;
  overflow: hidden;
}
.logo-img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: inherit;
}
.logo-c { color: var(--source-tone-21); }
.logo-f { color: var(--accent); }
.logo-a { color: var(--ink); }

.brand-text h1 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0;
  color: var(--source-tone-32);
  line-height: 1.15;
  white-space: nowrap;
}
.brand-text p {
  margin: 3px 0 0;
  font-size: 10px;
  color: var(--source-tone-33);
  text-transform: uppercase;
  letter-spacing: 0;
  white-space: nowrap;
}

.main-nav {
  display: flex;
  gap: 4px;
  background: var(--source-tone-34);
  border: 1px solid var(--source-tone-28);
  padding: 5px;
  border-radius: 12px;
  justify-self: center;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}
.main-nav::-webkit-scrollbar { display: none; }

.nav-btn {
  border: 0;
  background: transparent;
  color: var(--source-tone-35);
  padding: 9px 15px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: 0.18s ease;
  white-space: nowrap;
}
.nav-btn .icon { width: 15px; height: 15px; opacity: 0.85; }
.nav-btn:hover { background: var(--source-tone-36); color: var(--source-tone-32); }
.nav-btn.active {
  background: var(--source-tone-30);
  color: var(--navy);
  box-shadow: var(--shadow-xs);
}
.nav-btn.active .icon { opacity: 1; }

.header-actions { display: flex; gap: 9px; justify-self: end; flex-shrink: 0; }

.ghost-btn, .admin-btn {
  border: 1px solid var(--source-tone-37);
  background: transparent;
  color: var(--source-tone-38);
  padding: 9px 15px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: 0.18s ease;
}
.ghost-btn:hover, .admin-btn:hover {
  background: var(--source-tone-36);
  border-color: var(--source-tone-39);
}
.admin-btn.is-admin {
  background: var(--source-tone-40);
  border-color: var(--source-tone-40);
  color: var(--source-tone-41);
}
.admin-btn.is-admin .icon { color: var(--gold); }

/* ─────────── SUB BAR ─────────── */
.sub-bar {
  background: var(--paper);
  border-bottom: 1px solid var(--line);
}
.sub-bar-inner {
  max-width: 1240px;
  margin: 0 auto;
  padding: 14px 26px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  flex-wrap: wrap;
}
.period-nav { display: flex; align-items: center; gap: 10px; }

.arrow-btn {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--ink-2);
  display: grid;
  place-items: center;
  transition: 0.16s ease;
}
.arrow-btn .icon { width: 16px; height: 16px; }
.arrow-btn:hover {
  background: var(--accent-soft);
  border-color: var(--accent-line);
  color: var(--accent);
}

.period-label {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 230px;
  justify-content: center;
}
.period-month {
  font-family: var(--font-display);
  font-size: 21px;
  font-weight: 700;
  color: var(--ink);
}
.period-year {
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0;
  color: var(--accent);
  background: var(--accent-soft);
  border: 1px solid var(--accent-line);
  padding: 3px 11px;
  border-radius: 999px;
}

.today-btn {
  border: 1px solid var(--line);
  background: var(--paper);
  padding: 8px 14px;
  border-radius: 10px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: 0.16s;
}
.today-btn .icon { width: 14px; height: 14px; }
.today-btn:hover { background: var(--canvas-2); color: var(--ink); }

.legend { display: flex; gap: 18px; flex-wrap: wrap; font-size: 12px; color: var(--ink-3); }
.legend-item { display: flex; align-items: center; gap: 7px; letter-spacing: 0; }
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  box-shadow: inset 0 0 0 1.5px var(--source-tone-42);
}
.dot.sunday { background: var(--sunday); }
.dot.saturday { background: var(--saturday); }
.dot.filled {
  background: transparent;
  border: 1.5px solid var(--ok);
  position: relative;
}
.dot.filled::after {
  content: "";
  position: absolute;
  inset: 1.5px;
  background: var(--ok);
  border-radius: 50%;
}

/* ─────────── MAIN / TABS ─────────── */
.app-main {
  max-width: 1240px;
  margin: 0 auto;
  padding: 28px 26px 70px;
}
.tab-panel { display: none; animation: fade 0.28s ease; }
.tab-panel.active { display: block; }
@keyframes fade {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}

.hint {
  text-align: center;
  color: var(--ink-3);
  font-size: 13px;
  margin-top: 20px;
  letter-spacing: 0;
}
.hint.center { text-align: center; }

/* ─────────── CALENDARIO ─────────── */
.cal-filter-bar {
  display: flex;
  gap: 10px;
  margin-bottom: 18px;
  align-items: center;
  flex-wrap: wrap;
}
.filter-btn {
  background: var(--paper);
  border: 1.5px solid var(--line);
  color: var(--ink-2);
  padding: 8px 16px;
  border-radius: 20px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: 0.15s ease;
}
.filter-btn:hover {
  border-color: var(--accent);
  color: var(--ink);
}
.filter-btn.active {
  background: var(--navy);
  color: var(--source-tone-32);
  border-color: var(--navy);
  box-shadow: 0 2px 6px var(--source-tone-43);
}
.filter-btn .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.filter-btn .dot.saturday { background: var(--source-tone-44); }
.filter-btn .dot.sunday { background: var(--source-tone-45); }
.filter-btn.active .dot.saturday, .filter-btn.active .dot.sunday { background: var(--source-tone-32); }

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 14px;
}
.cal-weekday {
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0;
  color: var(--ink-4);
  padding: 4px 0 8px;
}
.cal-cell {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  min-height: 124px;
  padding: 13px 14px;
  position: relative;
  transition: 0.18s ease;
}
.cal-cell.empty {
  background: transparent;
  border: 1px dashed var(--line-strong);
  opacity: 0.45;
}
.cal-cell.day { cursor: pointer; }
.cal-cell.day:hover {
  border-color: var(--accent-line);
  box-shadow: var(--shadow);
  transform: translateY(-3px);
}

.cal-daynum {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 700;
  line-height: 1;
  color: var(--ink);
}
.cal-cell.sunday {
  border-left: 5px solid var(--source-tone-46);
  background: linear-gradient(135deg, var(--source-tone-47) 0%, var(--paper) 45%);
}
.cal-cell.saturday {
  border-left: 5px solid var(--source-tone-48);
  background: linear-gradient(135deg, var(--source-tone-49) 0%, var(--paper) 45%);
}

.cal-tag {
  display: inline-flex;
  align-items: center;
  margin-top: 7px;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0;
  padding: 4px 10px;
  border-radius: 999px;
  box-shadow: 0 1px 2px var(--source-tone-50);
}
.cal-tag.sunday { background: var(--source-tone-46); color: var(--source-tone-32); }
.cal-tag.saturday { background: var(--source-tone-48); color: var(--source-tone-32); }

.cal-preview {
  margin-top: 10px;
  font-size: 11.5px;
  color: var(--ink-3);
  line-height: 1.5;
}
.cal-preview strong {
  color: var(--ink-2);
  display: block;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0;
  margin-bottom: 1px;
}
.cal-empty-note {
  margin-top: 10px;
  font-size: 11px;
  color: var(--ink-4);
  font-style: italic;
}
.cal-filled-mark {
  position: absolute;
  top: 14px;
  right: 14px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ok);
  box-shadow: 0 0 0 3.5px var(--source-tone-51);
}
.cal-today-ring {
  position: absolute;
  inset: 0;
  border-radius: var(--radius);
  border: 1.5px solid var(--accent);
  pointer-events: none;
}

/* ─────────── LISTA DEL MES ─────────── */
.month-list { display: flex; flex-direction: column; gap: 12px; }

.month-item {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  transition: 0.18s ease;
}
.month-item:hover { box-shadow: var(--shadow); border-color: var(--line-strong); }

.month-item-head {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 16px 20px;
  cursor: pointer;
  transition: 0.15s;
}
.month-item-head:hover { background: var(--source-tone-52); }

.date-chip {
  min-width: 72px;
  text-align: center;
  background: var(--canvas);
  border: 1px solid var(--line);
  border-radius: 11px;
  padding: 9px 8px;
}
.date-chip .dow {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0;
  color: var(--ink-3);
}
.date-chip .dnum {
  font-family: var(--font-display);
  font-size: 21px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.15;
}
.month-item-title { flex: 1; }
.month-item-title h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0;
}
.month-item-title p {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--ink-3);
}

.status-pill {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.status-pill .icon { width: 11px; height: 11px; }
.status-pill.ok {
  color: var(--ok);
  background: var(--ok-soft);
  border-color: var(--source-tone-53);
}
.status-pill.empty {
  color: var(--ink-3);
  background: var(--canvas);
  border-color: var(--line);
}
.month-item .chev {
  color: var(--ink-4);
  transition: 0.2s;
}
.month-item .chev .icon { width: 16px; height: 16px; }
.month-item.open .chev { transform: rotate(180deg); }

.month-item-body {
  padding: 0 20px 18px;
  border-top: 1px solid var(--line);
  display: none;
}
.month-item.open .month-item-body { display: block; padding-top: 16px; }

.mini-songs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.mini-song {
  background: var(--paper);
  border: 1px solid var(--line);
  color: var(--ink-2);
  font-size: 12.5px;
  padding: 6px 11px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.mini-song .icon { width: 12px; height: 12px; color: var(--ink-4); }
.mini-song em { color: var(--ink-4); font-style: normal; }
.mini-people {
  font-size: 12.5px;
  color: var(--ink-2);
  line-height: 1.75;
}
.mini-people strong { color: var(--navy-3); font-weight: 700; }

/* ─────────── AÑO ─────────── */
.year-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 18px;
}
.month-card {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  transition: 0.18s;
}
.month-card:hover { box-shadow: var(--shadow); }
.month-card-head {
  background: var(--navy);
  color: var(--source-tone-27);
  padding: 15px 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.month-card-head h3 {
  margin: 0;
  font-family: var(--font-display);
  font-size: 16.5px;
  font-weight: 700;
  letter-spacing: 0;
}
.month-card-head span {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: uppercase;
  color: var(--source-tone-54);
  background: var(--source-tone-36);
  border: 1px solid var(--source-tone-55);
  padding: 4px 10px;
  border-radius: 999px;
}
.month-card-body { padding: 8px; }

.year-day {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 11px;
  border-radius: 9px;
  cursor: pointer;
  transition: 0.15s;
  border: 1px solid transparent;
}
.year-day:hover { background: var(--canvas); border-color: var(--line); }
.year-day .yd-date {
  min-width: 92px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--ink-2);
  letter-spacing: 0;
}
.year-day .yd-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.year-day .yd-dot.sunday { background: var(--sunday); }
.year-day .yd-dot.saturday { background: var(--saturday); }
.year-day .yd-info {
  flex: 1;
  font-size: 12px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.year-day .yd-badge {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--source-tone-56);
  background: var(--ok-soft);
  color: var(--ok);
}
.year-day .yd-badge.empty {
  background: var(--canvas);
  border-color: var(--line);
  color: var(--ink-4);
  font-weight: 600;
}

/* ─────────── AJUSTES ─────────── */
.settings-card {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 34px;
  max-width: 880px;
  margin: 0 auto;
  box-shadow: var(--shadow-xs);
}
.settings-head {
  display: flex;
  gap: 18px;
  align-items: flex-start;
  margin-bottom: 8px;
}
.settings-icon {
  width: 48px;
  height: 48px;
  border-radius: 13px;
  background: var(--accent-soft);
  color: var(--accent);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border: 1px solid var(--accent-line);
}
.settings-icon .icon { width: 22px; height: 22px; }
.settings-head h2 {
  margin: 2px 0 6px;
  font-family: var(--font-display);
  font-size: 23px;
  font-weight: 700;
}
.settings-desc {
  color: var(--ink-3);
  font-size: 14px;
  margin: 0;
  line-height: 1.65;
  max-width: 58ch;
}

.settings-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  padding: 20px 0;
  border-top: 1px solid var(--line);
  margin-top: 22px;
  flex-wrap: wrap;
}
.settings-row-info { display: flex; gap: 14px; align-items: center; }
.settings-row-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--canvas);
  border: 1px solid var(--line);
  color: var(--ink-2);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.settings-row-icon.danger { background: var(--danger-soft); border-color: var(--source-tone-57); color: var(--danger); }
.settings-row h3 { margin: 0 0 3px; font-size: 14.5px; font-weight: 700; }
.settings-row p { margin: 0; font-size: 13px; color: var(--ink-3); }

.pwd-group { display: flex; gap: 8px; }
.pwd-group input {
  padding: 11px 13px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  outline: none;
  width: 190px;
  transition: 0.15s;
}
.pwd-group input:focus { border-color: var(--accent); box-shadow: 0 0 0 3px var(--source-tone-58); }

.primary-btn {
  background: var(--navy);
  color: var(--source-tone-32);
  border: 1px solid var(--navy);
  padding: 11px 18px;
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: 0.17s ease;
}
.primary-btn:hover {
  background: var(--navy-2);
  border-color: var(--navy-2);
  transform: translateY(-1px);
  box-shadow: 0 6px 16px var(--source-tone-59);
}
.primary-btn.wide {
  width: 100%;
  justify-content: center;
  margin-top: 14px;
}

.danger-btn {
  background: var(--danger-soft);
  color: var(--danger);
  border: 1px solid var(--source-tone-57);
  padding: 11px 18px;
  border-radius: var(--radius-sm);
  font-size: 13.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  transition: 0.16s;
}
.danger-btn:hover { background: var(--source-tone-60); border-color: var(--source-tone-61); }
.file-label { cursor: pointer; }

.stats-box {
  margin-top: 26px;
  background: var(--canvas);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 18px 20px;
  font-size: 13.5px;
  color: var(--ink-2);
  line-height: 1.9;
}
.stats-box strong { color: var(--ink); }

/* ─────────── VISOR PDF (estilo Adobe Reader) ─────────── */
.pdf-viewer {
  display: flex;
  flex-direction: column;
  height: calc(100vh - 48px);
  height: calc(100dvh - 48px);
  max-height: 920px;
  background: var(--source-tone-62);
  border-radius: 14px;
  overflow: hidden;
  box-shadow: var(--shadow-lg);
}

/* Barra de herramientas superior */
.pdf-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--source-tone-63);
  border-bottom: 1px solid var(--source-tone-64);
  color: var(--source-tone-65);
  flex-shrink: 0;
  z-index: 30;
}
.pdf-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 34px;
  height: 34px;
  padding: 0 9px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--source-tone-66);
  transition: 0.15s;
}
.pdf-tool:hover { background: var(--source-tone-67); color: var(--source-tone-32); }
.pdf-tool:active { background: var(--source-tone-68); }
.pdf-tool .icon { width: 16px; height: 16px; }
.pdf-tool.close:hover { background: var(--danger); color: var(--source-tone-32); }
.pdf-tool.fit { font-size: 12.5px; font-weight: 600; }

.pdf-filename {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--source-tone-69);
  letter-spacing: 0;
}
.pdf-filename .icon { width: 15px; height: 15px; color: var(--source-tone-70); flex-shrink: 0; }
.pdf-filename span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pdf-zoom-controls {
  display: flex;
  align-items: center;
  gap: 2px;
  background: var(--source-tone-71);
  border: 1px solid var(--source-tone-72);
  border-radius: 9px;
  padding: 3px;
}
.pdf-zoom-level {
  min-width: 52px;
  text-align: center;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--source-tone-65);
  font-variant-numeric: tabular-nums;
  user-select: none;
}
.fit-label { display: inline; }

/* Lienzo gris + página blanca */
.pdf-canvas {
  flex: 1;
  overflow: auto;
  background: var(--source-tone-62);
  background-image:
    radial-gradient(ellipse at 50% 0%, var(--source-tone-73), transparent 55%);
  padding: 26px 16px 90px;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior: contain;
}
.pdf-stage {
  display: flex;
  min-height: 100%;
  /* flex + margin:auto en la página: la centra vertical y horizontalmente
     cuando hay espacio, y colapsa a 0 al desbordar → el scroll arranca
     desde el borde superior izquierdo (sin recortes) */
}
.pdf-page {
  box-shadow:
    0 2px 6px var(--source-tone-74),
    0 16px 48px var(--source-tone-75);
  border-radius: 4px;
  border: 1px solid var(--source-tone-76);
  margin: auto; /* centra en ambos ejes; colapsa al desbordar */
  /* ancho de "página" estilo hoja; el zoom CSS escala todo el layout */
  width: 860px;
  max-width: none;
  zoom: 1;
}

/* Indicador flotante de zoom (esquina inferior) */
.pdf-zoom-float {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 4px;
  background: var(--source-tone-77);
  border: 1px solid var(--source-tone-55);
  border-radius: 999px;
  padding: 5px 8px;
  color: var(--source-tone-65);
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 24px var(--source-tone-74);
  z-index: 25;
  user-select: none;
}
.pdf-float-btn {
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--source-tone-65);
  display: grid;
  place-items: center;
  transition: 0.15s;
}
.pdf-float-btn:hover { background: var(--source-tone-78); }
.pdf-float-btn:active { background: var(--source-tone-79); }
.pdf-float-btn .icon { width: 16px; height: 16px; }
#zoom-level-f { min-width: 48px; text-align: center; }

/* Indicación para visitantes: banner superior centrado */
.viewer-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin: 0;
  padding: 10px 16px;
  background: var(--source-tone-63);
  color: var(--source-tone-69);
  border-bottom: 1px solid var(--source-tone-64);
  font-size: 13px;
  font-weight: 500;
  text-align: center;
  flex-shrink: 0;
  z-index: 31;
}
.viewer-banner.hidden { display: none; }
.viewer-banner .icon { width: 14px; height: 14px; color: var(--source-tone-70); }

/* Utilidad: ocultar elementos (ej. pestaña Ajustes para no-admins) */
.hidden { display: none !important; }

/* ─────────── OVERLAY / PANEL DE SERVICIO ─────────── */
.overlay {
  position: fixed;
  inset: 0;
  background: var(--source-tone-80);
  backdrop-filter: blur(5px);
  z-index: 100;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 36px 16px;
  overflow-y: auto;
  animation: fade 0.22s ease;
}
.overlay.hidden { display: none; }

.service-panel { width: min(980px, 100%); position: relative; }

.close-btn {
  position: absolute;
  top: -14px;
  right: -10px;
  z-index: 5;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 0;
  background: var(--navy);
  color: var(--source-tone-32);
  display: grid;
  place-items: center;
  box-shadow: var(--shadow-lg);
  transition: 0.16s;
}
.close-btn .icon { width: 15px; height: 15px; }
.close-btn:hover { background: var(--danger); transform: rotate(90deg); }

/* Planilla */
.sheet {
  background: var(--paper);
  border-radius: 4px;
  overflow: hidden;
  box-shadow: var(--shadow-lg);
  border: 1.5px solid var(--source-tone-81);
}
.sheet-sticky {
  position: static;
  z-index: 12;
  background: var(--paper);
}
.sheet-head {
  background: var(--source-tone-82);
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 20px;
  border-bottom: 1.5px solid var(--source-tone-81);
}
.sheet-logo {
  width: 48px;
  height: 48px;
  background: var(--paper);
  border: 1px solid var(--source-tone-81);
  border-radius: 6px;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex-shrink: 0;
}
.sheet-titles { flex: 1; text-align: center; }
.sheet-title {
  font-family: var(--font-display);
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 0;
  color: var(--source-tone-81);
  text-transform: uppercase;
}
.sheet-subtitle {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0;
  color: var(--source-tone-83);
  margin-top: 2px;
}
.sheet-badge {
  min-width: 40px;
  display: grid;
  place-items: center;
  color: var(--source-tone-81);
}
.sheet-badge .icon { width: 24px; height: 24px; stroke-width: 1.5; }

.sheet-date-row {
  display: flex;
  justify-content: center;
  gap: 12px;
  align-items: center;
  padding: 10px 20px;
  border-bottom: 1.5px solid var(--source-tone-81);
  background: var(--source-tone-5);
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
  color: var(--source-tone-81);
}
.sheet-date-row strong { font-weight: 800; }

.sheet-body {
  display: grid;
  grid-template-columns: 1fr 1.4fr;
}
.sheet-left { border-right: 1.5px solid var(--source-tone-81); }
.sheet-right { display: flex; flex-direction: column; }

/* Roles */
.roles-table { display: flex; flex-direction: column; }
.role-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-bottom: 1px solid var(--source-tone-81);
  min-height: 40px;
}
.role-row > div {
  padding: 8px 12px;
  font-size: 13px;
  display: flex;
  align-items: center;
}
.role-name {
  font-weight: 700;
  border-right: 1px solid var(--source-tone-81);
  background: var(--paper);
  color: var(--source-tone-81);
}
.role-person { color: var(--source-tone-83); }

.voces-block { border-top: 1.5px solid var(--source-tone-81); }
.voces-head {
  background: var(--source-tone-82);
  text-align: center;
  font-weight: 800;
  font-size: 12.5px;
  letter-spacing: 0;
  padding: 10px;
  border-bottom: 1px solid var(--source-tone-81);
  color: var(--source-tone-81);
}
.voces-list { display: flex; flex-direction: column; }
.voces-row {
  padding: 10px 14px;
  font-size: 13px;
  text-align: center;
  border-bottom: 1px solid var(--source-tone-81);
  color: var(--source-tone-83);
}
.voces-row:last-child { border-bottom: 0; }

/* Secciones / canciones */
.section-block { border-bottom: 1px solid var(--source-tone-81); }
.section-block:last-child { border-bottom: 0; flex: 1; }
.section-title {
  text-align: center;
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0;
  padding: 10px 10px;
  background: var(--source-tone-82);
  border-bottom: 1px solid var(--source-tone-81);
  position: relative;
  color: var(--source-tone-81);
  text-transform: uppercase;
}
.song-row {
  display: grid;
  grid-template-columns: 1fr 155px;
  border-bottom: 1px solid var(--source-tone-81);
  min-height: 40px;
}
.song-row:last-child { border-bottom: 0; }
.song-main {
  padding: 8px 12px;
  font-size: 13px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  border-right: 1px solid var(--source-tone-81);
}
.song-name { font-weight: 700; color: var(--source-tone-81); }
.song-source {
  font-size: 11px;
  color: var(--source-tone-84);
  font-style: italic;
  letter-spacing: 0;
}
.song-lead {
  padding: 8px 10px;
  font-size: 12.5px;
  color: var(--source-tone-83);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.sheet-foot {
  border-top: 1.5px solid var(--line-ink);
  padding: 11px 18px;
  font-size: 12px;
  color: var(--ink-3);
  display: flex;
  justify-content: space-between;
  background: var(--source-tone-52);
  letter-spacing: 0;
}

/* ─────────── MODO EDICIÓN ─────────── */
.edit-input {
  width: 100%;
  border: 1px solid transparent;
  background: transparent;
  padding: 4px 7px;
  border-radius: 6px;
  font-size: 13.5px;
  color: inherit;
  outline: none;
  transition: 0.15s;
}
.edit-input:hover { border-color: var(--line-strong); background: var(--source-tone-52); }
.edit-input:focus {
  border-color: var(--accent);
  background: var(--paper);
  box-shadow: 0 0 0 3px var(--source-tone-85);
}
.edit-input.bold { font-weight: 700; }
.edit-input.italic-src { font-style: italic; font-size: 12px; color: var(--ink-3); }
.edit-input.center { text-align: center; }

.del-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  right: 8px;
  border: 0;
  background: transparent;
  color: var(--ink-4);
  display: grid;
  place-items: center;
  padding: 4px;
  border-radius: 6px;
  opacity: 0;
  transition: 0.15s;
}
.del-btn .icon { width: 13px; height: 13px; }
.section-title:hover .del-btn { opacity: 1; }
.del-btn:hover { background: var(--danger-soft); color: var(--danger); }

.song-del {
  border: 0;
  background: transparent;
  color: var(--ink-4);
  display: grid;
  place-items: center;
  padding: 3px;
  border-radius: 6px;
  opacity: 0;
  transition: 0.15s;
}
.song-del .icon { width: 13px; height: 13px; }
.song-row:hover .song-del, .role-row:hover .song-del, .voces-row:hover .song-del { opacity: 1; }
.song-del:hover { color: var(--danger); background: var(--danger-soft); }

.add-line-btn {
  width: 100%;
  border: 1px dashed var(--accent-line);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
  padding: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: 0.15s;
}
.add-line-btn .icon { width: 13px; height: 13px; }
.add-line-btn:hover { background: var(--source-tone-86); border-color: var(--accent); }

/* Toolbar admin */
.admin-toolbar {
  margin-top: 14px;
  background: var(--navy);
  color: var(--source-tone-27);
  border-radius: 13px;
  padding: 13px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  box-shadow: var(--shadow);
  border: 1px solid var(--source-tone-36);
}
.admin-toolbar.hidden { display: none; }
.admin-pill {
  background: var(--source-tone-87);
  color: var(--source-tone-88);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid var(--source-tone-89);
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.admin-pill .icon { width: 13px; height: 13px; color: var(--source-tone-90); }
.admin-toolbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.tool-btn {
  border: 1px solid var(--source-tone-91);
  background: var(--source-tone-34);
  color: var(--source-tone-92);
  padding: 9px 14px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 7px;
  transition: 0.16s;
}
.tool-btn .icon { width: 14px; height: 14px; }
.tool-btn:hover { background: var(--source-tone-93); color: var(--source-tone-32); }
.tool-btn.primary {
  background: var(--source-tone-27);
  border-color: var(--source-tone-27);
  color: var(--navy);
}
.tool-btn.primary:hover { background: var(--source-tone-32); }
.tool-btn.danger:hover { background: var(--source-tone-94); color: var(--source-tone-95); border-color: var(--source-tone-96); }

/* ─────────── LOGIN ─────────── */
.login-card {
  background: var(--paper);
  border-radius: 20px;
  padding: 38px 32px;
  width: min(400px, 100%);
  box-shadow: var(--shadow-lg);
  position: relative;
  margin: auto;
  text-align: center;
  border: 1px solid var(--line);
}
.login-logo {
  width: 58px;
  height: 58px;
  margin: 0 auto;
  border-radius: 16px;
  background: var(--accent-soft);
  border: 1px solid var(--accent-line);
  color: var(--accent);
  display: grid;
  place-items: center;
}
.login-logo .icon { width: 26px; height: 26px; }
.login-card h2 {
  margin: 16px 0 6px;
  font-family: var(--font-display);
  font-size: 21px;
  font-weight: 700;
}
.login-card p { margin: 0; color: var(--ink-3); font-size: 13.5px; line-height: 1.55; }
.login-card form { margin-top: 20px; text-align: left; }

.input-with-icon {
  position: relative;
  display: flex;
  align-items: center;
}
.input-with-icon .icon {
  position: absolute;
  left: 14px;
  width: 16px;
  height: 16px;
  color: var(--ink-4);
  pointer-events: none;
}
.input-with-icon input {
  width: 100%;
  padding: 13px 14px 13px 42px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  font-size: 15px;
  outline: none;
  transition: 0.16s;
  background: var(--canvas);
}
.input-with-icon input:focus {
  border-color: var(--accent);
  background: var(--paper);
  box-shadow: 0 0 0 3px var(--source-tone-85);
}
.login-error { color: var(--danger); font-size: 13px; margin-top: 9px; font-weight: 600; }
.login-error.hidden { display: none; }
.login-hint { margin-top: 15px !important; font-size: 12.5px !important; }

#dup-overlay .login-card select {
  width: 100%;
  margin-top: 16px;
  padding: 13px 14px;
  border: 1.5px solid var(--line);
  border-radius: 12px;
  font-size: 14.5px;
  outline: none;
  background: var(--canvas);
}
#dup-overlay .login-card select:focus { border-color: var(--accent); background: var(--paper); }

/* ─────────── TOAST ─────────── */
.toast {
  position: fixed;
  bottom: 28px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--navy);
  color: var(--source-tone-27);
  padding: 13px 22px;
  border-radius: 12px;
  font-size: 13.5px;
  font-weight: 600;
  z-index: 300;
  box-shadow: var(--shadow-lg);
  display: flex;
  align-items: center;
  gap: 9px;
  border: 1px solid var(--source-tone-67);
  animation: toastIn 0.26s ease;
}
.toast.hidden { display: none; }
@keyframes toastIn {
  from { opacity: 0; transform: translate(-50%, 14px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

/* ─────────── FOOTER ─────────── */
.app-footer {
  text-align: center;
  padding: 34px 16px 40px;
  color: var(--ink-3);
  font-size: 12.5px;
  letter-spacing: 0;
  border-top: 1px solid var(--line);
  background: var(--paper);
}
.footer-mark {
  width: 40px;
  height: 40px;
  margin: 0 auto 12px;
  border-radius: 12px;
  background: var(--canvas);
  border: 1px solid var(--line);
  color: var(--ink-3);
  display: grid;
  place-items: center;
}
.footer-mark .icon { width: 17px; height: 17px; }
.app-footer p { margin: 0; }

/* ─────────── LISTA MÓVIL DE FINES DE SEMANA ─────────── */
.cal-mobile-list {
  display: none;
  flex-direction: column;
  gap: 10px;
}
.m-day {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  text-align: left;
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  padding: 14px 16px;
  transition: 0.16s ease;
  min-height: 68px;
}
.m-day:active { transform: scale(0.985); background: var(--source-tone-52); }
.m-day.has-list { border-color: var(--accent-line); }
.m-day-num {
  font-family: var(--font-display);
  font-size: 26px;
  font-weight: 700;
  line-height: 1;
  min-width: 42px;
  text-align: center;
  color: var(--ink);
}
.m-day-info { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.m-day-dow {
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0;
  color: var(--ink-2);
}
.m-day-dow.sunday { color: var(--sunday); }
.m-day-dow.saturday { color: var(--saturday); }
.m-day-sub {
  font-size: 12px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.m-day-status {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--canvas);
  color: var(--ink-4);
  flex-shrink: 0;
}
.m-day-status .icon { width: 15px; height: 15px; }
.m-day-status.ok { background: var(--ok-soft); color: var(--ok); }

/* ─────────── RESPONSIVE ─────────── */

/* ── Tabletas grandes / notebooks ── */
@media (max-width: 1080px) {
  .header-inner {
    grid-template-columns: auto auto;
    grid-template-areas:
      "brand actions"
      "nav nav";
    gap: 12px 16px;
  }
  .brand { grid-area: brand; }
  .header-actions { grid-area: actions; }
  .main-nav {
    grid-area: nav;
    justify-self: stretch;
    justify-content: center;
  }
}

/* ── Tabletas ── */
@media (max-width: 900px) {
  .app-main { padding: 22px 18px 60px; }
  .header-inner, .sub-bar-inner { padding-left: 18px; padding-right: 18px; }

  .calendar-grid { gap: 7px; }
  .cal-cell { min-height: 96px; padding: 9px 10px; }
  .cal-preview { display: none; }
  .cal-daynum { font-size: 18px; }

  /* La planilla NUNCA cambia de disposición: siempre layout escritorio */
  .period-label { min-width: 160px; }
  .legend { display: none; }
  .settings-card { padding: 26px 20px; }
  .settings-row { gap: 14px; }

  .overlay { padding: 24px 12px; }
  .service-panel { width: min(720px, 100%); }
  .admin-toolbar { flex-direction: column; align-items: stretch; }
  .admin-toolbar-actions { justify-content: center; }
}

/* ── Teléfonos grandes (≤640px): lista de fines de semana en vez de grilla ── */
@media (max-width: 640px) {
  /* Header: marca + acciones arriba, nav abajo tipo tab-bar */
  .header-inner {
    grid-template-columns: 1fr auto;
    grid-template-areas:
      "brand actions"
      "nav nav";
    gap: 10px 12px;
    padding: 12px 14px;
  }
  .brand { gap: 10px; }
  .brand-logo { width: 40px; height: 40px; font-size: 13.5px; border-radius: 10px; }
  .brand-text h1 { font-size: 16.5px; }
  .brand-text p { font-size: 9px; letter-spacing: 0; }

  .main-nav {
    justify-content: stretch;
    padding: 4px;
    gap: 3px;
    border-radius: 10px;
  }
  .nav-btn {
    flex: 1;
    justify-content: center;
    padding: 10px 6px;
    font-size: 12px;
    gap: 6px;
    border-radius: 7px;
    min-height: 42px;
  }
  .nav-btn .icon { width: 15px; height: 15px; }

  .ghost-btn { display: none; }
  .admin-btn { padding: 9px 13px; font-size: 12.5px; }

  /* Barra de período compacta */
  .sub-bar-inner { padding: 10px 14px; gap: 10px; }
  .period-nav { flex: 1; gap: 8px; }
  .period-label { min-width: 0; flex: 1; gap: 7px; }
  .period-month { font-size: 17px; }
  .period-year { font-size: 11.5px; padding: 2px 9px; letter-spacing: 0; }
  .arrow-btn { width: 38px; height: 38px; }
  .today-btn { padding: 9px 12px; min-height: 38px; }
  .legend { display: none; }

  .app-main { padding: 16px 14px 56px; }

  /* Calendario → lista táctil de fines de semana */
  .calendar-grid { display: none; }
  .cal-mobile-list { display: flex; }
  #tab-calendar .hint { margin-top: 14px; font-size: 12px; }

  /* Lista del mes */
  .month-item-head {
    gap: 12px;
    padding: 13px 14px;
    align-items: flex-start;
  }
  .date-chip { min-width: 58px; padding: 7px 6px; }
  .date-chip .dnum { font-size: 18px; }
  .date-chip .dow { font-size: 9px; letter-spacing: 0; }
  .month-item-title h3 { font-size: 14px; line-height: 1.35; }
  .month-item-title p { font-size: 12px; }
  .status-pill { display: none; }
  .month-item-body { padding: 0 14px 15px; }
  .mini-songs { gap: 6px; }
  .mini-song { font-size: 11.5px; padding: 5px 9px; }

  /* Año */
  .year-grid { grid-template-columns: 1fr; gap: 14px; }
  .year-day { padding: 11px 10px; gap: 9px; }
  .year-day .yd-date { min-width: 78px; font-size: 12px; }
  .year-day .yd-badge { display: none; }

  /* Ajustes */
  .settings-card { padding: 22px 16px; border-radius: 14px; }
  .settings-head { gap: 12px; }
  .settings-icon { width: 42px; height: 42px; }
  .settings-head h2 { font-size: 20px; }
  .settings-row {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    padding: 16px 0;
  }
  .settings-row-info { align-items: flex-start; }
  .pwd-group { flex-direction: column; }
  .pwd-group input { width: 100%; }
  .primary-btn, .danger-btn, .file-label { justify-content: center; width: 100%; }

  /* Visor PDF a pantalla completa */
  .overlay {
    padding: 0;
    align-items: stretch;
    background: var(--source-tone-97);
  }
  .service-panel.pdf-viewer {
    width: 100%;
    height: 100vh;
    height: 100dvh;
    max-height: none;
    border-radius: 0;
    padding-top: env(safe-area-inset-top);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .pdf-toolbar { padding: 8px 8px 8px 10px; gap: 6px; }
  .fit-label { display: none; }
  .pdf-tool.fit { min-width: 34px; padding: 0 8px; }
  .pdf-filename { font-size: 12px; }
  .pdf-zoom-level { min-width: 44px; font-size: 12px; }

  .pdf-canvas { padding: 14px 8px 96px; }
  /* La página conserva el MISMO ancho y layout de escritorio;
     solo se escala con el zoom (como un PDF real) */
  .pdf-page {
    width: 860px;
    max-width: none;
    border-radius: 4px;
  }
  .pdf-zoom-float { bottom: calc(16px + env(safe-area-inset-bottom)); }

  /* Banner de visitante: arriba, centrado, cómodo en móvil */
  .viewer-banner {
    padding: 11px 14px calc(11px);
    padding-top: calc(11px + env(safe-area-inset-top));
    font-size: 12.5px;
    line-height: 1.4;
  }

  /* Toolbar admin: grilla de 2 columnas */
  .admin-toolbar {
    margin: 0;
    border-radius: 0;
    padding: 12px 14px calc(12px + env(safe-area-inset-bottom));
    position: sticky;
    bottom: 0;
    z-index: 15;
  }
  .admin-pill { align-self: center; }
  .admin-toolbar-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    width: 100%;
  }
  .tool-btn {
    justify-content: center;
    min-height: 44px;
    padding: 10px 8px;
    font-size: 12.5px;
  }
  .tool-btn.primary { grid-column: 1 / -1; }

  /* Login / duplicar: tarjeta cómoda */
  .login-card {
    margin: auto 12px;
    padding: 30px 22px;
    border-radius: 16px;
    width: 100%;
  }
  .login-logo { width: 52px; height: 52px; }
  .input-with-icon input { padding: 14px 14px 14px 42px; font-size: 16px; }
  #dup-overlay .login-card select { font-size: 16px; }

  /* Toast arriba del toolbar si hace falta */
  .toast {
    bottom: calc(86px + env(safe-area-inset-bottom));
    left: 14px;
    right: 14px;
    transform: none;
    width: auto;
    justify-content: center;
    animation: toastInM 0.26s ease;
  }
  @keyframes toastInM {
    from { opacity: 0; transform: translateY(12px); }
    to { opacity: 1; transform: none; }
  }

  .app-footer { padding: 26px 16px calc(30px + env(safe-area-inset-bottom)); }
}

/* ── Teléfonos chicos (≤400px) ── */
@media (max-width: 400px) {
  .brand-text p { display: none; }
  .brand-text h1 { font-size: 15.5px; }
  .admin-btn { padding: 9px 11px; font-size: 12px; gap: 6px; }

  .nav-btn { font-size: 11px; gap: 4px; padding: 9px 4px; }
  .nav-btn .icon { width: 14px; height: 14px; }

  .period-month { font-size: 15.5px; }
  .today-btn { padding: 8px 10px; font-size: 12px; }

  .m-day { padding: 12px 13px; gap: 11px; }
  .m-day-num { font-size: 23px; min-width: 36px; }
  .m-day-dow { font-size: 12px; }

  /* Planilla: sin cambios de layout (misma disposición siempre) */
  .admin-toolbar-actions { grid-template-columns: 1fr; }
  .tool-btn.primary { grid-column: auto; }

  .date-chip { min-width: 50px; }
  .month-item-head { padding: 12px; }
}

/* ── Muy chicos / landscape (≤360px) ── */
@media (max-width: 360px) {
  .header-inner { padding: 10px 10px; gap: 8px 10px; }
  .brand-logo { width: 36px; height: 36px; font-size: 12px; }
  .brand-text h1 { font-size: 14.5px; }
  .admin-btn .icon { display: none; }
  .nav-btn { font-size: 10.5px; }
  .nav-btn .icon { width: 13px; height: 13px; }
  .period-label { flex-direction: column; align-items: center; gap: 2px; min-width: 90px; }
  .app-main { padding: 12px 10px 48px; }
  .settings-card { padding: 18px 13px; }
  .m-day-num { font-size: 21px; min-width: 32px; }
}

/* Landscape en teléfono: altura limitada */
@media (max-height: 500px) and (max-width: 900px) {
  .app-header { position: static; }
  .overlay { align-items: flex-start; }
  .pdf-viewer { height: calc(100vh - 16px); height: calc(100dvh - 16px); }
}

/* ─────────── PRINT ─────────── */
@media print {
  .app-header, .sub-bar, .app-footer, .admin-toolbar,
  .pdf-toolbar, .pdf-zoom-float, .viewer-banner, .close-btn,
  .hint, .month-list .status-pill { display: none !important; }
  body { background: var(--source-tone-32); }
  .overlay {
    position: static;
    background: none;
    padding: 0;
    display: block !important;
    overflow: visible;
    backdrop-filter: none;
  }
  .overlay.hidden { display: none !important; }
  .service-panel, .pdf-viewer {
    width: 100%;
    height: auto;
    max-height: none;
    background: var(--source-tone-32);
    border-radius: 0;
    box-shadow: none;
    overflow: visible;
  }
  .pdf-canvas {
    overflow: visible;
    background: var(--source-tone-32);
    background-image: none;
    padding: 0;
  }
  .pdf-stage { display: block; }
  .pdf-page {
    zoom: 1 !important;
    transform: none !important;
    box-shadow: none;
    border: 0;
    border-radius: 0;
    width: 100%;
    max-width: 100%;
  }
  .sheet { border-radius: 0; box-shadow: none; border: 1.5px solid var(--source-tone-98); }
  .sheet-sticky { position: static; }
  .tab-panel { display: none !important; }
  .month-item:hover, .cal-cell.day:hover { box-shadow: none; transform: none; }
}

:root { --background: var(--canvas); --foreground: var(--ink); --primary: var(--navy); --primary-foreground: var(--paper); --muted: var(--canvas-2); --muted-foreground: var(--ink-3); --border: var(--line); --ring: var(--accent); --card: var(--paper); --card-foreground: var(--ink); --font-sans: var(--font); }

/* React controls retain the imported source layout. */
.cal-cell.day { display: block; text-align: left; white-space: normal; width: 100%; }
.cal-cell.day .cal-tag { display: table; }
.m-day { justify-content: flex-start; white-space: normal; }
.month-item-head { width: 100%; border: 0; background: transparent; text-align: left; justify-content: flex-start; white-space: normal; }
.year-day { width: 100%; background: transparent; text-align: left; justify-content: flex-start; }
.brand-text p { white-space: normal; }
.pdf-canvas { min-height: 0; }
.pdf-page { flex-shrink: 0; }
.login-card .close-btn { top: 12px; right: 12px; }
.cloud-status { margin-top: 20px; padding: 14px; background: var(--danger-soft); color: var(--danger); border: 1px solid var(--line); border-radius: 8px; font-size: 13px; line-height: 1.6; }
.viewer-empty { padding: 40px 20px; text-align: center; color: var(--ink-3); }
.nav-btn, .ghost-btn, .admin-btn, .arrow-btn, .today-btn, .filter-btn, .pdf-tool { height: auto; }
.arrow-btn { height: 36px; }
.pdf-tool { height: 34px; }
@media (max-width: 640px) { .arrow-btn { height: 38px; } }
@media print { .app-main { display: none; } .overlay { backdrop-filter: none; } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; scroll-behavior: auto !important; } }

/* Planilla estilo hoja de cálculo (referencia calendario-cfa) */
.pdf-page.cfa-sheet { width: 960px; border-radius: 0; overflow: visible; background: var(--paper); padding: 0; font-family: Arial, Helvetica, sans-serif; color: var(--source-tone-81); border: 1px solid var(--source-tone-81); }
.cfa-sheet { --cfa-line: 1px solid var(--source-tone-81); --cfa-teal: oklch(0.75 0.035 210); }
.cfa-head { background: var(--cfa-teal); display: grid; grid-template-columns: 31% 1fr 31%; align-items: center; min-height: 68px; border-bottom: var(--cfa-line); }
.cfa-logo { height: 40px; width: auto; justify-self: center; mix-blend-mode: multiply; }
.cfa-title { text-align: center; font-weight: 700; font-size: 16px; }
.cfa-date { text-align: center; font-size: 16px; padding: 3px 4px; border-bottom: var(--cfa-line); }
.cfa-body { display: grid; grid-template-columns: 31.2% 1fr; }
.cfa-col { display: flex; flex-direction: column; }
.cfa-left { border-right: var(--cfa-line); }
.cfa-cell { min-height: 23px; padding: 2px 4px; font-size: 15px; line-height: 1.25; border-bottom: var(--cfa-line); display: flex; align-items: center; overflow-wrap: anywhere; }
.cfa-center { justify-content: center; text-align: center; }
.cfa-bold { font-weight: 700; }
.cfa-italic { font-style: italic; }
.cfa-teal { background: var(--cfa-teal); }
.cfa-tall { min-height: 46px; }
.cfa-pair, .cfa-row { display: grid; }
.cfa-pair { grid-template-columns: 1fr 1fr; }
.cfa-pair > .cfa-cell:first-child, .cfa-row > .cfa-cell:first-child { border-right: var(--cfa-line); }
.cfa-row { grid-template-columns: 73.5% 1fr; }
.cfa-fill { flex: 1; }
@media (max-width: 767px) {
  .pdf-page.cfa-sheet { width: 100%; zoom: 1; }
  .cfa-head { grid-template-columns: 1fr; gap: 4px; padding: 8px; }
  .cfa-body { grid-template-columns: 1fr; }
  .cfa-left { border-right: 0; }
  .cfa-right { border-top: var(--cfa-line); margin-top: 14px; }
  .cfa-fill { display: none; }
  .cfa-row { grid-template-columns: 2fr 1fr; }
}
@media (max-width: 639px) { .cfa-cell, .cfa-date, .cfa-title { font-size: 13px; } }
@media print { .pdf-page.cfa-sheet { width: 100%; border: 1px solid var(--source-tone-81); } }

/* Editor de la lista */
.ed-toggle { gap: 6px; padding: 0 12px !important; width: auto !important; font-weight: 700; }
.ed-wrap { flex: 1; overflow: auto; padding: 18px; background: var(--canvas); overscroll-behavior: contain; }
.ed-note { max-width: 1100px; margin: 0 auto 14px; font-size: 13px; color: var(--ink-3); background: var(--paper); border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; }
.ed-grid { max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 16px; align-items: start; }
.ed-col { display: flex; flex-direction: column; gap: 16px; min-width: 0; }
.ed-card { background: var(--paper); border: 1px solid var(--line); border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
.ed-card h3 { font-size: 13px; font-weight: 800; text-transform: uppercase; color: var(--ink); background: oklch(0.75 0.035 210); margin: -14px -14px 4px; padding: 10px 14px; border-radius: 10px 10px 0 0; }
.ed-wrap input { min-width: 0; width: 100%; height: 40px; border: 1px solid var(--line-strong); border-radius: 8px; padding: 0 10px; font-size: 15px; background: var(--paper); color: var(--ink); }
.ed-wrap input:focus { outline: 2px solid var(--accent); outline-offset: 0; }
.ed-line { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; align-items: center; }
.ed-pair { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; }
.ed-section { grid-template-columns: minmax(0, 1fr) auto auto auto; margin: -14px -14px 4px; padding: 8px 10px; background: oklch(0.75 0.035 210); border-radius: 10px 10px 0 0; }
.ed-title { font-weight: 800; text-transform: uppercase; }
.ed-song { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) minmax(0, 1fr) auto; gap: 6px; align-items: center; padding-bottom: 8px; border-bottom: 1px dashed var(--line); }
.ed-song-actions { display: flex; gap: 2px; }
.ed-icon { width: 36px; height: 36px; display: grid; place-items: center; border-radius: 8px; border: 0; background: transparent; color: var(--ink-3); cursor: pointer; }
.ed-icon svg { width: 17px; height: 17px; }
.ed-icon:hover { background: var(--canvas-2); color: var(--ink); }
.ed-icon.danger:hover { color: var(--danger); background: var(--danger-soft); }
.ed-add { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 40px; border: 1.5px dashed var(--line-strong); border-radius: 8px; background: transparent; color: var(--ink-2); font-weight: 700; font-size: 14px; cursor: pointer; }
.ed-add svg { width: 16px; height: 16px; }
.ed-add:hover { border-color: var(--accent); color: var(--accent); }
.ed-add-big { height: 48px; background: var(--paper); }
@media (max-width: 860px) { .ed-grid { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 600px) {
  .ed-wrap { padding: 12px 10px 40px; }
  .ed-song { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
  .ed-song > input:first-child { grid-column: 1 / -1; }
  .ed-song-actions { grid-column: 1 / -1; justify-content: flex-end; }
  .ed-wrap input { height: 44px; font-size: 16px; }
  .ed-toggle .ed-toggle-label { display: none; }
}
@media print { .ed-wrap { display: none !important; } }
.is-editing .pdf-zoom-float, .is-editing .pdf-zoom-controls > :not(.ed-toggle) { display: none !important; }

```

---

## `AGENTS.md`

```markdown
<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Repository migration
- Preserve the imported calendar layout in its React route and source-derived design tokens in global CSS so the original experience remains recognizable.
- Keep bundled examples credential-free and separate from live data; shared persistence and administrator editing must use Cloud authentication and server-controlled roles, never source shared passwords or browser storage.

```
