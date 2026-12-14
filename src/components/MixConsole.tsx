import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Cable,
  VolumeX,
  ChevronLeft,
  ChevronRight,
  Lock,
  LockOpen,
  SlidersVertical,
  Star,
  X,
  Minus,
  Plus,
  Headphones,
  RotateCcw,
} from "lucide-react";
import { displayParameters, type BandControls } from "@/lib/dm3-display";
import { Dm3Display } from "./Dm3Display";
import { ChannelIcon, ChannelIcons } from "./ChannelIcon";
import { MixerConnection } from "./MixerConnection";
import type { MixerProfile } from "@/lib/mixer-connection";
import { bridgeUrl } from "@/lib/playback-bridge";
import { usePlaybackDialog } from "@/hooks/use-playback-dialog";
import { useMixer } from "@/hooks/use-mixer";
import {
  db,
  dbPosition,
  positionDb,
  field,
  stripName,
  rehearsal,
  rehearsalParams,
  type Parameter,
  type Settings,
  type Value,
  type Strip,
  type Desk,
} from "@/lib/mixer";

function Meter({ levels }: { levels: number[] | undefined }) {
  return (
    <span
      className="mx-meter"
      aria-label={levels?.length ? "Pico " + db(Math.max(...levels)) + " dB" : "Sin medición"}
    >
      {(levels?.length ? levels : [-90]).map((level, i) => (
        <span key={i}>
          <i style={{ height: dbPosition(Math.min(level, 10)) + "%" }} />
        </span>
      ))}
    </span>
  );
}

// Follow the pointer immediately, but commit at most 16 changes per second.
// Always release the local preview so only confirmed data stays on screen.
function Slider({
  value,
  label,
  set,
  min,
  max,
  step,
  disabled,
  vertical = false,
}: {
  value: number;
  label: string;
  set: (v: number) => void;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  vertical?: boolean;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const last = useRef(-Infinity);
  const pending = useRef<number | null>(null);
  const origin = useRef<{
    id: number;
    x: number;
    y: number;
    value: number;
    axis?: "x" | "y";
  } | null>(null);
  useEffect(() => {
    if (disabled) {
      origin.current = null;
      pending.current = null;
      setDrag(null);
    }
  }, [disabled]);
  function finish() {
    origin.current = null;
    if (!disabled && pending.current !== null) set(pending.current);
    pending.current = null;
    setDrag(null);
  }
  function preview(n: number) {
    setDrag(n);
    if (performance.now() - last.current >= 65) {
      last.current = performance.now();
      pending.current = null;
      set(n);
    } else pending.current = n;
  }
  return (
    <input
      type="range"
      className={vertical ? "mx-fader" : "mx-slider"}
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      style={
        vertical
          ? {
              backgroundSize:
                "2px calc((100% - 28px) * " + ((drag ?? value) - min) / (max - min) + ")",
            }
          : undefined
      }
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      value={drag ?? value}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        if (vertical) {
          // Use relative travel so tapping the track cannot jump to full volume.
          e.preventDefault();
          if (e.pointerType !== "touch") e.currentTarget.focus({ preventScroll: true });
          origin.current = { id: e.pointerId, x: e.clientX, y: e.clientY, value };
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag(value);
      }}
      onPointerMove={(e) => {
        const start = origin.current;
        if (!start || start.id !== e.pointerId || disabled) return;
        // A horizontal swipe through the bank must never adjust a fader.
        if (e.pointerType === "touch") {
          const x = Math.abs(e.clientX - start.x),
            y = Math.abs(e.clientY - start.y);
          if (!start.axis) {
            if (Math.max(x, y) < 7) return;
            start.axis = y > 1.25 * x ? "y" : "x";
          }
          if (start.axis === "x") return;
        }
        const delta =
          ((start.y - e.clientY) * (max - min)) / Math.max(1, e.currentTarget.clientHeight - 28);
        preview(Math.min(max, Math.max(min, start.value + delta)));
      }}
      onPointerUp={finish}
      onBlur={finish}
      onPointerCancel={() => {
        origin.current = null;
        pending.current = null;
        setDrag(null);
      }}
      onChange={(e) => {
        const n = e.currentTarget.valueAsNumber;
        if (drag === null) {
          set(n);
          return;
        }
        if (!vertical) preview(n);
      }}
    />
  );
}

type Write = (key: string, value: Value) => void;
function Channel({
  c,
  desk,
  write,
  favorite,
  star,
  choose,
  selected,
  practice,
}: {
  c: Strip;
  desk: Desk;
  write: Write;
  favorite: boolean;
  star: () => void;
  choose: () => void;
  selected: boolean;
  practice: boolean;
}) {
  const title = stripName(c, desk.values);
  const key = (what: "lvl" | "pan" | "on") => field(c.id, desk.mix, what);
  const level = desk.values[key("lvl")],
    pan = desk.values[key("pan")],
    on = desk.values[key("on")];
  const levelReady = typeof level === "number",
    panReady = typeof pan === "number",
    onReady = typeof on === "boolean";
  const locked = !desk.armed;
  return (
    <article
      data-strip={c.id}
      className={"mx-strip" + (selected ? " selected" : "") + (on === false ? " muted" : "")}
    >
      <div className="mx-id">
        <span>
          {c.group} {c.number}
        </span>
        <button aria-pressed={favorite} aria-label={"Favorito " + title} onClick={star}>
          <Star fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
      <button
        className="mx-name"
        aria-haspopup="dialog"
        onClick={choose}
        title={title}
        aria-label={"Ajustes de " + title}
      >
        <ChannelIcon channel={c} name={title} />
        <span className="mx-name-text">{title}</span>
      </button>
      <div className="mx-pan">
        <span>
          {panReady
            ? Math.abs(pan - 0.5) < 0.01
              ? "C"
              : (pan < 0.5 ? "L " : "R ") + Math.round(Math.abs(pan - 0.5) * 200)
            : "—"}
        </span>
        <Slider
          label={"Paneo " + title}
          value={panReady ? pan : 0.5}
          min={0}
          max={1}
          step={0.01}
          set={(v) => write(key("pan"), v)}
          disabled={!panReady || locked}
        />
      </div>
      <div className="mx-track">
        {[-60, -40, -30, -20, -10, -5, 0, 5, 10].map((n) => (
          <span className="mx-graduation" key={n} style={{ bottom: dbPosition(n) + "%" }}>
            {n > 0 ? "+" : ""}
            {n}
          </span>
        ))}
        <Slider
          vertical
          label={"Volumen " + title}
          value={levelReady ? dbPosition(level) : 0}
          min={0}
          max={100}
          step={0.1}
          set={(v) => write(key("lvl"), positionDb(v))}
          disabled={!levelReady || locked}
        />
        {!practice && <Meter levels={desk.meters[c.id]} />}
      </div>
      <output>{levelReady ? db(level) + " dB" : "—"}</output>
      <div className="mx-trim">
        {[-1, 1].map((d) => (
          <button
            key={d}
            disabled={!levelReady || locked}
            aria-label={(d < 0 ? "Bajar " : "Subir ") + title + " 1 dB"}
            onClick={() => levelReady && write(key("lvl"), Math.max(-90, Math.min(10, level + d)))}
          >
            {d < 0 ? <Minus /> : <Plus />}
          </button>
        ))}
      </div>
      <button
        className="mx-mute"
        disabled={locked || !onReady}
        aria-pressed={on === false}
        aria-label={"Mute " + title}
        onClick={() => write(key("on"), !on)}
      >
        {on === false && <VolumeX aria-hidden="true" />}
        {onReady ? "MUTE" : "—"}
      </button>
    </article>
  );
}

function Processor({
  bands,
  eq,
  band,
  selectBand,
  choice,
  setChoice,
  params,
  values,
  write,
  locked,
}: {
  bands: BandControls[];
  eq: string | undefined;
  band: number;
  selectBand: (index: number) => void;
  choice: string;
  setChoice: (group: string) => void;
  params: Parameter[];
  values: Settings;
  write: Write;
  locked: boolean;
}) {
  const groups = [...new Set(params.map((p) => p.label.split(" / ")[0]!))];
  const group = groups.includes(choice) ? choice : groups[0];
  const showBands = group === eq && bands.length > 0;
  const visibleBand = bands[band] ?? bands[0];
  const inBand = (binding: BandControls, key: string) =>
    [binding.frequency, binding.gain, binding.q].some((p) => p.key === key);
  if (!params.length)
    return <p>Esta sesión aún no ha publicado parámetros de procesamiento para el canal.</p>;
  return (
    <>
      <div className="mx-row">
        {groups.map((g) => (
          <button key={g} aria-pressed={g === group} onClick={() => setChoice(g)}>
            {g}
          </button>
        ))}
        {showBands && (
          <div className="mx-bands" role="group" aria-label="Banda de ecualización">
            <span>Banda</span>
            {bands.map((binding, i) => (
              <button
                key={binding.frequency.key}
                aria-label={"Banda " + binding.number}
                aria-pressed={visibleBand === binding}
                onClick={() => selectBand(i)}
              >
                {binding.number}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="mx-params">
        {params
          .filter(
            (p) =>
              p.label.split(" / ")[0] === group &&
              (!showBands ||
                !bands.some((binding) => inBand(binding, p.key)) ||
                (visibleBand && inBand(visibleBand, p.key))),
          )
          .map((p) => {
            const v = values[p.key];
            const label = p.label.split(" / ").slice(1).join(" · ") || p.label;
            return (
              <div key={p.key}>
                <span>{showBands ? label.split(" · ").at(-1) : label}</span>
                {p.type === "boolean" ? (
                  <button
                    aria-pressed={v === true}
                    disabled={locked || typeof v !== "boolean"}
                    onClick={() => write(p.key, !v)}
                  >
                    {v === true ? "ON" : v === false ? "OFF" : "—"}
                  </button>
                ) : p.enums?.length ? (
                  <select
                    aria-label={label}
                    disabled={locked || v === undefined}
                    value={String(v)}
                    onChange={(e) => write(p.key, Number(e.target.value))}
                  >
                    {p.enums.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <>
                    <output>
                      {typeof v === "number" ? Number(v.toFixed(3)) + " " + (p.unit ?? "") : "—"}
                    </output>
                    <Slider
                      label={label}
                      disabled={locked || typeof v !== "number"}
                      value={typeof v === "number" ? v : p.min}
                      min={p.min}
                      max={p.max}
                      step={
                        p.delta && p.delta > 0 ? p.delta : Math.max((p.max - p.min) / 1000, 0.001)
                      }
                      set={(n) => write(p.key, n)}
                    />
                  </>
                )}
              </div>
            );
          })}
      </div>
    </>
  );
}

function ChannelDialog({
  desk,
  channel,
  practice,
  close,
  write,
  children,
  error,
}: {
  desk: Desk;
  channel: Strip;
  practice: boolean;
  close: () => void;
  write: Write;
  children: ReactNode;
  error: string;
}) {
  const { ref, dismiss, onCancel } = usePlaybackDialog(close);
  const name = stripName(channel, desk.values);
  const nameKey = "ch." + channel.id + ".cfg.name";
  const levelKey = field(channel.id, desk.mix, "lvl");
  const panKey = field(channel.id, desk.mix, "pan");
  const level = desk.values[levelKey],
    pan = desk.values[panKey];
  return (
    <dialog
      ref={ref}
      className="mx-channel-dialog"
      aria-label={"Ajustes de " + name}
      onCancel={onCancel}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        if (
          e.clientX < bounds.left ||
          e.clientX > bounds.right ||
          e.clientY < bounds.top ||
          e.clientY > bounds.bottom
        )
          dismiss();
      }}
    >
      <div className="mx-channel-head">
        <button onClick={dismiss} aria-label="Cerrar canal" title="Volver a los faders">
          <ChevronLeft />
          Faders
        </button>
        <span>
          {channel.group} {channel.number}
        </span>
        <ChannelIcon channel={channel} name={name} editable />
        {practice && desk.admin ? (
          <input
            disabled={!desk.armed}
            aria-label="Nombre del canal"
            maxLength={24}
            value={String(desk.values[nameKey] ?? "")}
            onChange={(e) => write(nameKey, e.target.value)}
          />
        ) : (
          <strong>{name}</strong>
        )}
        {!practice && !desk.armed && <Lock aria-label="Solo lectura" />}
        <button onClick={dismiss} aria-label="Cerrar ventana">
          <X />
        </button>
      </div>
      {error && (
        <div className="mx-alert" role="alert">
          {error}
        </div>
      )}
      <div className="mx-channel-content">
        {desk.admin ? (
          children
        ) : (
          <div className="mx-inspect">
            <label>
              Nivel · {typeof level === "number" ? db(level) + " dB" : "—"}
              <Slider
                label="Nivel del envío"
                min={0}
                max={100}
                step={0.1}
                value={typeof level === "number" ? dbPosition(level) : 0}
                disabled={!desk.armed || typeof level !== "number"}
                set={(v) => write(levelKey, positionDb(v))}
              />
            </label>
            <label>
              Paneo
              <Slider
                label="Paneo del envío"
                min={0}
                max={1}
                step={0.01}
                value={typeof pan === "number" ? pan : 0.5}
                disabled={!desk.armed || typeof pan !== "number"}
                set={(v) => write(panKey, v)}
              />
            </label>
            <p>El nivel y el paneo afectan únicamente a tu envío.</p>
          </div>
        )}
      </div>
    </dialog>
  );
}

function usePractice(admin: boolean) {
  const [training, setTraining] = useState(() => rehearsal(admin));
  const [snapshots, setSnapshots] = useState<{ name: string; values: Settings }[]>([]);
  const [preset, setPreset] = useState("");
  const [scene, setScene] = useState("Initial Data");
  return { training, setTraining, snapshots, setSnapshots, preset, setPreset, scene, setScene };
}

export function MixConsole({ monitorOnly, active }: { monitorOnly: boolean; active: boolean }) {
  const live = useMixer(monitorOnly);
  const [rehearsing, setRehearsing] = useState(true);
  const [setup, setSetup] = useState(false);
  const [profile, setProfile] = useState<MixerProfile>(() => ({
    name: "",
    address: bridgeUrl(),
    access: monitorOnly ? "monitor" : "full",
    inputs: [],
  }));
  const [layer, setLayer] = useState("Entradas");
  const [favorites, setFavorites] = useState<number[]>([]);
  const [bandKey, setBandKey] = useState<string>();
  const [processor, setProcessor] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const bank = useRef<HTMLDivElement>(null);
  const inspector = useRef<HTMLDivElement>(null);
  const overview = useRef<HTMLDetailsElement>(null);
  function scrollBank(direction: number) {
    const el = bank.current;
    const first = el?.querySelector<HTMLElement>(".mx-strip");
    if (!el || !first) return;
    const style = getComputedStyle(el);
    const stride = first.getBoundingClientRect().width + parseFloat(style.columnGap);
    const space = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const count = Math.max(1, Math.floor((space + parseFloat(style.columnGap) + 0.5) / stride));
    el.scrollBy({ left: direction * count * stride });
  }
  const [search, setSearch] = useState("");
  const consolePractice = usePractice(!monitorOnly);
  const monitorPractice = usePractice(false);
  const { training, setTraining, snapshots, setSnapshots, preset, setPreset, scene, setScene } =
    monitorOnly || profile.access === "monitor" ? monitorPractice : consolePractice;
  const desk = rehearsing ? training : live.desk;
  const iconScope = rehearsing ? "practice" : profile.address;
  const current = desk?.channels.find((c) => c.id === selected);
  const params = selected === null || !rehearsing ? [] : rehearsalParams(selected);
  const display =
    current && desk?.admin
      ? displayParameters(current.id, rehearsing, desk.params, desk.values)
      : undefined;
  // Definitions can arrive out of order. Keep the selection attached to the same control.
  const band = Math.max(
    0,
    display?.bandControls.findIndex((b) => b.frequency.key === bandKey) ?? 0,
  );
  function setBand(index: number) {
    setBandKey(display?.bandControls[index]?.frequency.key);
  }
  const defaults = Object.fromEntries(params.map((p) => [p.key, p.start]));
  const group = desk?.mixes.find((m) => m.id === desk.mix);
  const layers = [
    ...(profile.access === "custom" ? ["Personalizada"] : []),
    "Entradas",
    ...(desk?.admin && desk.mix === -1 ? ["Salidas"] : []),
    "Favoritos",
    "Todos",
  ];
  const inputs = desk?.channels.filter((c) => c.input) ?? [];
  const channels = desk?.channels.filter(
    (c) =>
      (desk.mix === -1 || c.input) &&
      (layer === "Personalizada"
        ? c.input && profile.inputs.includes(inputs.indexOf(c) + 1)
        : layer === "Entradas"
          ? c.input
          : layer === "Salidas"
            ? !c.input
            : layer === "Favoritos"
              ? favorites.includes(c.id)
              : true) &&
      (stripName(c, desk.values) + " " + c.group + " " + c.number)
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const liveChannel = active && desk?.admin && !rehearsing ? current?.id : undefined;
  const { inspect } = live;
  useEffect(() => {
    if (liveChannel !== undefined) inspect(liveChannel);
  }, [liveChannel, inspect, desk?.mix]);
  function editChannel(c: Strip) {
    setSelected(c.id);
    setBandKey(undefined);
    setProcessor("");
  }
  function showFader(c: Strip) {
    setSelected(null);
    if (!channels?.includes(c)) {
      setLayer("Todos");
      setSearch("");
    }
    requestAnimationFrame(() =>
      bank.current
        ?.querySelector<HTMLElement>('[data-strip="' + c.id + '"]')
        ?.scrollIntoView?.({ block: "nearest", inline: "center" }),
    );
  }
  const { arm } = live;
  useEffect(() => {
    if (!live.desk?.armed) return;
    const lock = () => {
      if (document.hidden || !active) arm(false);
    };
    lock();
    document.addEventListener("visibilitychange", lock);
    return () => document.removeEventListener("visibilitychange", lock);
  }, [active, live.desk?.armed, arm]);
  function setArmed(value: boolean) {
    if (rehearsing) setTraining((prev) => ({ ...prev, armed: value }));
    else arm(value);
  }
  function resetView(view = profile) {
    setSelected(null);
    setLayer(view.access === "custom" ? "Personalizada" : "Entradas");
    setSearch("");
  }
  function start(next: MixerProfile, token?: string) {
    const personal = monitorOnly || next.access === "monitor";
    resetView(next);
    setProfile(next);
    setRehearsing(!token);
    setSetup(false);
    setFavorites([]);
    if (token) live.connect(next.address, token, personal);
    else live.disconnect();
  }
  function switchMix(id: number) {
    resetView();
    if (rehearsing) setTraining((prev) => ({ ...prev, mix: id }));
    else live.selectMix(id);
  }
  function switchLayer(next: string) {
    setLayer(next);
    setSelected(null);
  }
  function write(key: string, value: Value) {
    if (!desk?.armed) return;
    if (rehearsing) setTraining((prev) => ({ ...prev, values: { ...prev.values, [key]: value } }));
    else live.write(key, value);
  }
  return (
    <section className="mx-console" aria-label="Mesa de mezcla" aria-busy={live.connecting}>
      <header className="mx-head">
        <div>
          <span className="mx-symbol">
            <SlidersVertical />
          </span>
          <div>
            <h2 title={profile.name}>{profile.name || "Yamaha DM3"}</h2>
            <small className="mx-long-status">
              {rehearsing
                ? "Ensayo local · sin conexión a la mesa"
                : live.connecting
                  ? "Sincronizando…"
                  : desk
                    ? "Sesión de Mixing Station · " +
                      (desk.admin ? "Administración" : "Monitor personal")
                    : "Consola desconectada"}
            </small>
            <small className="mx-short-status">
              {rehearsing
                ? "Ensayo local"
                : live.connecting
                  ? "Conectando…"
                  : !desk
                    ? "Sin conexión"
                    : desk.armed
                      ? "Cambios activos"
                      : "Solo lectura"}
            </small>
          </div>
        </div>
        <div>
          {desk && (!rehearsing || !desk.armed) && (
            <button
              aria-label={desk.armed ? "Bloquear" : "Habilitar cambios"}
              className={desk.armed ? "mx-danger" : ""}
              onClick={() => setArmed(!desk.armed)}
            >
              {desk.armed ? <LockOpen /> : <Lock />}
              <span>{desk.armed ? "Bloquear" : "Habilitar cambios"}</span>
            </button>
          )}
          {!rehearsing && (desk || live.connecting) ? (
            <button
              aria-label="Desconectar"
              onClick={() => {
                live.disconnect();
                resetView();
              }}
            >
              <X />
              <span>Desconectar</span>
            </button>
          ) : (
            <button aria-haspopup="dialog" onClick={() => setSetup(true)}>
              <Cable />
              Conectar
            </button>
          )}
        </div>
      </header>
      {live.error && !(current && active) && (
        <div className="mx-alert" role="alert">
          {live.error}
        </div>
      )}
      {setup && active && (
        <MixerConnection
          initial={profile}
          monitorOnly={monitorOnly}
          close={() => setSetup(false)}
          start={start}
        />
      )}
      {!desk && !live.connecting && (
        <div className="mx-row">
          <button onClick={() => start(profile)}>Volver al ensayo local</button>
        </div>
      )}
      {desk && (
        <ChannelIcons key={iconScope} scope={iconScope}>
          {active && current && channels && (
            <ChannelDialog
              desk={desk}
              channel={current}
              practice={rehearsing}
              close={() => setSelected(null)}
              write={write}
              error={live.error}
            >
              {display && (
                <Dm3Display
                  params={display}
                  write={write}
                  arm={setArmed}
                  select={(g) => setProcessor(g ?? "")}
                  showOverview={() => {
                    setSelected(null);
                    requestAnimationFrame(() => {
                      if (overview.current) {
                        overview.current.open = true;
                        overview.current.scrollIntoView?.({ block: "nearest" });
                      }
                    });
                  }}
                  desk={desk}
                  practice={rehearsing}
                  channels={channels.length ? channels : [current]}
                  focus={current}
                  scene={scene}
                  band={band}
                  selectBand={(i) => {
                    setBand(i);
                    setProcessor(display.eq ?? "");
                  }}
                  choose={editChannel}
                  showFader={showFader}
                  edit={(g) => {
                    setProcessor(g ?? "");
                    requestAnimationFrame(() =>
                      inspector.current?.scrollIntoView?.({ block: "start" }),
                    );
                  }}
                  switchMix={(id) => {
                    switchMix(id);
                    if (current.input) editChannel(current);
                  }}
                />
              )}
              <div className="mx-inspect" ref={inspector}>
                {desk.mix !== -1 && (
                  <p>El procesamiento del canal afecta también a la mezcla principal.</p>
                )}
                <Processor
                  key={current.id}
                  bands={display?.bandControls ?? []}
                  eq={display?.eq}
                  band={band}
                  selectBand={setBand}
                  choice={processor}
                  setChoice={setProcessor}
                  params={
                    rehearsing
                      ? params
                      : desk.params.filter((p) => p.key.startsWith("ch." + current.id + "."))
                  }
                  values={rehearsing ? { ...defaults, ...training.values } : desk.values}
                  locked={!desk.armed}
                  write={write}
                />
              </div>
            </ChannelDialog>
          )}
          <div className="mx-row mx-mixes">
            <span>
              <Headphones />
              {desk.admin ? "Mezcla" : "Monitor"}
            </span>
            {desk.mixes.map((m) => (
              <button
                key={m.id}
                title={rehearsing ? m.name : m.name + " · ID " + m.id}
                aria-pressed={desk.mix === m.id}
                onClick={() => switchMix(m.id)}
              >
                {m.name}
              </button>
            ))}
          </div>
          <div className="mx-row mx-tools">
            <select
              aria-label="Mezcla activa"
              value={desk.mix}
              onChange={(e) => switchMix(Number(e.target.value))}
            >
              {desk.mixes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Vista de canales"
              value={layer}
              onChange={(e) => switchLayer(e.target.value)}
            >
              {layers.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            {layers.map((l) => (
              <button
                key={l}
                className="mx-layer"
                aria-pressed={layer === l}
                onClick={() => switchLayer(l)}
              >
                {l}
              </button>
            ))}
            <input
              aria-label="Buscar canal"
              type="search"
              placeholder="Buscar canal"
              value={search}
              onChange={(e) => {
                setSelected(null);
                setSearch(e.target.value);
              }}
            />
            <button aria-label="Canales anteriores" onClick={() => scrollBank(-1)}>
              <ChevronLeft />
            </button>
            <button aria-label="Canales siguientes" onClick={() => scrollBank(1)}>
              <ChevronRight />
            </button>
          </div>
          <div className="mx-bank" ref={bank} key={String(rehearsing) + desk.mix + layer}>
            {channels?.map((c) => (
              <Channel
                key={c.id}
                c={c}
                desk={desk}
                write={write}
                practice={rehearsing}
                favorite={favorites.includes(c.id)}
                selected={selected === c.id}
                star={() =>
                  setFavorites((ids) =>
                    ids.includes(c.id) ? ids.filter((i) => i !== c.id) : [...ids, c.id],
                  )
                }
                choose={() => editChannel(c)}
              />
            ))}
            {!channels?.length && (
              <p>
                {layer === "Favoritos"
                  ? "Marca la estrella de un canal para tenerlo aquí."
                  : "Sin canales en esta vista."}
              </p>
            )}
          </div>
          <div className="mx-foot">
            <p className="mx-caption">
              {group?.name}
              {!rehearsing && desk.admin ? " · ID " + desk.mix : ""} ·{" "}
              {desk.mix === -1 ? "Nivel principal" : "Envíos a la mezcla seleccionada"} ·{" "}
              {rehearsing
                ? "Los cambios de ensayo no se envían a la mesa."
                : desk.armed
                  ? "Cambios habilitados. Solo se muestran los valores recibidos."
                  : "Solo lectura. Los controles sin datos permanecen deshabilitados."}
            </p>
            {!rehearsing && (
              <details ref={overview} className="mx-overview">
                <summary>Medición de canales · dBFS</summary>
                <div>
                  {desk.channels.map((c) => {
                    const levels = desk.meters[c.id];
                    const peak = levels?.length ? Math.max(...levels) : null;
                    return (
                      <div key={c.id}>
                        <span>{stripName(c, desk.values)}</span>
                        <span className="mx-bar">
                          <i
                            style={{
                              width:
                                peak === null
                                  ? "0%"
                                  : Math.max(0, Math.min(100, ((peak + 60) * 100) / 60)) + "%",
                            }}
                          />
                        </span>
                        <output>{peak === null ? "—" : db(peak)}</output>
                      </div>
                    );
                  })}
                </div>
              </details>
            )}
            {rehearsing && (
              <details ref={overview} className="mx-scenes">
                <summary>Escenas de ensayo · {snapshots.length}</summary>
                <div className="mx-row">
                  <input
                    aria-label="Nombre de escena"
                    maxLength={36}
                    placeholder="Nombre de escena"
                    value={preset}
                    onChange={(e) => setPreset(e.target.value)}
                  />
                  <button
                    disabled={!preset.trim() || snapshots.some((p) => p.name === preset.trim())}
                    onClick={() => {
                      setSnapshots([
                        ...snapshots,
                        { name: preset.trim(), values: training.values },
                      ]);
                      setPreset("");
                    }}
                  >
                    Guardar escena
                  </button>
                  <button
                    onClick={() => {
                      setScene("Initial Data");
                      setTraining(rehearsal(training.admin));
                      resetView();
                    }}
                  >
                    <RotateCcw />
                    Reiniciar mezcla
                  </button>
                </div>
                {snapshots.map((s) => (
                  <div className="mx-row" key={s.name}>
                    <strong>{s.name}</strong>
                    <button
                      onClick={() => {
                        setTraining({ ...training, values: s.values });
                        setScene(s.name);
                      }}
                    >
                      Recuperar
                    </button>
                    <button onClick={() => setSnapshots(snapshots.filter((p) => p !== s))}>
                      Eliminar
                    </button>
                  </div>
                ))}
                <p>Solo durante este ensayo, sin modificar escenas de la consola.</p>
              </details>
            )}
          </div>
        </ChannelIcons>
      )}
    </section>
  );
}
