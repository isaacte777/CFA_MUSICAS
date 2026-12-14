import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Headphones,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  ListMusic,
} from "lucide-react";
import { Rehearsal, type CalendarSong } from "./Rehearsal";
import { PlaybackControl } from "@/components/PlaybackControl";
import { MixConsole } from "@/components/MixConsole";
import "@/components/playback-control.css";
import "@/components/mix-console.css";
import "@/components/playback-theme.css";

export function PlaybackWorkspace({
  musician = false,
  calendar = [],
  scope = "local",
}: {
  musician?: boolean;
  calendar?: CalendarSong[];
  scope?: string;
}) {
  const [tab, setTab] = useState<"console" | "songs" | "midi">("console");
  const [loaded, setLoaded] = useState(false);
  const [solo, setSolo] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!solo) return;
    const exit = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      setSolo(false);
      toggle.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", exit);
    return () => document.removeEventListener("keydown", exit);
  }, [solo]);

  return (
    <div className={solo ? "mix-workspace mx-solo" : "mix-workspace"}>
      <nav aria-label="Herramientas de Playback">
        <button aria-pressed={tab === "console"} onClick={() => setTab("console")}>
          {musician ? <Headphones /> : <SlidersHorizontal />}
          {musician ? "Mi monitor" : "Consola DM3"}
        </button>
        <button
          aria-pressed={tab === "songs"}
          onClick={() => {
            setLoaded(true);
            setTab("songs");
          }}
        >
          <ListMusic />
          Secuencias
        </button>
        {!musician && (
          <button aria-pressed={tab === "midi"} onClick={() => setTab("midi")}>
            <AudioLines />
            Playback MIDI
          </button>
        )}
        <button
          ref={toggle}
          className="mx-solo-toggle"
          aria-pressed={solo}
          onClick={() => setSolo(!solo)}
        >
          {solo ? (
            <>
              <Minimize2 />
              Salir<kbd aria-hidden="true">Esc</kbd>
            </>
          ) : (
            <>
              <Maximize2 />
              Solo Playback
            </>
          )}
        </button>
      </nav>
      <div className="mx-console-slot" hidden={tab !== "console"}>
        <MixConsole monitorOnly={musician} active={tab === "console"} />
      </div>
      {loaded && (
        <div className="rh-slot" hidden={tab !== "songs"}>
          <Rehearsal key={scope} scope={scope} active={tab === "songs"} calendar={calendar} />
        </div>
      )}
      {!musician && (
        <div className="mx-midi-slot" hidden={tab !== "midi"}>
          <PlaybackControl />
        </div>
      )}
    </div>
  );
}
