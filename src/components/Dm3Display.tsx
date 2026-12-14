import { useEffect, useState } from "react";
import {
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
import { MixerPoint, type Axis, type PointActions } from "./MixerPoint";
import { ChannelIcon } from "./ChannelIcon";
import { db, field, stripName, type Desk, type Strip } from "@/lib/mixer";
import {
  displayLevels,
  eqResponse,
  type Band,
  type BandControls,
  type PointControl,
  type displayParameters,
} from "@/lib/dm3-display";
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

function axis(control: PointControl | undefined, span: number, step: number): Axis | undefined {
  return control && { control, step, move: (start, distance) => start + span * distance };
}

function frequencyAxis(control: PointControl | undefined) {
  return (
    control && {
      control,
      move: (start: number, distance: number) =>
        Math.max(20, Math.min(20000, start * 10 ** ((distance * 490) / 150))),
      step: Math.max(1, Math.round(control.value * 0.01)),
    }
  );
}
function Equalizer({
  actions,
  controls,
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
  controls: BandControls[];
  actions: PointActions;
  open: (() => void) | undefined;
  cutoff: PointControl | undefined;
  hpf: (() => void) | undefined;
}) {
  const selected = bands[index] ?? bands[0];
  const fields = controls[index] ?? controls[0];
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
          className={bands.length ? "dm-enabled" : ""}
          aria-label="Editar ecualizador"
        >
          EQ
        </button>
        <MixerPoint
          {...actions}
          disabled={!hpf}
          vertical={axis(cutoff, 100, 1)}
          onClick={hpf}
          aria-label="Editar filtro paso alto"
          title="Arrastra arriba o abajo para ajustar el filtro"
        >
          HPF {cutoff ? freq(cutoff.value) : ""}
        </MixerPoint>
        <MixerPoint
          {...actions}
          className="dm-value"
          vertical={axis(fields?.q, 2, 0.1)}
          disabled={!fields}
          onClick={open}
          aria-label="Ajustar Q"
          title="Arrastra para ajustar el ancho de banda"
        >
          Q <b>{selected?.q.toFixed(1) ?? "—"}</b>
        </MixerPoint>
        <MixerPoint
          {...actions}
          className="dm-value"
          vertical={frequencyAxis(fields?.frequency)}
          disabled={!fields}
          onClick={open}
          aria-label="Ajustar frecuencia"
        >
          F <b>{selected ? freq(selected.hz) + " Hz" : "—"}</b>
        </MixerPoint>
        <MixerPoint
          {...actions}
          className="dm-value"
          vertical={axis(fields?.gain, 8, 0.5)}
          disabled={!fields}
          onClick={open}
          aria-label="Ajustar ganancia"
        >
          G <b>{selected ? db(selected.gain) + " dB" : "—"}</b>
        </MixerPoint>
      </div>
      <div className="dm-graph">
        {selected && !actions.locked && (
          <span className="dm-gesture" aria-hidden="true">
            ↔ Hz · ↕ dB
          </span>
        )}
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
                <path d={"M" + hzX(hz) + " 10V220"} stroke={major ? "#484848" : "#303030"} />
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
              <path d={"M20 " + dbY(n) + "H470"} stroke={n ? "#404040" : "#858585"} />
              <text x="17" y={dbY(n) + 4} textAnchor="end">
                {n}
              </text>
            </g>
          ))}
          {bands.length > 0 ? (
            <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.3" />
          ) : (
            <text x="245" y="98" textAnchor="middle">
              Sin datos de EQ
            </text>
          )}
        </svg>
        {bands.map((band, i) => (
          <MixerPoint
            {...actions}
            surface="parent"
            horizontal={frequencyAxis(controls[i]?.frequency)}
            vertical={axis(controls[i]?.gain, 240 / 7, 0.5)}
            onGrab={() => setIndex(i)}
            title={
              "Banda " +
              controls[i]!.number +
              " · Arrastra en horizontal para frecuencia y en vertical para ganancia"
            }
            key={controls[i]!.frequency.key}
            aria-label={"Seleccionar banda " + controls[i]!.number}
            aria-description={
              band.hz +
              " Hz, " +
              db(band.gain) +
              " dB. Flechas horizontales para frecuencia y verticales para ganancia."
            }
            aria-pressed={band === selected}
            style={{
              left: hzX(band.hz) / 4.9 + "%",
              top: dbY(eqResponse(band.hz, bands)) / 2.4 + "%",
            }}
            onClick={() => setIndex(i)}
          >
            <i />
          </MixerPoint>
        ))}
      </div>
    </div>
  );
}

function Dynamics({
  index,
  control,
  ratioControl,
  actions,
  open,
  select,
}: {
  index: number;
  control: PointControl | undefined;
  ratioControl?: PointControl | undefined;
  actions: PointActions;
  open: (() => void) | undefined;
  select: () => void;
}) {
  const threshold = control?.value,
    ratio = ratioControl?.value;
  const span = control ? control.max - control.min : 60;
  const x = control ? limit(((control.value - control.min) * 100) / span) : 0;
  const isGate = index === 1;
  const y = 100 - x;
  return (
    <div className="dm-dyn">
      <button
        className="dm-label"
        disabled={!open}
        onClick={open}
        aria-label={isGate ? "Editar puerta de ruido" : "Editar compresor"}
      >
        <b className={threshold !== undefined ? "dm-enabled" : ""}>DYN {index}</b>
        {isGate ? "GATE" : "COMP"}
      </button>
      <div className="dm-dyn-body">
        <div className="dm-dyn-chart">
          <svg viewBox="-5 -5 110 110" preserveAspectRatio="none" aria-hidden="true">
            {[0, 25, 50, 75, 100].map((n) => (
              <path key={n} d={"M" + n + " 0V100M0 " + n + "H100"} stroke="#464646" />
            ))}
            <path d="M0 100L100 0" stroke="#999" strokeDasharray="3 3" />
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
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                ) : null}
              </>
            )}
          </svg>
          {control && (
            <MixerPoint
              {...actions}
              surface="parent"
              aria-label={isGate ? "Umbral de puerta" : "Umbral de compresor"}
              title="Arrastra en diagonal para ajustar el umbral"
              className="dm-threshold"
              diagonal
              style={{ left: (x + 5) / 1.1 + "%", top: (y + 5) / 1.1 + "%" }}
              vertical={axis(control, 1.1 * span, 1)}
              aria-description={db(control.value) + " dB. Usa las flechas para ajustar el umbral."}
              onGrab={select}
              onClick={open}
            >
              <i />
            </MixerPoint>
          )}
        </div>
        <div className="dm-dyn-values">
          <MixerPoint
            {...actions}
            vertical={axis(control, 30, 1)}
            onGrab={select}
            onClick={open}
            disabled={!open}
            aria-label={"Ajustar umbral DYN " + index}
          >
            THRESH<b>{threshold !== undefined ? db(threshold) : "—"}</b>dB
          </MixerPoint>
          {!isGate && (
            <MixerPoint
              {...actions}
              vertical={axis(ratioControl, 5, 0.5)}
              onGrab={select}
              onClick={open}
              disabled={!open}
              aria-label="Ajustar relación de compresión"
            >
              RATIO<b>{ratio ? ratio + ":1" : "—"}</b>
            </MixerPoint>
          )}
        </div>
      </div>
    </div>
  );
}

export function Dm3Display({
  write,
  params,
  select,
  arm,
  showOverview,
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
  write: (key: string, value: number | boolean) => void;
  params: ReturnType<typeof displayParameters>;
  select: (group?: string) => void;
  arm: (value: boolean) => void;
  showOverview: () => void;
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
  const actions = { write, locked: !desk.armed };
  const levelAxis = (channel: Strip) => {
    const key = field(channel.id, mix, "lvl");
    const value = values[key];
    return typeof value === "number"
      ? axis({ key, value, min: -90, max: 10, delta: 0.1 }, 12, 1)
      : undefined;
  };
  const panAxis =
    typeof pan === "number"
      ? axis({ key: field(focus.id, mix, "pan"), min: 0, max: 1, delta: 0.01, value: pan }, 1, 0.01)
      : undefined;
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
  const tile = (c: Strip) => (
    <button
      key={c.id}
      aria-label={"Ver canal " + name(c)}
      aria-pressed={focus.id === c.id}
      onClick={() => choose(c)}
    >
      <span className="dm-caption">
        <ChannelIcon channel={c} name={name(c)} />
        {caption(c)}
      </span>
      <b>{level(c)}</b>
      <strong>{name(c)}</strong>
    </button>
  );
  return (
    <section className="dm-bezel" aria-label="Pantalla Yamaha DM3">
      <div className="dm-panel">
        <div className="dm-top">
          <button
            className="dm-scene"
            onClick={showOverview}
            aria-label={practice ? "Abrir escenas de ensayo" : "Abrir medición de canales"}
          >
            <small>{practice ? "SCENE" : "SESSION"}</small>
            <strong>{practice ? "A00" : "LIVE"}</strong>
            <span>{practice ? scene : "Mixing Station"}</span>
          </button>
          <div
            className="dm-mini"
            title={practice ? "Niveles simulados de ensayo" : "Medición de canales"}
          >
            {desk.channels.map((c) => (
              <button
                key={c.id}
                disabled={mix !== -1 && !c.input}
                aria-label={"Seleccionar medidor de " + name(c)}
                onClick={() => choose(c)}
              >
                <b style={{ height: percent(displayLevels(desk, c, practice)[0] ?? -90) }} />
              </button>
            ))}
          </div>
          <div className="dm-status">
            {practice ? <WifiOff /> : <Wifi />}
            <Headphones />
            <button
              aria-label={desk.armed ? "Bloquear panel" : "Habilitar cambios del panel"}
              title={desk.armed ? "Bloquear cambios" : "Habilitar cambios"}
              onClick={() => arm(!desk.armed)}
            >
              {desk.armed ? <LockKeyholeOpen /> : <LockKeyhole />}
            </button>
            <span>{practice ? "ENSAYO" : desk.armed ? "ACTIVO" : "LECTURA"}</span>
            <Clock />
            <button aria-label="Inicio de la pantalla DM3" onClick={() => choose(channels[0]!)}>
              <House />
            </button>
          </div>
        </div>
        <div className="dm-channel">
          <b>{caption(focus)}</b>
          <button
            className="dm-on"
            disabled={!desk.armed || typeof active !== "boolean"}
            aria-label={"Silenciar " + name(focus)}
            aria-pressed={active === false}
            onClick={() => write(field(focus.id, mix, "on"), !active)}
          >
            {active === true ? "ON" : active === false ? "MUTE" : "—"}
          </button>
          <Meters levels={displayLevels(desk, focus, practice)} />
          <MixerPoint
            {...actions}
            vertical={levelAxis(focus)}
            onClick={() => showFader(focus)}
            aria-label={"Ir al fader de " + name(focus)}
            title="Arrastra para ajustar el nivel"
          >
            <SlidersVertical />
            {level(focus)}
          </MixerPoint>
          <strong>{name(focus)}</strong>
        </div>
        <div className="dm-input">
          <MixerPoint
            {...actions}
            horizontal={panAxis}
            onClick={() => showFader(focus)}
            aria-label="Ver paneo"
            title="Arrastra a izquierda o derecha para ajustar el paneo"
          >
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
          </MixerPoint>
          <button onClick={() => edit()} aria-label="Procesamiento del canal">
            <ChannelIcon channel={focus} name={name(focus)} />
            {name(focus)}
          </button>
          <MixerPoint
            {...actions}
            vertical={axis(params.time, 50, 1)}
            onGrab={() => select(params.delay)}
            disabled={!params.delay}
            onClick={() => edit(params.delay)}
            aria-label="Editar retardo"
          >
            <span>DELAY</span>
            {params.time ? params.time.value + " ms" : "—"}
          </MixerPoint>
          <MixerPoint
            {...actions}
            vertical={levelAxis(focus)}
            onClick={() => showFader(focus)}
            aria-label="Ver nivel del canal"
            title="Arrastra arriba o abajo para ajustar el nivel"
          >
            <span>FADER</span>
            {level(focus)} dB
          </MixerPoint>
        </div>
        <Equalizer
          key={focus.id}
          index={band}
          setIndex={selectBand}
          bands={params.bands}
          controls={params.bandControls}
          actions={actions}
          open={params.eq ? () => edit(params.eq) : undefined}
          hpf={params.hpf ? () => edit(params.hpf) : undefined}
          cutoff={params.cutoff}
        />
        <div className="dm-dynamics">
          <Dynamics
            index={1}
            control={params.gateDb}
            actions={actions}
            select={() => select(params.gate)}
            open={params.gate ? () => edit(params.gate) : undefined}
          />
          <Dynamics
            index={2}
            control={params.compDb}
            actions={actions}
            select={() => select(params.comp)}
            ratioControl={params.ratio}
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
          {output && mix === -1 ? (
            <MixerPoint
              {...actions}
              vertical={levelAxis(output)}
              onClick={() => choose(output)}
              aria-label="Nivel de salida estéreo"
              title="Arrastra para ajustar la salida estéreo"
            >
              {level(output)}
            </MixerPoint>
          ) : (
            <b>{output ? level(output) : "—"}</b>
          )}
        </div>
        <div className="dm-strip">{bank.map(tile)}</div>
        <div className="dm-last">
          {master && mix === -1 ? tile(master) : null}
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
