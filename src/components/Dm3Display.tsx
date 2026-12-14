import { useEffect, useState } from "react";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Headphones,
  House,
  LockKeyhole,
  LockKeyholeOpen,
  SlidersVertical,
  Wifi,
  WifiOff,
} from "lucide-react";
import { db, field, stripName, type Desk, type Strip } from "@/lib/mixer";
import { displayLevels, displayParameters, eqResponse, type Band } from "@/lib/dm3-display";
import "./dm3-display.css";

const limit = (value: number, max = 100) => Math.max(0, Math.min(max, value));
const percent = (level: number) => limit(((level + 60) * 100) / 60) + "%";
const hzX = (hz: number) => Math.log10(hz / 20) * 150 + 20;
const dbY = (value: number) => limit(110 - value * 7, 210) + 5;
const freq = (hz: number) => (hz >= 1000 ? Number((hz / 1000).toFixed(2)) + "k" : Math.round(hz));
const pad = (n: number) => String(n).padStart(2, "0");

function Clock() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time>
      {pad(time.getHours())}:{pad(time.getMinutes())}:{pad(time.getSeconds())}
    </time>
  );
}

function Meters({ levels, stereo = false }: { levels: number[]; stereo?: boolean }) {
  return (
    <div
      className="dm-level"
      aria-label={levels.length ? "Nivel " + db(Math.max(...levels)) + " dB" : "Sin lectura"}
    >
      {[0, -6, -12, -18, -24, -36, -48, -60].map((n) => (
        <span key={n} style={{ bottom: percent(n) }}>
          {n}
        </span>
      ))}
      {Array.from({ length: stereo ? 2 : 1 }, (_, i) => (
        <i key={i}>
          <b style={{ height: percent(levels[i] ?? -90) }} />
        </i>
      ))}
    </div>
  );
}

function Equalizer({
  index,
  setIndex,
  bands,
  open,
  cutoff,
  hpf,
}: {
  index: number;
  setIndex: (index: number) => void;
  bands: Band[];
  open: (() => void) | undefined;
  cutoff: number | undefined;
  hpf: (() => void) | undefined;
}) {
  const selected = bands[index] ?? bands[0];
  const line = Array.from({ length: 181 }, (_, i) => {
    const hz = 20 * Math.pow(1000, i / 180);
    return hzX(hz).toFixed(1) + "," + dbY(eqResponse(hz, bands)).toFixed(1);
  }).join(" ");
  return (
    <div className="dm-eq">
      <div className="dm-label">
        <button
          disabled={!open}
          onClick={open}
          className={bands.length ? "dm-green" : ""}
          aria-label="Editar ecualizador"
        >
          EQ
        </button>
        <button disabled={!hpf} onClick={hpf} aria-label="Editar filtro paso alto">
          HPF {cutoff !== undefined ? freq(cutoff) : ""}
        </button>
        <span>
          Q <b>{selected?.q.toFixed(1) ?? "—"}</b>
        </span>
        <span>
          F <b>{selected ? freq(selected.hz) + " Hz" : "—"}</b>
        </span>
        <span>
          G <b>{selected ? db(selected.gain) + " dB" : "—"}</b>
        </span>
      </div>
      <div className="dm-graph">
        <svg
          viewBox="0 0 490 240"
          preserveAspectRatio="none"
          aria-label="Respuesta estimada del ecualizador"
          role="img"
        >
          {[
            20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000,
            4000, 5000, 6000, 8000, 10000, 15000, 20000,
          ].map((hz) => {
            const major = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000].includes(hz);
            return (
              <g key={hz}>
                <path d={"M" + hzX(hz) + " 10V220"} stroke={major ? "#44515e" : "#242e39"} />
                {major && (
                  <text x={hzX(hz)} y={237} textAnchor="middle">
                    {freq(hz)}
                  </text>
                )}
              </g>
            );
          })}
          {[-15, -10, -5, 0, 5, 10, 15].map((n) => (
            <g key={n}>
              <path d={"M20 " + dbY(n) + "H470"} stroke={n ? "#364452" : "#8899aa"} />
              <text x="17" y={dbY(n) + 4} textAnchor="end">
                {n}
              </text>
            </g>
          ))}
          {bands.length > 0 ? (
            <polyline points={line} fill="none" stroke="#75eb8c" strokeWidth="2.3" />
          ) : (
            <text x="245" y="98" textAnchor="middle">
              Sin datos de EQ
            </text>
          )}
        </svg>
        {bands.map((band, i) => (
          <button
            key={i}
            aria-label={"Seleccionar banda " + (i + 1)}
            aria-pressed={band === selected}
            style={{
              left: hzX(band.hz) / 4.9 + "%",
              top: dbY(eqResponse(band.hz, bands)) / 2.4 + "%",
            }}
            onClick={() => setIndex(i)}
          >
            <i />
          </button>
        ))}
      </div>
    </div>
  );
}

function Dynamics({
  index,
  threshold,
  ratio,
  open,
}: {
  index: number;
  threshold: number | undefined;
  ratio?: number | undefined;
  open: (() => void) | undefined;
}) {
  const x = limit(((60 + (threshold ?? 0)) * 100) / 60);
  const isGate = index === 1;
  const y = 100 - x;
  return (
    <button
      className="dm-dyn"
      disabled={!open}
      onClick={open}
      aria-label={isGate ? "Editar puerta de ruido" : "Editar compresor"}
    >
      <span className="dm-label">
        <b className={threshold !== undefined ? "dm-green" : ""}>DYN {index}</b>
        {isGate ? "GATE" : "COMP"}
      </span>
      <span className="dm-dyn-body">
        <svg viewBox="-5 -5 110 110" preserveAspectRatio="none" aria-hidden="true">
          {[0, 25, 50, 75, 100].map((n) => (
            <path key={n} d={"M" + n + " 0V100M0 " + n + "H100"} stroke="#3c4a56" />
          ))}
          <path d="M0 100L100 0" stroke="#768698" strokeDasharray="3 3" />
          {threshold !== undefined && (
            <>
              {isGate || (ratio && ratio >= 1) ? (
                <polyline
                  points={
                    isGate
                      ? "0,100 " + x + ",100 " + x + "," + y + " 100,0"
                      : "0,100 " + x + "," + y + " 100," + (y - y / ratio!)
                  }
                  fill="none"
                  stroke="#7ce480"
                  strokeWidth="2"
                />
              ) : null}
              <circle cx={x} cy={y} r="5.5" fill="#7cdd8a" stroke="#dcffd6" />
            </>
          )}
        </svg>
        <span>
          THRESH<b>{threshold !== undefined ? db(threshold) : "—"}</b>dB
          {!isGate && (
            <>
              {" "}
              <br />
              RATIO<b>{ratio ? ratio + ":1" : "—"}</b>
            </>
          )}
        </span>
      </span>
    </button>
  );
}

const colors = [
  "#19cdbb",
  "#03a4da",
  "#91bf32",
  "#e5a326",
  "#ea7341",
  "#b880eb",
  "#e65899",
  "#1598dc",
];

export function Dm3Display({
  desk,
  practice,
  channels,
  focus,
  choose,
  edit,
  switchMix,
  showFader,
  scene,
  band,
  selectBand,
}: {
  desk: Desk;
  practice: boolean;
  channels: Strip[];
  focus: Strip;
  choose: (c: Strip) => void;
  edit: (group?: string) => void;
  switchMix: (id: number) => void;
  showFader: (c: Strip) => void;
  scene: string;
  band: number;
  selectBand: (index: number) => void;
}) {
  const { values, mix } = desk;
  const name = (c: Strip) => stripName(c, values);
  const level = (c: Strip) => {
    const v = values[field(c.id, mix, "lvl")];
    return typeof v === "number" ? db(v) : "—";
  };
  const pan = values[field(focus.id, mix, "pan")];
  const active = values[field(focus.id, mix, "on")];
  const params = displayParameters(focus.id, practice, desk.params, values);
  const master = desk.channels.find(
    (c) => !c.input && /^(st|stereo|st l\/r|main lr|lr)$/i.test(c.group),
  );
  const output =
    mix === -1
      ? master
      : desk.channels.find((c) => c.id === desk.mixes.find((m) => m.id === mix)?.channel);
  const list = channels.filter((c) => c !== master);
  const page = Math.max(0, Math.floor(list.indexOf(focus) / 8));
  const bank = list.slice(page * 8, page * 8 + 8);
  const caption = (c: Strip) => (c === master ? "ST" : c.group + " " + pad(c.number));
  const tile = (c: Strip, color: string) => (
    <button
      key={c.id}
      aria-label={"Ver canal " + name(c)}
      aria-pressed={focus.id === c.id}
      onClick={() => choose(c)}
    >
      <span>{caption(c)}</span>
      <b>{level(c)}</b>
      <strong style={{ backgroundColor: color }}>{name(c)}</strong>
    </button>
  );
  return (
    <section className="dm-bezel" aria-label="Pantalla Yamaha DM3">
      <div className="dm-panel">
        <div className="dm-top">
          <div className="dm-scene">
            <small>{practice ? "SCENE" : "SESSION"}</small>
            <strong>{practice ? "A00" : "LIVE"}</strong>
            <span>{practice ? scene : "Mixing Station"}</span>
          </div>
          <div
            className="dm-mini"
            title={practice ? "Niveles simulados de ensayo" : "Medición de canales"}
          >
            {desk.channels.map((c) => (
              <i key={c.id}>
                <b style={{ height: percent(displayLevels(desk, c, practice)[0] ?? -90) }} />
              </i>
            ))}
          </div>
          <div className="dm-status">
            {practice ? <WifiOff /> : <Wifi />}
            <Headphones />
            {desk.armed ? <LockKeyholeOpen /> : <LockKeyhole />}
            <span>{practice ? "ENSAYO" : desk.armed ? "ACTIVO" : "LECTURA"}</span>
            <Clock />
            <button aria-label="Inicio de la pantalla DM3" onClick={() => choose(channels[0]!)}>
              <House />
            </button>
          </div>
        </div>
        <div className="dm-channel">
          <b>{caption(focus)}</b>
          <span>{active === true ? "ON" : active === false ? "MUTE" : "—"}</span>
          <Meters levels={displayLevels(desk, focus, practice)} />
          <button onClick={() => showFader(focus)} aria-label={"Ir al fader de " + name(focus)}>
            <SlidersVertical />
            {level(focus)}
          </button>
          <strong>{name(focus)}</strong>
        </div>
        <div className="dm-input">
          <button onClick={() => showFader(focus)} aria-label="Ver paneo">
            <span>PAN</span>
            <i>
              <b
                style={{
                  left: typeof pan === "number" ? limit(pan * 100) + "%" : "50%",
                  visibility: typeof pan === "number" ? "visible" : "hidden",
                }}
              />
            </i>
            {typeof pan === "number"
              ? Math.abs(pan - 0.5) < 0.01
                ? "C"
                : (pan < 0.5 ? "L" : "R") + Math.round(Math.abs(pan - 0.5) * 200)
              : "—"}
          </button>
          <button onClick={() => edit()} aria-label="Procesamiento del canal">
            <AudioLines />
            {name(focus)}
          </button>
          <button
            disabled={!params.delay}
            onClick={() => edit(params.delay)}
            aria-label="Editar retardo"
          >
            <span>DELAY</span>
            {params.time !== undefined ? params.time + " ms" : "—"}
          </button>
          <button onClick={() => showFader(focus)} aria-label="Ver nivel del canal">
            <span>FADER</span>
            {level(focus)} dB
          </button>
        </div>
        <Equalizer
          key={focus.id}
          index={band}
          setIndex={selectBand}
          bands={params.bands}
          open={params.eq ? () => edit(params.eq) : undefined}
          hpf={params.hpf ? () => edit(params.hpf) : undefined}
          cutoff={params.cutoff}
        />
        <div className="dm-dynamics">
          <Dynamics
            index={1}
            threshold={params.gateDb}
            open={params.gate ? () => edit(params.gate) : undefined}
          />
          <Dynamics
            index={2}
            threshold={params.compDb}
            ratio={params.ratio}
            open={params.comp ? () => edit(params.comp) : undefined}
          />
        </div>
        <div className="dm-sends" aria-label="Envíos de mezcla">
          {desk.mixes.map((m) => (
            <button
              key={m.id}
              aria-label={"Ver mezcla " + m.name}
              aria-pressed={mix === m.id}
              onClick={() => {
                if (mix !== m.id) switchMix(m.id);
              }}
            >
              {m.id === -1 ? "ST" : m.name}
            </button>
          ))}
        </div>
        <div className="dm-out">
          <strong>{mix === -1 ? "STEREO" : desk.mixes.find((m) => m.id === mix)?.name}</strong>
          <Meters stereo levels={output ? displayLevels(desk, output, practice) : []} />
          <span>L · R</span>
          <b>{output ? level(output) : "—"}</b>
        </div>
        <div className="dm-strip">{bank.map((c, i) => tile(c, colors[i]!))}</div>
        <div className="dm-last">
          {master && mix === -1 ? tile(master, "#eb3f4d") : null}
          <div>
            <button
              aria-label="Banco DM3 anterior"
              disabled={!page}
              onClick={() => choose(list[(page - 1) * 8]!)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Banco DM3 siguiente"
              disabled={list.length <= (page + 1) * 8}
              onClick={() => choose(list[(page + 1) * 8]!)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
