import { createContext, useContext, useState, type ReactNode } from "react";
import {
  AudioLines,
  AudioWaveform,
  ChevronDown,
  Drum,
  Headphones,
  Metronome,
  Mic,
  MicVocal,
  SlidersVertical,
  Speaker,
  Speech,
  Waypoints,
  Waves,
} from "lucide-react";
import type { Strip } from "@/lib/mixer";

function instrument(path: string) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

// First match wins, so specific instruments precede generic names such as "Drums".
const sources: [string, RegExp, ReactNode][] = [
  [
    "Bombo",
    /\b(bombo|kick|bd|bass drum)\b/,
    instrument(
      "M21 11a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M6 11a6 6 0 0 1 6-6 M14 14a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0 M5 17l-3 5m17-5 3 5",
    ),
  ],
  [
    "Caja",
    /\b(caja|redoblante|snare|snr|sd)\b/,
    instrument(
      "M2 8a10 3 0 1 0 20 0 10 3 0 1 0-20 0v8a10 3 0 0 0 20 0V8M6 10.5v7.8M12 11v8m6-8.5v7.8",
    ),
  ],
  [
    "Hi-hat",
    /\b(hi ?hats?|hih|hh|charles|contratiempo)\b/,
    instrument("M12 2v3M2 9q10-8 20 0H2Zm0 3h20q-10 5-20 0Zm10 3v7m-6 0 6-4 6 4"),
  ],
  [
    "Platillos",
    /\b(platillos?|platos?|cymbals?|crash|ride|splash|oh|overheads?)\b/,
    instrument("M12 2v3M2 11l7-4q2-5 6-1l7 1L2 11Zm10-2v13m-7 0 7-6 7 6"),
  ],
  [
    "Toms",
    /\b(toms?|tomtom|floor tom)\b/,
    instrument("M2 5q4.5-3 9 0v10q-4.5 3-9 0Zm0 1q4.5 3 9 0m3 3q4-3 8 0v10q-4 3-8 0Zm0 1q4 3 8 0"),
  ],
  ["Batería", /\b(bateria|drums?|bata|percusion|perc)\b/, <Drum />],
  [
    "Bajo",
    /\b(bajo|bass|bs|bss)\b/,
    instrument(
      "M19 2h3l-1 4-3 1-8 9-2-2 9-8 2-4ZM12 8c-5-2-4 4-7 4-6 1-3 10 3 10 4 0 3-4 5-5 2-1 4-2 3-5M6 16l2 2",
    ),
  ],
  [
    "Guitarra",
    /\b(guitarras?|guitars?|guit|gtrs?|gtrac|acustica|electrica|ag|eg|elec)\b/,
    instrument(
      "M13 10l6-6m-1-1 2-1 2 2-1 2-3-3ZM7 11c0-5 5-5 8-1 3 4 1 7-2 7-2 0-1 5-5 5-6 0-9-9-3-10l2-1Zm1 3a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
    ),
  ],
  [
    "Teclado",
    /\b(teclados?|tecl?|piano|keys?|keyboards?|kbd|kb|synth|pads?|organos?)\b/,
    instrument("M2 5h20v14H2zM7 5v14m5-14v14m5-14v14M6 5h2v7H6zm10 0h2v7h-2z"),
  ],
  ["Guía", /\b(guia|guide|cues?|talk ?back|tb)\b/, <Speech />],
  [
    "Voces",
    /\b(voces|voz|vocals?|voc|vox|coros?|choir|cantante|lead vocal|bgv|vocalista)\b/,
    <MicVocal />,
  ],
  ["Micrófono", /\b(microfonos?|mics?|micro|pastor|predica|locucion)\b/, <Mic />],
  ["Click", /\b(click|clic|metronomo|metronome)\b/, <Metronome />],
  [
    "Pistas",
    /\b(pistas?|tracks?|multitracks?|playback|secuencias?|loops?|stems?|musica|pc)\b/,
    <AudioWaveform />,
  ],
  ["Retorno", /\b(retornos?|monitores|monitors?|mon|iem|rtn|in ears?)\b/, <Headphones />],
  ["Efectos", /\b(fx|efectos?|reverb|delay)\b/, <Waves />],
  ["Matriz", /\b(mtx|matriz|matrix)\b/, <Waypoints />],
  ["Mezcla", /\b(mix|mezcla|aux|bus|dca)\b/, <SlidersVertical />],
  ["Estéreo", /\b(master|principal|stereo|estereo|main|lr|st)\b/, <Speaker />],
  ["Audio", /.*/, <AudioLines />],
];

type Choices = Record<number, string>;
const Icons = createContext<{
  choices: Choices;
  change: (id: number, value: string) => void;
} | null>(null);

export function ChannelIcons({ scope, children }: { scope: string; children: ReactNode }) {
  const key = "cfa.dm3.icons.v1." + scope;
  const [choices, setChoices] = useState<Choices>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
      return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    } catch {
      return {};
    }
  });
  function change(id: number, value: string) {
    const next = { ...choices };
    if (value) next[id] = value;
    else delete next[id];
    setChoices(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Keep the local choice for this session when storage is unavailable.
    }
  }
  return <Icons.Provider value={{ choices, change }}>{children}</Icons.Provider>;
}

export function ChannelIcon({
  channel,
  name,
  editable = false,
}: {
  channel: Strip;
  name: string;
  editable?: boolean;
}) {
  const icons = useContext(Icons);
  const normalized = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();
  const automatic = sources.find(([, pattern]) => pattern.test(normalized))!;
  const manual = sources.find(([label]) => label === icons?.choices[channel.id]);
  const [label, , drawing] = manual ?? automatic;
  const icon = (
    <span className="mx-instrument" aria-hidden="true" title={label}>
      {drawing}
    </span>
  );
  if (!editable || !icons) return icon;
  return (
    <label className="mx-icon-picker" title={"Cambiar icono de " + name + " en este dispositivo"}>
      {icon}
      <ChevronDown aria-hidden="true" />
      <select
        aria-label={"Icono de " + name}
        value={manual?.[0] ?? ""}
        onChange={(e) => icons.change(channel.id, e.target.value)}
      >
        <option value="">Automático · {automatic[0]}</option>
        {sources.map(([source]) => (
          <option key={source}>{source}</option>
        ))}
      </select>
    </label>
  );
}
