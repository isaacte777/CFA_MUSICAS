import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./chat-panel-mascot.css";

type Reply = { role: "assistant" | "user"; content: string };
type Mouth = "rest" | "wide" | "round" | "soft";
type Pose = "welcome" | "idle" | "listening" | "thinking" | "speaking";

type Cue = { mouth: Mouth; ms: number; accent?: boolean };

function deliveryCues(text: string): Cue[] {
  const clean = text.replace(/https?:\/\/\S+|\x60[^\x60]*\x60|[*_#]/g, " ")
    .normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const tokens = clean.match(/[a-z]+|[.!?…]+|[,;:–—]+/g) ?? [];
  const cues: Cue[] = [];
  let elapsed = 0;
  const add = (cue: Cue) => {
    if (elapsed >= 4250) return;
    cues.push(cue);
    elapsed += cue.ms;
  };
  let words = 0;
  for (const token of tokens) {
    if (elapsed >= 4250) break;
    if (!/[a-z]/.test(token)) {
      add({ mouth: "rest", ms: /[.!?…]/.test(token) ? 240 : 137 });
      continue;
    }
    const vowels = token.match(/[aeiou]+/g) ?? [];
    const stress = /[aeiouns]$/.test(token) ? Math.max(0, vowels.length - 2) : vowels.length - 1;
    if (/^[bmp]/.test(token) && token.length > 2) add({ mouth: "rest", ms: 42 });
    for (const [index, vowel] of vowels.entries()) {
      const accent = index === stress && (vowels.length > 1 || words % 4 === 1);
      add({ mouth: /a/.test(vowel) ? "wide" : /[ou]/.test(vowel) ? "round" : "soft",
        ms: (accent ? 127 : 85) + Math.min(27, (vowel.length - 1) * 16), accent });
    }
    words++;
  }
  return cues;
}


export function useChatPanelMascot({
  open, sending, draft, latest,
}: { open: boolean; sending: boolean; draft: string; latest?: Reply }) {
  const previous = useRef(latest);
  const [welcome, setWelcome] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [cue, setCue] = useState<Cue>({ mouth: "rest", ms: 0 });

  useEffect(() => {
    setWelcome(open);
    if (!open) return;
    const timeout = window.setTimeout(() => setWelcome(false), 1050);
    return () => window.clearTimeout(timeout);
  }, [open]);

  useEffect(() => {
    const newReply = latest !== previous.current && latest?.role === "assistant" && !!latest.content.trim();
    // Keep the last message across closes; opening history must not play it back.
    if (!sending || !newReply) previous.current = latest;
    if (sending && newReply) return;
    if (!open || !newReply || sending || !latest) {
      setSpeaking(false);
      setCue({ mouth: "rest", ms: 0 });
      return;
    }
    setSpeaking(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const cues = deliveryCues(latest.content);
    let next = 0;
    let elapsed = 0;
    let timeout: number;
    const tick = () => {
      const sound = cues[next++];
      if (!sound) {
        setCue({ mouth: "rest", ms: 0 });
        timeout = window.setTimeout(() => setSpeaking(false), Math.max(230, 960 - elapsed));
        return;
      }
      if (!reduced) setCue(sound);
      elapsed += sound.ms;
      timeout = window.setTimeout(tick, sound.ms);
    };
    timeout = window.setTimeout(tick, 120);
    return () => window.clearTimeout(timeout);
  }, [latest, open, sending]);

  const pose: Pose = sending ? "thinking" : draft.trim() ? "listening" : speaking ? "speaking" : welcome ? "welcome" : "idle";
  return { pose, mouth: cue.mouth, accent: cue.accent, label: pose === "thinking" ? "Preparando respuesta"
    : pose === "speaking" ? "Respondiendo" : pose === "listening" ? "Te leo" : null };
}

const FACE = "M28 15.3a12.1 12.1 0 0 0-10.62 17.92l-.91 4.19 4.37-1.13A12.1 12.1 0 1 0 28 15.3Z";

export function ChatPanelMascot({ pose, mouth, accent }: { pose: Pose; mouth: Mouth; accent?: boolean }) {
  return (
    <svg viewBox="9 7 43 38" className="chat-panel-mascot" data-pose={pose} data-mouth={mouth} data-stress={accent && pose === "speaking" ? "" : undefined} aria-hidden="true" focusable="false">
      <g className="chat-panel-mascot-body">
        <g className="chat-panel-mascot-accent">
          <path className="chat-panel-mascot-outline" d={FACE} fill="none" stroke="#0a0a0a" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
          <g className="chat-panel-mascot-gaze">
            <g className="chat-panel-mascot-blink" fill="#0a0a0a">
              <ellipse cx="23.8" cy="25.7" rx="1.72" ry="2.54" />
              <ellipse cx="32.15" cy="25.7" rx="1.72" ry="2.54" />
              <circle cx="24.24" cy="24.84" r=".43" fill="#fff" />
              <circle cx="32.59" cy="24.84" r=".43" fill="#fff" />
            </g>
          </g>
          <path d="M20.7 29.9H22m11.55 0h1.3" stroke="#0a0a0a" strokeOpacity=".24" strokeLinecap="round" strokeWidth="1.1" />
          <path className="chat-panel-mascot-smile" d="M25.6 30.25Q27.95 33.15 30.3 30.25" fill="none" stroke="#0a0a0a" strokeWidth="1.36" strokeLinecap="round" />
          <ellipse className="chat-panel-mascot-lips" cx="27.95" cy="31" rx="2.05" ry="1.55" fill="#0a0a0a" />
      </g>
      </g>
      <path className="chat-panel-mascot-note" d="M43 19v-5l4-1v2.1L43 16m0 2.6c-2.5-.8-3.22 2.3-1.38 2.3.8 0 1.38-.62 1.38-1.3" stroke="#1F383E" fill="none" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
      <g className="chat-panel-mascot-thought" fill="#284951">
        <circle cx="41.7" cy="18.8" r="1.05" />
        <circle cx="44.8" cy="15.2" r="1.15" />
        <circle cx="47" cy="11.2" r="1.35" />
      </g>
    </svg>
  );
}

type MascotState = ReturnType<typeof useChatPanelMascot>;

export function ChatMascotLine({ children, state, dockKey }: {
  children: ReactNode; state?: MascotState; dockKey: string;
}) {
  return (
    <div className="music-assistant-character-line" data-current-mascot-line={state ? "" : undefined}>
      <span className="music-assistant-character-dock" data-mascot-dock={dockKey} aria-hidden="true" />
      <div className="music-assistant-character-content">
        <div className="music-assistant-character-name" aria-hidden="true">
          CFA {state?.label && state.pose !== "thinking" && <span>· {state.label}</span>}
        </div>
        {children}
      </div>
    </div>
  );
}

export function TravelingChatMascot({ transcript, target, state }: {
  transcript: RefObject<HTMLDivElement | null>; target: string; state: MascotState;
}) {
  const actor = useRef<HTMLSpanElement>(null);
  const flight = useRef<Animation | undefined>(undefined);
  const placed = useRef<{ target: string; x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    let firstFrame = 0;
    let observer: ResizeObserver | undefined;
    const preferences = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const place = () => {
      const container = transcript.current;
      const element = actor.current;
      if (!container || !element) return;
      const slot = [...container.querySelectorAll<HTMLElement>("[data-mascot-dock]")]
        .find(dock => dock.dataset.mascotDock === target);
      if (!slot) return;
      // Layout offsets do not include the opening transform of the chat panel.
      const x = slot.offsetLeft;
      const y = slot.offsetTop;
      const old = placed.current;
      if (old?.target === target && old.x === x && old.y === y) return;
      const prior = old ? getComputedStyle(element).transform : "none";
      flight.current?.cancel();
      placed.current = { target, x, y };
      element.style.transform = travelTransform(x, y);
      element.dataset.positioned = "";
      if (!old || old.target === target || preferences?.matches || !element.animate) return;

      // Re-target from the currently drawn position if a fast reply arrives mid-flight.
      const matrix = typeof DOMMatrixReadOnly !== "undefined" && prior !== "none"
        ? new DOMMatrixReadOnly(prior) : null;
      const actualX = matrix?.m41 ?? old.x;
      const actualY = matrix?.m42 ?? old.y;
      const distance = Math.hypot(x - actualX, y - actualY);
      if (distance < 2) return;
      const heading = y < actualY ? -1 : 1;
      const bend = Math.min(9, distance * .115);
      const anticipation = Math.min(2.8, distance * .05);
      const cushion = Math.min(2.2, distance * .044);
      const angle = Math.min(8, distance * .17) * heading;
      flight.current = element.animate([
        { offset: 0, transform: prior === "none" ? travelTransform(actualX, actualY) : prior, easing: "cubic-bezier(.28,.18,.53,1)" },
        { offset: .13, transform: travelTransform(actualX + 1, actualY - heading * anticipation, -angle / 2, .975), easing: "cubic-bezier(.45,.04,.24,1)" },
        { offset: .68, transform: travelTransform(actualX + (x - actualX) * .83 - bend, actualY + (y - actualY) * .83, angle), easing: "cubic-bezier(.32,.13,.22,1)" },
        { offset: .89, transform: travelTransform(x + .8, y + cushion * heading, -angle / 3, 1.02), easing: "ease-out" },
        { offset: 1, transform: travelTransform(x, y) },
      ], { duration: Math.min(650, Math.max(350, 350 + distance * .69)), fill: "none" });
    };
    place();
    // Parent refs are sometimes attached after a child's first layout effect.
    firstFrame = window.requestAnimationFrame(() => {
      place();
      const container = transcript.current;
      if (!container || typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver(place);
      observer.observe(container);
      for (const child of container.children) {
        if (child !== actor.current) observer.observe(child);
      }
    });
    const motionChange = () => { if (preferences?.matches) flight.current?.cancel(); };
    preferences?.addEventListener?.("change", motionChange);
    window.addEventListener("resize", place, { passive: true });
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.removeEventListener("resize", place);
      preferences?.removeEventListener?.("change", motionChange);
      observer?.disconnect();
    };
  }, [transcript, target]);

  useEffect(() => () => flight.current?.cancel(), []);

  return (
    <span ref={actor} className="music-assistant-traveling-mascot" data-destination={target} aria-hidden="true">
      <ChatPanelMascot pose={state.pose} mouth={state.mouth} accent={state.accent} />
    </span>
  );
}

function travelTransform(x: number, y: number, rotate = 0, scale = 1) {
  return `translate3d(${x}px,${y}px,0) rotate(${rotate}deg) scale(${scale})`;
}
