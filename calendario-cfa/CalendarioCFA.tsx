import { useEffect, useState } from "react";

type Musico = { rol: string; nombre: string };
type Fila = { tipo: "seccion" | "cancion"; texto: string; voces: string };
type Data = { titulo: string; fecha: string; musicos: Musico[]; voces: string[]; filas: Fila[] };

const INICIAL: Data = {
  titulo: "CALENDARIO DICIEMBRE",
  fecha: "DOMINGO 6 DE DICIEMBRE",
  musicos: [
    { rol: "Teclado", nombre: "Lucas Caballero" },
    { rol: "Eléctrica", nombre: "David Aranda" },
    { rol: "Electroacústica", nombre: "Noé Escobar" },
    { rol: "Batería", nombre: "A confirmar" },
    { rol: "Bajo", nombre: "Isaac Ortega" },
    { rol: "Sonido", nombre: "A confirmar" },
    { rol: "Multimedia", nombre: "Yoel" },
    { rol: "Redes", nombre: "Equipo Creativo" },
  ],
  voces: ["Heidy Fariña", "Damaris Ayala", "Gustavo Ayala"],
  filas: [
    { tipo: "cancion", texto: "Fue por amor (Cfa Music)", voces: "Heidy" },
    { tipo: "seccion", texto: "ALABANZAS", voces: "" },
    { tipo: "cancion", texto: "Glorioso dia (Passion)", voces: "Gustavo" },
    { tipo: "cancion", texto: "Celebraremos (Cfa Music)", voces: "Heidy" },
    { tipo: "cancion", texto: "Cristo eres hermoso (Toma tu lugar)", voces: "Gustavo - Damaris" },
    { tipo: "seccion", texto: "ADORACIÓN", voces: "" },
    { tipo: "cancion", texto: "Lo Harás Otra vez (Elevation Worship)", voces: "Gustavo" },
    { tipo: "seccion", texto: "DIEZMOS Y OFRENDAS", voces: "" },
    { tipo: "cancion", texto: "Aleluya (Ingrid Rosario)", voces: "Damaris" },
    { tipo: "seccion", texto: "SANTA CENA", voces: "" },
    { tipo: "cancion", texto: "Admirable (Melgar ft Cristine D'Clario)", voces: "Gustavo - Damaris" },
    { tipo: "seccion", texto: "FINAL", voces: "" },
    { tipo: "cancion", texto: "A CONVERSAR", voces: "" },
  ],
};

const KEY = "cfa-calendario";
const H = "h-[23px]";
const B = "border border-[oklch(0.2_0_0)]";
const TEAL = "bg-[oklch(0.75_0.035_210)]";

function Campo({ value, onChange, className = "" }: { value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full bg-transparent px-1 outline-none min-w-0 text-[13px] sm:text-[15px] focus:bg-[oklch(0.97_0.03_95)] ${className}`}
    />
  );
}

function BtnX({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} title="Quitar" className="no-print absolute -right-6 top-0 h-[23px] w-5 text-sm text-destructive opacity-40 hover:opacity-100">✕</button>
  );
}

export default function CalendarioCFA() {
  const [d, setD] = useState<Data>(INICIAL);
  useEffect(() => {
    const s = localStorage.getItem(KEY);
    if (s) try { setD(JSON.parse(s)); } catch {}
  }, []);
  const up = (n: Data) => { setD(n); localStorage.setItem(KEY, JSON.stringify(n)); };

  const setMus = (i: number, k: keyof Musico, v: string) => up({ ...d, musicos: d.musicos.map((m, j) => (j === i ? { ...m, [k]: v } : m)) });
  const setVoz = (i: number, v: string) => up({ ...d, voces: d.voces.map((x, j) => (j === i ? v : x)) });
  const setFila = (i: number, k: keyof Fila, v: string) => up({ ...d, filas: d.filas.map((f, j) => (j === i ? { ...f, [k]: v } : f)) });

  const izqFilas = d.musicos.length + 2 + d.voces.length;
  const derFilas = d.filas.length;
  const relleno = Math.max(0, izqFilas - derFilas);
  const rellenoIzq = Math.max(0, derFilas - izqFilas);

  return (
    <div className="min-h-screen bg-background px-7 py-4 sm:p-8 font-[Arial,Helvetica,sans-serif] text-[15px] text-[oklch(0.15_0_0)]">
      <style>{`@media print{.no-print{display:none!important}}`}</style>
      <div className="mx-auto max-w-[1112px]">
        <div className={`${B} ${TEAL} flex flex-col items-center py-2 sm:h-[68px] sm:flex-row sm:py-0`}>
          <div className="flex items-center sm:w-[350px] sm:shrink-0 justify-center gap-1">
            <span className="text-3xl font-bold text-[oklch(0.55_0.2_25)]">✝</span>
            <span className="font-serif text-4xl text-[oklch(0.35_0_0)]">CFA</span>
          </div>
          <Campo value={d.titulo} onChange={(v) => up({ ...d, titulo: v })} className="text-center font-bold sm:w-[400px]" />
        </div>
        <div className={`${B} border-t-0 ${H}`}>
          <Campo value={d.fecha} onChange={(v) => up({ ...d, fecha: v })} className="h-full text-center" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[347fr_765fr]">
          {/* Izquierda */}
          <div>
            <div className={`${B} border-t-0 ${TEAL} ${H} text-center font-bold`}>CONVOCADOS</div>
            {d.musicos.map((m, i) => (
              <div key={i} className={`relative grid grid-cols-[172fr_175fr] ${H}`}>
                <div className={`${B} border-t-0`}><Campo value={m.rol} onChange={(v) => setMus(i, "rol", v)} className="h-full font-bold" /></div>
                <div className={`${B} border-t-0 border-l-0`}><Campo value={m.nombre} onChange={(v) => setMus(i, "nombre", v)} className={`h-full ${m.nombre === "A confirmar" ? "italic" : ""}`} /></div>
                <button onClick={() => up({ ...d, musicos: d.musicos.filter((_, j) => j !== i) })} title="Quitar" className="no-print absolute -left-6 top-0 w-5 text-sm text-destructive opacity-40 hover:opacity-100">✕</button>
              </div>
            ))}
            <div className={`${B} border-t-0 ${TEAL} flex h-[46px] items-center justify-center font-bold`}>VOCES</div>
            {d.voces.map((v, i) => (
              <div key={i} className={`relative ${B} border-t-0 ${H}`}>
                <Campo value={v} onChange={(x) => setVoz(i, x)} className="h-full text-center" />
                <button onClick={() => up({ ...d, voces: d.voces.filter((_, j) => j !== i) })} title="Quitar" className="no-print absolute -left-6 top-0 w-5 text-sm text-destructive opacity-40 hover:opacity-100">✕</button>
              </div>
            ))}
            {Array.from({ length: rellenoIzq }).map((_, i) => <div key={i} className={`hidden md:block ${H}`} />)}
          </div>

          {/* Derecha */}
          <div className="mt-4 md:mt-0">
            <div className={`grid grid-cols-[2fr_1fr] md:grid-cols-[562fr_203fr] font-bold ${H}`}>
              <div className={`${B} md:border-t-0 md:border-l-0 ${TEAL} px-1`}>INICIO</div>
              <div className={`${B} border-l-0 md:border-t-0 ${TEAL} text-center`}>VOCES</div>
            </div>
            {d.filas.map((f, i) => (
              <div key={i} className={`relative grid grid-cols-[2fr_1fr] md:grid-cols-[562fr_203fr] ${H}`}>
                <div className={`${B} border-t-0 md:border-l-0 ${f.tipo === "seccion" ? TEAL : ""}`}>
                  <Campo value={f.texto} onChange={(v) => setFila(i, "texto", v)} className={`h-full ${f.tipo === "seccion" ? "font-bold" : ""}`} />
                </div>
                <div className={`${B} border-t-0 border-l-0`}>
                  <Campo value={f.voces} onChange={(v) => setFila(i, "voces", v)} className="h-full text-center" />
                </div>
                <BtnX onClick={() => up({ ...d, filas: d.filas.filter((_, j) => j !== i) })} />
              </div>
            ))}
            {relleno > 0 && <div className={`hidden md:block border-b border-r border-[oklch(0.2_0_0)]`} style={{ height: relleno * 23 }} />}
          </div>
        </div>

        <div className="no-print mt-6 flex flex-wrap gap-2 text-sm">
          {[
            ["+ Músico", () => up({ ...d, musicos: [...d.musicos, { rol: "Rol", nombre: "Nombre" }] })],
            ["+ Voz", () => up({ ...d, voces: [...d.voces, "Nombre"] })],
            ["+ Canción", () => up({ ...d, filas: [...d.filas, { tipo: "cancion", texto: "Nueva canción", voces: "" }] })],
            ["+ Sección", () => up({ ...d, filas: [...d.filas, { tipo: "seccion", texto: "NUEVA SECCIÓN", voces: "" }] })],
            ["Imprimir", () => window.print()],
            ["Restablecer", () => confirm("¿Volver a la lista original?") && up(INICIAL)],
          ].map(([t, fn]) => (
            <button key={t as string} onClick={fn as () => void} className={`rounded ${B} ${TEAL} px-3 py-1 font-bold hover:opacity-80`}>{t as string}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
