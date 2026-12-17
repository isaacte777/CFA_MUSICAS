import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChatPanelMascot } from "./ChatPanelMascot";
import "./chat-mascot-handoff.css";

type Point = { x: number; y: number; size: number };
type Direction = "opening" | "closing";
type Transfer = { direction: Direction; source: Point };

function boxPoint(rect: DOMRect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width };
}

function readGlyph(root: ParentNode, selector: string) {
  const node = root.querySelector(selector);
  if (!node) return;
  const rect = node.getBoundingClientRect();
  if (rect.width > 1 && rect.height > 1) return boxPoint(rect);
}

function liveDock(root: HTMLElement) {
  const point = readGlyph(root, ".music-assistant-traveling-mascot[data-positioned] .chat-panel-mascot-outline");
  const panel = root.querySelector<HTMLElement>(".music-assistant-panel");
  if (!point || !panel) return;
  const scroller = root.querySelector(".music-assistant-messages");
  if (scroller) {
    const clip = scroller.getBoundingClientRect();
    point.y = Math.max(clip.top + point.size / 2, Math.min(point.y, clip.bottom - point.size / 2));
  }
  // The panel is still sliding in. Land where the face will be once it settles.
  const style = getComputedStyle(panel);
  if (style.transform === "none" || typeof DOMMatrixReadOnly === "undefined") return point;
  const m = new DOMMatrixReadOnly(style.transform);
  if (!m.a || !m.d) return point;
  const rect = panel.getBoundingClientRect();
  const [ox = 0, oy = 0] = style.transformOrigin.split(" ").map(parseFloat);
  return {
    x: (point.x - rect.left) / m.a + rect.left - m.e - ox * (1 - m.a),
    y: (point.y - rect.top) / m.d + rect.top - m.f - oy * (1 - m.d),
    size: point.size / m.a,
  };
}

function launcherDock(root: HTMLElement) {
  const point = readGlyph(root, ".music-assistant-toggle .chat-mascot-body path");
  if (point) return point;
  const rect = root.querySelector(".music-assistant-toggle")?.getBoundingClientRect();
  if (rect?.width) return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width * .39 };
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)");

export function useChatMascotHandoff() {
  const root = useRef<HTMLDivElement>(null);
  const courier = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [docked, setDocked] = useState(false);

  function toggle(next: boolean) {
    if (next === open) return;
    const shell = root.current;
    const moving = courier.current;
    const snapshot = moving && moving.dataset.flying !== undefined
      ? readGlyph(moving, ".chat-panel-mascot-outline") : undefined;
    const inChat = shell && shell.querySelector(".music-assistant-traveling-mascot");
    const visible = inChat?.querySelector(".chat-panel-mascot-outline")?.getBoundingClientRect();
    const source = snapshot ?? (shell && (next ? launcherDock(shell)
      : visible?.width ? boxPoint(visible) : launcherDock(shell)));
    setDocked(false);
    setOpen(next);
    if (!next) shell?.querySelector<HTMLButtonElement>(".music-assistant-toggle")?.focus({ preventScroll: true });
    const capable = typeof Element.prototype.animate === "function" && !reducedMotion()?.matches;
    setTransfer(capable && source ? { direction: next ? "opening" : "closing", source } : null);
  }

  useLayoutEffect(() => {
    const shell = root.current;
    const element = courier.current;
    if (!transfer || !shell || !element) return;
    const motion = reducedMotion();
    let frame = 0;
    let flight: Animation | undefined;
    let alive = true;
    let attempts = 0;

    function finish() {
      if (!alive) return;
      alive = false;
      element?.removeAttribute("data-flying");
      setTransfer(null);
      if (transfer?.direction === "closing") {
        setDocked(true);
        shell?.querySelector<HTMLButtonElement>(".music-assistant-toggle")?.focus({ preventScroll: true });
      }
    }

    const { direction, source } = transfer;
    const home = readGlyph(element, ".chat-panel-mascot-outline");
    if (!home || motion?.matches) { finish(); return; }
    const surface = element.getBoundingClientRect();
    element.style.transformOrigin = `${home.x - surface.left}px ${home.y - surface.top}px`;

    function placement(p: Point) {
      if (!home) return "none";
      const scale = Math.max(.42, Math.min(1.5, p.size / home.size));
      return `translate3d(${p.x - home.x}px,${p.y - home.y}px,0) scale(${scale})`;
    }

    element.style.transform = placement(source);
    element.dataset.flying = "";

    function launch() {
      if (!alive || !element || !shell) return;
      const target = direction === "opening" ? liveDock(shell) : launcherDock(shell);
      if (!target) {
        if (++attempts < 8) frame = requestAnimationFrame(launch);
        else finish();
        return;
      }
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 4) { finish(); return; }
      // A continuous curve and a single easing leave no segment stops, recoil or overshoot.
      // These are spatial samples, not a frame rate: the browser interpolates at its own refresh rate.
      const bend = Math.min(12, distance * .045);
      const frames = Array.from({ length: 33 }, (_, i): Keyframe => {
        const progress = i / 32;
        const curve = 4 * progress * (1 - progress) * bend;
        return {
          offset: progress,
          transform: placement({
            x: source.x + dx * progress + dy / distance * curve,
            y: source.y + dy * progress - dx / distance * curve,
            size: source.size + (target.size - source.size) * progress,
          }),
        };
      });
      flight = element.animate(frames, {
        duration: Math.min(245, Math.max(175, 145 + distance * .22)),
        easing: "cubic-bezier(.24,.49,.28,1)",
        fill: "both",
      });
      flight.onfinish = finish;
    }
    frame = requestAnimationFrame(launch);
    const motionChanged = () => { if (motion?.matches) finish(); };
    const viewportChanged = () => finish();
    motion?.addEventListener?.("change", motionChanged);
    window.addEventListener("resize", viewportChanged);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      flight?.cancel();
      // Clear the fixed layer before any subsequent opposite-direction transfer starts.
      element.removeAttribute("data-flying");
      element.style.removeProperty("transform");
      motion?.removeEventListener?.("change", motionChanged);
      window.removeEventListener("resize", viewportChanged);
    };
  }, [transfer]);

  useEffect(() => {
    if (!docked) return;
    const timer = window.setTimeout(() => setDocked(false), 175);
    return () => window.clearTimeout(timer);
  }, [docked]);

  return {
    root, open, toggle,
    phase: transfer?.direction,
    showPanel: open || transfer?.direction === "closing",
    docked,
    overlay: transfer && typeof document !== "undefined" ? createPortal(
      <span ref={courier} className="cfa-chat-courier" data-direction={transfer.direction} aria-hidden="true">
        <ChatPanelMascot pose="idle" mouth="rest" />
      </span>, document.body,
    ) : null,
  };
}
