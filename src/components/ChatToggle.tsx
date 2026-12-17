import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import "./chat-mascot.css";

export function ChatToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const mascotRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const button = buttonRef.current!;
    const icon = mascotRef.current!;
    const body = icon.querySelector<SVGGElement>(".chat-mascot-body")!;
    const eyes = icon.querySelector<SVGGElement>(".chat-mascot-look")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let exitTimer = 0;
    let tapTimer = 0;
    let tracking = false;
    let x = 0,
      y = 0;

    function reset() {
      cancelAnimationFrame(frame);
      clearTimeout(exitTimer);
      frame = 0;
      tracking = false;
      icon.removeAttribute("data-cfa-track");
    }

    function release() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!tracking) return;
      tracking = false;
      icon.setAttribute("data-cfa-track", "returning");
      exitTimer = window.setTimeout(reset, 400);
    }

    function follow() {
      clearTimeout(exitTimer);
      tracking = true;
      if (!icon.hasAttribute("data-cfa-track")) {
        // Preserve the current idle pose before cancelling its keyframes.
        for (const part of [body, eyes]) {
          part.style.transform = getComputedStyle(part).transform;
        }
        icon.setAttribute("data-cfa-track", "starting");
        icon.getBoundingClientRect();
        body.style.removeProperty("transform");
        eyes.style.removeProperty("transform");
      }
      icon.setAttribute("data-cfa-track", "following");
    }

    function draw() {
      frame = 0;
      const rect = button.getBoundingClientRect();
      if (!rect.width || !rect.height) return reset();
      const dx = x - rect.left - rect.width / 2;
      const dy = y - rect.top - rect.height / 2;
      const distance = Math.hypot(dx, dy);
      const edge = distance - Math.min(rect.width, rect.height) / 2;
      // Enter two pixels inside the radius to avoid jitter at the edge.
      if (edge > (tracking ? 72 : 70)) return release();
      if (!tracking) follow();
      // Ease in across the outer 42px and soften direction changes near the center.
      const proximity = Math.min(1, (72 - edge) / 42);
      const scale = (proximity * proximity * (3 - 2 * proximity)) / Math.max(22, distance);
      icon.style.setProperty("--look-x", dx * scale * 2.2 + "px");
      icon.style.setProperty("--look-y", dy * scale * 1.7 + "px");
      icon.style.setProperty("--lean-x", dx * scale * 0.7 + "px");
      icon.style.setProperty("--lean-a", dx * scale * 3 + "deg");
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" && !(event.pointerType === "pen" && !event.buttons)) return;
      x = event.clientX;
      y = event.clientY;
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function leave(event: PointerEvent) {
      if (!event.relatedTarget) release();
    }

    function untap() {
      clearTimeout(tapTimer);
      icon.removeAttribute("data-cfa-tap");
    }

    function press(event: PointerEvent) {
      if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
      reset();
      untap();
      // Restart the bounce even if a second tap arrives before it ends.
      icon.getBoundingClientRect();
      icon.setAttribute("data-cfa-tap", "");
      tapTimer = window.setTimeout(untap, 320);
    }

    function sync() {
      reset();
      window.removeEventListener("pointermove", move);
      button.removeEventListener("pointerdown", press);
      const paused =
        document.hidden || reduced.matches || button.getAttribute("aria-expanded") === "true";
      icon.toggleAttribute("data-chat-paused", paused);
      if (document.hidden || reduced.matches) untap();
      if (!paused) {
        window.addEventListener("pointermove", move, { passive: true });
        button.addEventListener("pointerdown", press, { passive: true });
      }
    }

    const expanded = new MutationObserver(sync);
    expanded.observe(button, { attributes: true, attributeFilter: ["aria-expanded"] });
    sync();
    window.addEventListener("pointerout", leave);
    window.addEventListener("blur", release);
    window.addEventListener("scroll", release, true);
    window.addEventListener("resize", release);
    button.addEventListener("pointercancel", untap);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      reset();
      untap();
      expanded.disconnect();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", leave);
      window.removeEventListener("blur", release);
      window.removeEventListener("scroll", release, true);
      window.removeEventListener("resize", release);
      button.removeEventListener("pointerdown", press);
      button.removeEventListener("pointercancel", untap);
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
    };
  }, []);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="music-assistant-toggle"
      aria-label={open ? "Cerrar asistente de música" : "Abrir asistente de música"}
      aria-expanded={open}
      onClick={onToggle}
    >
      <svg
        ref={mascotRef}
        data-cfa-mascot=""
        viewBox="0 0 56 56"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="28" cy="28" r="27" fill="#95B4BA" />
        <g className="chat-mascot-tap-wrap">
          <g className="chat-mascot-body">
            <g transform="translate(28 28) scale(.88) translate(-28 -28)">
              <path
                d="M28 15.3a12.1 12.1 0 0 0-10.62 17.92l-.91 4.19 4.37-1.13A12.1 12.1 0 1 0 28 15.3Z"
                fill="none"
                stroke="#0a0a0a"
                strokeWidth="1.85"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <g className="chat-mascot-look">
                <g className="chat-mascot-blink" fill="#0a0a0a">
                  <ellipse cx="23.8" cy="25.7" rx="1.72" ry="2.54" />
                  <ellipse cx="32.15" cy="25.7" rx="1.72" ry="2.54" />
                  <circle cx="24.29" cy="24.8" r=".46" fill="#95B4BA" />
                  <circle cx="32.64" cy="24.8" r=".46" fill="#95B4BA" />
                </g>
              </g>
              <path
                d="M20.75 29.9h1.32m11.46 0h1.32"
                fill="none"
                stroke="#0a0a0a"
                opacity=".24"
                strokeLinecap="round"
                strokeWidth="1.3"
              />
              <path
                className="chat-mascot-smile"
                d="M25.65 30.3Q27.96 33.2 30.27 30.3"
                fill="none"
                stroke="#0a0a0a"
                strokeWidth="1.43"
                strokeLinecap="round"
              />
              <path
                className="chat-mascot-grin"
                d="M25.25 29.9q2.71 1.55 5.42 0q-.35 3.55-2.71 3.55q-2.36 0-2.71-3.55Z"
                fill="#0a0a0a"
              />
              <circle className="chat-mascot-hum" cx="27.96" cy="31.1" r="1.12" fill="#0a0a0a" />
            </g>
          </g>
        </g>
        <path
          className="chat-mascot-note"
          d="M42 19v-5.1l4.1-1v2.1L42 16m0 2.8c-2.7-.7-3.24 2.47-1.39 2.47c.8 0 1.39-.63 1.39-1.38"
          fill="none"
          stroke="#0a0a0a"
          strokeWidth="1.05"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {open && <X aria-hidden="true" />}
    </button>
  );
}
