import { useState } from "react";
import { AudioLines, Headphones, SlidersHorizontal } from "lucide-react";
import { PlaybackAccess } from "@/components/PlaybackAccess";
import { PlaybackControl } from "@/components/PlaybackControl";
import { MixConsole } from "@/components/MixConsole";
import "@/components/playback-control.css";
import "@/components/mix-console.css";

function Workspace({ musician = false }: { musician?: boolean }) {
  const [midi, setMidi] = useState(false);
  return (
    <div className="mix-workspace">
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
      </nav>
      <div hidden={midi}>
        <MixConsole monitorOnly={musician} active={!midi} />
      </div>
      {!musician && (
        <div hidden={!midi}>
          <PlaybackControl />
        </div>
      )}
    </div>
  );
}

export function PlaybackPanel(_props: { inline?: boolean }) {
  return (
    <PlaybackAccess musicianChildren={<Workspace key="monitor" musician />}>
      <Workspace key="admin" />
    </PlaybackAccess>
  );
}
