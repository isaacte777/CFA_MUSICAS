import { setActivitySong } from '@/lib/musician-activity';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AudioLines,
  Download,
  FolderOpen,
  Flag,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Save,
  SkipBack,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { ChannelIcon } from "./ChannelIcon";
import { decode, peaks, RehearsalAudio, type Region } from "@/lib/rehearsal-audio";
import {
  demo,
  initialMix,
  library,
  pack,
  unpack,
  type SongSession,
  type Level,
} from "@/lib/rehearsal-library";
import "./rehearsal.css";

export type CalendarSong = { date: string; title: string };
const clock = (v: number) => Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0");
const dateText = (date: string) => date.split("-").reverse().join("/");
const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at;

export function Rehearsal({
  scope,
  active,
  calendar,
}: {
  scope: string;
  active: boolean;
  calendar: CalendarSong[];
}) {
  const [songs, setSongs] = useState<SongSession[]>([]);
  const [song, setSong] = useState(demo);
  const [buffers, setBuffers] = useState<AudioBuffer[]>([]);
  const [levels, setLevels] = useState(() => initialMix(demo));
  const [master, setMaster] = useState(80);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [edit, setEdit] = useState(false);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [region, setRegion] = useState<Region>({ a: 0, b: 32, loop: false });
  const [speed, setSpeed] = useState(1);
  const [shift, setShift] = useState(0);
  const [marker, setMarker] = useState("");
  const audio = useRef<RehearsalAudio | null>(null);
  const loading = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const live = useRef(false);
  const duration = buffers[0]?.duration ?? 0;
  const bars = useMemo(() => peaks(buffers), [buffers]);
  const demoMode = song.id === demo.id;
  // Only catalog/calendar songs, never the names of imported local files.
  const catalogTitle=calendar.find(entry=>entry.title===song.title)?.title;
  useEffect(()=>{if(!active||demoMode||!catalogTitle)return;setActivitySong(catalogTitle);return()=>setActivitySong('');},[active,demoMode,catalogTitle]);
  const dirty = !demoMode && !songs.includes(song);
  const invalid = !song.title.trim() || song.tracks.some((t) => !t.name.trim());
  const service = useMemo(
    () => calendar.filter((c) => c.date === song.date),
    [calendar, song.date],
  );
  const sorted = [...song.markers].sort(byTime);
  const current = sorted.filter((m) => m.at <= time).at(-1);
  const mix = useRef({ levels, master });

  const pause = useCallback(() => {
    live.current = false;
    audio.current?.stop();
    setPlaying(false);
  }, []);
  const open = useCallback(
    async (source: SongSession | File[]) => {
      pause();
      loading.current?.abort();
      const controller = new AbortController();
      loading.current = controller;
      setMessage("");
      setBusy("Preparando audio…");
      try {
        let next: SongSession;
        if (Array.isArray(source)) {
          const first = source[0]!;
          if (source.some((f) => /\.cfa$/i.test(f.name))) {
            if (source.length !== 1) throw Error("Abre un solo paquete .cfa por vez.");
            next = await unpack(first);
          } else {
            const tracks = source.map((f) => ({
              name:
                f.name
                  .replace(/\.[^.]+$/, "")
                  .trim()
                  .slice(0, 70) || "Audio",
              audio: f,
            }));
            next = {
              id: crypto.randomUUID(),
              title: tracks.length === 1 ? tracks[0]!.name : "Nuevo ensayo",
              tracks,
              date: "",
              bpm: 120,
              offset: 0,
              markers: [],
            };
          }
        } else next = source;
        const loaded = await decode(next, (n) => setBusy("Abriendo " + n + "…"), controller.signal);
        if (controller.signal.aborted) return;
        const end = loaded[0]!.duration;
        if (end < 0.25) throw Error("La grabación es demasiado corta.");
        if (next.markers.some((m) => m.at >= end))
          throw Error("Hay secciones fuera de la grabación.");
        setBuffers(loaded);
        setSong(next);
        setLevels(initialMix(next));
        setEdit(Array.isArray(source) && !/\.cfa$/i.test(source[0]!.name));
        setTime(0);
        setRegion({ a: 0, b: end, loop: false });
        setSpeed(1);
        setShift(0);
        setMarker("");
      } catch (error) {
        if (!controller.signal.aborted)
          setMessage(
            error instanceof Error && !(error instanceof SyntaxError)
              ? error.message
              : "No se pudo abrir el ensayo.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy("");
      }
    },
    [pause],
  );

  useEffect(() => {
    let mounted = true;
    void open(demo);
    library(scope)
      .then((items) => {
        if (mounted) setSongs(items);
      })
      .catch(() => {
        if (mounted)
          setMessage("No se pudo leer la biblioteca local. Puedes abrir y exportar archivos.");
      });
    return () => {
      mounted = false;
      loading.current?.abort();
      live.current = false;
      audio.current?.close();
      audio.current = null;
    };
  }, [scope, open]);
  useEffect(() => {
    if (!active) pause();
  }, [active, pause]);
  useEffect(() => {
    window.addEventListener("pagehide", pause);
    return () => window.removeEventListener("pagehide", pause);
  }, [pause]);
  useEffect(() => {
    mix.current = { levels, master };
    audio.current?.mix(levels, master);
    try {
      localStorage.setItem("cfa.mix." + song.id, JSON.stringify(levels));
    } catch {
      /* Session only. */
    }
  }, [levels, master, song.id]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const now = audio.current?.time() ?? 0;
      if (now >= duration) {
        pause();
        setTime(0);
      } else setTime(now);
    }, 50);
    return () => clearInterval(timer);
  }, [playing, duration, pause]);

  async function play(from = time, r = region, rate = speed, pitch = shift) {
    if (!duration || busy || !active) return;
    const at = r.loop && (from < r.a || from >= r.b) ? r.a : from >= duration ? 0 : from;
    setTime(at);
    setMessage("");
    live.current = true;
    setPlaying(true);
    try {
      const engine = (audio.current ??= new RehearsalAudio());
      if (await engine.start(buffers, song, at, r, rate, pitch))
        engine.mix(mix.current.levels, mix.current.master);
    } catch {
      pause();
      setMessage(
        "No se pudo iniciar el audio. Prueba con velocidad 100 %, tono original y un navegador actualizado.",
      );
    }
  }
  function move(at: number, r = region, rate = speed, pitch = shift) {
    setRegion(r);
    setTime(at);
    setSpeed(rate);
    setShift(pitch);
    if (live.current) void play(at, r, rate, pitch);
  }
  function seek(at: number) {
    move(
      at,
      region.loop && (at < region.a || at >= region.b) ? { ...region, loop: false } : region,
    );
  }
  function level(i: number, patch: Partial<Level>) {
    setLevels((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }
  function mayReplace() {
    return !dirty || window.confirm("Hay cambios sin guardar. ¿Abrir otro ensayo y descartarlos?");
  }
  async function save(remove = false) {
    if (remove && !window.confirm("¿Eliminar este ensayo de este navegador?")) return;
    pause();
    setBusy("Guardando…");
    try {
      const items = await library(scope, remove ? song.id : song);
      setSongs(items);
      if (remove) {
        await open(demo);
        return;
      }
      setSong(items.find((s) => s.id === song.id)!);
      setMessage("Guardado en la biblioteca de este navegador.");
    } catch {
      setMessage("No se pudo guardar. Revisa el espacio disponible o exporta el archivo .cfa.");
    } finally {
      setBusy("");
    }
  }
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(pack(song));
    a.download = song.title.replace(/[<>:"/\\|?*]/g, "-") + ".cfa";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const names = [...song.tracks.map((t) => t.name), "Metrónomo"];
  const ready = !!duration && !busy;
  function addMarker(event: FormEvent) {
    event.preventDefault();
    if (!marker.trim() || time >= duration || sorted.length >= 64) return;
    setSong({
      ...song,
      markers: [
        ...sorted.filter((m) => Math.abs(m.at - time) > 0.05),
        { name: marker.trim(), at: time },
      ].sort(byTime),
    });
    setMarker("");
  }
  return (
    <section className="rh" aria-label="Ensayo multipista">
      <header className="rh-top">
        <div className="rh-title">
          <AudioLines />
          <div>
            <small>
              {demoMode
                ? "DEMO · ENSAYO MULTIPISTA"
                : (song.date ? dateText(song.date) + " · " : "") +
                  (dirty ? "SIN GUARDAR" : "BIBLIOTECA LOCAL")}
            </small>
            <h2>{song.title}</h2>
          </div>
        </div>
        <div className="rh-row">
          <select
            aria-label="Biblioteca local"
            disabled={!!busy}
            value={song.id}
            onChange={(e) => {
              const next = [demo, ...songs].find((s) => s.id === e.target.value);
              if (next && mayReplace()) void open(next);
            }}
          >
            <option value="demo">Demo · {demo.title}</option>
            {songs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.date ? dateText(s.date) + " · " : ""}
                {s.title}
              </option>
            ))}
            {!demoMode && !songs.some((s) => s.id === song.id) && (
              <option value={song.id}>{song.title}</option>
            )}
          </select>
          <input
            type="file"
            hidden
            ref={input}
            aria-label="Archivos del ensayo"
            accept="audio/*,.wav,.mp3,.m4a,.flac,.cfa"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length && mayReplace()) void open(files);
            }}
          />
          <button className="rh-primary" disabled={!!busy} onClick={() => input.current?.click()}>
            <FolderOpen />
            Abrir pistas
          </button>
          {!demoMode && (
            <>
              <button
                disabled={!!busy}
                aria-pressed={edit}
                onClick={() => {
                  pause();
                  setEdit(!edit);
                }}
              >
                <SlidersHorizontal />
                Editar
              </button>
              <button disabled={!!busy || !dirty || invalid} onClick={() => void save()}>
                <Save />
                Guardar
              </button>
              <button disabled={!!busy || invalid} onClick={download}>
                <Download />
                Exportar .cfa
              </button>
            </>
          )}
        </div>
      </header>
      {(message || busy) && <p role="status">{busy || message}</p>}
      {invalid && <p role="alert">Completa el título y los nombres de las pistas en «Editar».</p>}
      {service.length > 0 && !edit && (
        <details className="rh-service">
          <summary>Repertorio del {dateText(song.date)}</summary>
          <div className="rh-row">
            {service.map((c, i) => {
              const selected = c.title === song.title;
              const match = songs.find((s) => s.title === c.title && s.date === c.date);
              return (
                <button
                  key={i}
                  disabled={!!busy || (!selected && !match)}
                  aria-pressed={selected}
                  onClick={() => {
                    if (!selected && match && mayReplace()) void open(match);
                  }}
                >
                  {c.title}
                  {!selected && !match ? " · Sin pistas" : ""}
                </button>
              );
            })}
          </div>
        </details>
      )}
      {edit && !demoMode && !busy && (
        <SessionEditor
          key={song.id}
          song={song}
          calendar={calendar}
          saved={songs.some((s) => s.id === song.id)}
          remove={() => void save(true)}
          change={(s) => {
            pause();
            setSong(s);
          }}
          done={() => setEdit(false)}
        />
      )}
      <fieldset disabled={!ready} className="rh-player">
        <div className="rh-row rh-transport">
          <button aria-label="Ir al inicio" onClick={() => seek(0)}>
            <SkipBack />
          </button>
          <button
            className="rh-play rh-primary"
            onClick={() => (playing ? pause() : void play())}
            aria-label={playing ? "Pausar ensayo" : "Reproducir ensayo"}
          >
            {playing ? <Pause /> : <Play />}
          </button>
          <output>
            {clock(time)} <span>/ {clock(duration)}</span>
          </output>
          <span className="rh-spacer" />
          <label>
            Velocidad
            <select
              aria-label="Velocidad"
              value={speed}
              onChange={(e) => move(time, region, Number(e.target.value))}
            >
              {[0.5, 0.65, 0.75, 0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.25, 1.5].map((r) => (
                <option key={r} value={r}>
                  {Math.round(r * 100)} %
                </option>
              ))}
            </select>
          </label>
          <label>
            Tono
            <select
              aria-label="Tono"
              value={shift}
              onChange={(e) => move(time, region, speed, Number(e.target.value))}
            >
              {Array.from({ length: 13 }, (_, i) => i - 6).map((n) => (
                <option key={n} value={n}>
                  {n === 0 ? "Original" : (n > 0 ? "+" : "") + n + " st"}
                </option>
              ))}
            </select>
          </label>
          <span className="rh-bpm">{Math.round(song.bpm * speed)} BPM</span>
        </div>
        <div className="rh-wave">
          <div
            className="rh-range"
            style={{
              left: (100 * region.a) / (duration || 1) + "%",
              width: (100 * (region.b - region.a)) / (duration || 1) + "%",
              opacity: region.loop ? 1 : 0.35,
            }}
          />
          {bars.map((y, i) => (
            <i
              key={i}
              style={{
                height: y + "%",
                background: i * duration < time * bars.length ? "#fff" : "#787878",
              }}
            />
          ))}
          {sorted.map((m, i) => (
            <b key={i} style={{ left: (100 * m.at) / (duration || 1) + "%" }} />
          ))}
          <strong style={{ left: (100 * time) / (duration || 1) + "%" }} />
          <input
            aria-label="Posición del ensayo"
            type="range"
            min={0}
            max={duration}
            step="0.01"
            value={time}
            aria-valuetext={clock(time)}
            onChange={(e) => seek(Number(e.target.value))}
          />
        </div>
        <div className="rh-row rh-loop">
          {sorted.map((m, i) => (
            <button
              key={i}
              aria-pressed={current === m}
              onClick={() =>
                move(m.at, { a: m.at, b: sorted[i + 1]?.at ?? duration, loop: region.loop })
              }
            >
              {m.name}
            </button>
          ))}
          <span className="rh-spacer" />
          <button
            title="Marcar inicio de la repetición"
            disabled={time >= region.b - 0.1}
            onClick={() => move(time, { ...region, a: time })}
          >
            A · {clock(region.a)}
          </button>
          <button
            title="Marcar final de la repetición"
            disabled={time <= region.a + 0.1}
            onClick={() => move(region.loop ? region.a : time, { ...region, b: time })}
          >
            B · {clock(region.b)}
          </button>
          <button
            aria-pressed={region.loop}
            onClick={() => move(!region.loop ? region.a : time, { ...region, loop: !region.loop })}
          >
            <Repeat />
            Bucle
          </button>
          <button
            title="Restablecer intervalo"
            aria-label="Restablecer intervalo"
            onClick={() => move(time, { a: 0, b: duration, loop: false })}
          >
            <RotateCcw />
          </button>
        </div>
        {!demoMode && (
          <form className="rh-row rh-mark" onSubmit={addMarker}>
            <input
              placeholder="Verso, coro, puente…"
              aria-label="Nombre de sección"
              value={marker}
              maxLength={32}
              onChange={(e) => setMarker(e.target.value)}
            />
            <button disabled={!marker.trim() || time >= duration || sorted.length >= 64}>
              <Flag />
              Marcar en {clock(time)}
            </button>
          </form>
        )}
      </fieldset>
      <div className="rh-row rh-mix-head">
        <h3>Mi mezcla</h3>
        <span className="rh-spacer" />
        <Volume2 />
        <input
          aria-label="Volumen general"
          type="range"
          min={0}
          max={100}
          value={master}
          onChange={(e) => setMaster(Number(e.target.value))}
        />
        <button
          onClick={() =>
            setLevels(
              levels.map((_, i) => ({
                mute: i === levels.length - 1,
                solo: false,
                volume: i === levels.length - 1 ? 45 : 75,
              })),
            )
          }
          title="Restablecer mezcla"
          aria-label="Restablecer mezcla"
        >
          <RotateCcw />
        </button>
      </div>
      <div className="rh-mixer">
        {names.map((name, i) => {
          const l = levels[i]!;
          return (
            <div key={i} className="rh-track">
              <div className="rh-row">
                <ChannelIcon
                  name={name}
                  channel={{ id: i, group: "CH", number: i + 1, input: true }}
                />
                <strong title={name}>{name}</strong>
                <output>{l.volume}%</output>
              </div>
              <div className="rh-row">
                <input
                  type="range"
                  aria-label={"Nivel de " + name}
                  min={0}
                  max={100}
                  value={l.volume}
                  onChange={(e) => level(i, { volume: Number(e.target.value) })}
                />
                <button
                  aria-label={"Silenciar " + name}
                  title="Silenciar"
                  aria-pressed={l.mute}
                  onClick={() => level(i, { mute: !l.mute, solo: false })}
                >
                  M
                </button>
                <button
                  aria-label={"Solo " + name}
                  title="Solo"
                  aria-pressed={l.solo}
                  onClick={() => level(i, { solo: !l.solo, mute: false })}
                >
                  S
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <p>
        M silencia la pista. S permite escuchar solo las pistas elegidas. Tu mezcla se recuerda en
        este navegador.
      </p>
      <details key={"help-"+song.id} open={demoMode || undefined}>
        <summary>Cómo ensayar y compartir</summary>
        <p>
          En «Abrir pistas» selecciona juntos los audios de una canción, alineados desde el mismo
          inicio. Incluye la guía o el click si los tienes. Para usar el metrónomo en 4/4, ajusta
          los BPM y el primer pulso en «Editar» y quita el silencio de la pista «Metrónomo».
        </p>
        <p>
          Para repetir un pasaje, marca el inicio con A y el final con B, o selecciona una sección.
          Activa «Bucle» para practicarla. El tono se ajusta en semitonos.
        </p>
        <p>
          Vincula la canción al calendario en «Editar». Guarda el ensayo en este navegador o exporta
          un archivo .cfa y compártelo en privado. Cada músico lo abre desde «Abrir pistas» y
          prepara su propia mezcla.
        </p>
        <p>
          Usa solo audio que puedas compartir. No se descarga música de Secuencias.com ni se suben
          archivos al servidor.
        </p>
      </details>
    </section>
  );
}

function SessionEditor({
  song,
  calendar,
  change,
  done,
  remove,
  saved,
}: {
  song: SongSession;
  calendar: CalendarSong[];
  change: (s: SongSession) => void;
  done: () => void;
  remove: () => void;
  saved: boolean;
}) {
  return (
    <div className="rh-editor">
      <div className="rh-row">
        <label>
          Calendario
          <select
            value={calendar.findIndex((c) => c.date === song.date && c.title === song.title)}
            onChange={(e) => {
              const c = calendar[Number(e.target.value)];
              change({ ...song, title: c?.title.slice(0, 100) ?? song.title, date: c?.date ?? "" });
            }}
          >
            <option value="-1">Sin vincular</option>
            {calendar.map((c, i) => (
              <option key={i} value={i}>
                {dateText(c.date)} · {c.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Título
          <input
            maxLength={100}
            value={song.title}
            onChange={(e) => change({ ...song, title: e.target.value, date: "" })}
          />
        </label>
        <label>
          BPM
          <input
            type="number"
            min="30"
            max="300"
            defaultValue={song.bpm}
            onBlur={(e) => {
              const bpm = Math.max(30, Math.min(300, Math.round(Number(e.target.value))));
              e.target.value = String(bpm);
              change({ ...song, bpm });
            }}
          />
        </label>
        <label>
          Primer pulso (s)
          <input
            type="number"
            min="0"
            max="60"
            step="0.01"
            defaultValue={song.offset}
            onBlur={(e) => {
              const offset = Math.max(0, Math.min(60, Number(e.target.value)));
              e.target.value = String(offset);
              change({ ...song, offset });
            }}
          />
        </label>
        <button onClick={done}>Listo</button>
        {saved && (
          <button onClick={remove}>
            <Trash2 />
            Eliminar
          </button>
        )}
      </div>
      <div className="rh-row">
        {song.tracks.map((track, i) => (
          <label key={i}>
            Pista {i + 1}
            <input
              maxLength={70}
              value={track.name}
              onChange={(e) =>
                change({
                  ...song,
                  tracks: song.tracks.map((t, j) => (i === j ? { ...t, name: e.target.value } : t)),
                })
              }
            />
          </label>
        ))}
      </div>
      <div className="rh-row">
        {song.markers.map((m, i) => (
          <button
            key={i}
            aria-label={"Eliminar sección " + m.name}
            onClick={() => change({ ...song, markers: song.markers.filter((t) => t !== m) })}
          >
            {m.name} · {clock(m.at)}
            <X />
          </button>
        ))}
      </div>
    </div>
  );
}
