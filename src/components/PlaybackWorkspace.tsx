import { useEffect, useRef, useState } from "react";
import { AudioLines, Headphones, Maximize2, Minimize2, SlidersHorizontal } from "lucide-react";
import { PlaybackControl } from "@/components/PlaybackControl";
import { MixConsole } from "@/components/MixConsole";
import "@/components/playback-control.css";
import "@/components/mix-console.css";
import "@/components/playback-theme.css";

export function PlaybackWorkspace({ musician = false }: { musician?: boolean }) {
  const [midi, setMidi] = useState(false);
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
        <button aria-pressed={!midi} onClick={() => setMidi(false)}>
          {musician ? <Headphones /> : <SlidersHorizontal />}
          {musician ? "Mi monitor" : "Consola DM3"}
        </button>
        {!musician && (
          <button aria-pressed={midi} onClick={() => setMidi(true)}>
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
      <div className="mx-console-slot" hidden={midi}>
        <MixConsole monitorOnly={musician} active={!midi} />
      </div>
      {!musician && (
        <div className="mx-midi-slot" hidden={!midi}>
          <PlaybackControl />
        </div>
      )}
    </div>
  );
}
