import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import "./chat-mascot.css";

const ENCOURAGEMENTS = [
  "Jesús te ama",
  "Sos muy valioso para Dios",
  "El amor de Dios no falla",
  "Dios te sostiene con amor",
  "Nada te separa de su amor",
] as const;

export function ChatToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const mascotRef = useRef<SVGSVGElement>(null);
  const [encouragement, setEncouragement] = useState<string | null>(null);

  useEffect(() => {
    const button = buttonRef.current!;
    const icon = mascotRef.current!;
    const eyes = icon.querySelector<SVGGElement>(".chat-mascot-look")!;
    const body = icon.querySelector<SVGGElement>(".chat-mascot-body")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let exitTimer = 0;
    let tapTimer = 0;
    let tracking = false;
    let idleX = 0;
    let idleY = 0;
    const neutralBody = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    let idleBody = neutralBody;
    let x = 0,
      y = 0;

    function centerGaze() {
      icon.style.setProperty("--look-x", "0px");
      icon.style.setProperty("--look-y", "0px");
      icon.style.setProperty("--chat-lean", "matrix(1, 0, 0, 1, 0, 0)");
    }

    function reset() {
      cancelAnimationFrame(frame);
      clearTimeout(exitTimer);
      frame = 0;
      tracking = false;
      centerGaze();
      icon.removeAttribute("data-cfa-track");
    }

    function release() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!tracking) return;
      tracking = false;
      centerGaze();
      // Resume the idle animation only after the additive gaze reaches zero.
      exitTimer = window.setTimeout(reset, 360);
    }

    function follow() {
      clearTimeout(exitTimer);
      tracking = true;
      if (icon.hasAttribute("data-cfa-track")) return;
      icon.setAttribute("data-cfa-track", "");
      idleX = 0;
      idleY = 0;
      idleBody = neutralBody;
      try {
        const pose = new DOMMatrixReadOnly(getComputedStyle(eyes).transform);
        idleX = pose.m41;
        idleY = pose.m42;
        idleBody = new DOMMatrixReadOnly(getComputedStyle(body).transform);
      } catch {
        // The neutral pose is a safe fallback for older WebViews.
      }
    }

    function lean(strength: number, direction: number) {
      // Compose the new lean over the frozen idle pose, without replacing that pose.
      const { a, b, c, d, e, f } = idleBody;
      const det = a * d - b * c;
      if (Math.abs(det) < 0.001) return;

      const angle = (direction * 3 * Math.PI) / 180;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);
      const A = a + (cos - a) * strength;
      const B = b + (sin - b) * strength;
      const C = c + (-sin - c) * strength;
      const D = d + (cos - d) * strength;
      const E = e + (direction * 0.7 - e) * strength;
      const F = f * (1 - strength);

      const x = (A * d - C * b) / det;
      const y = (B * d - D * b) / det;
      const u = (C * a - A * c) / det;
      const v = (D * a - B * c) / det;
      icon.style.setProperty(
        "--chat-lean",
        `matrix(${x}, ${y}, ${u}, ${v}, ${E - x * e - u * f}, ${F - y * e - v * f})`,
      );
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
      const blend = Math.max(0, Math.min(1, (72 - edge) / 42));
      const scale = (blend * blend * (3 - 2 * blend)) / Math.max(18, distance);
      const towardsX = dx * scale * 2.4 - idleX * blend;
      const towardsY = dy * scale * 1.7 - idleY * blend;
      icon.style.setProperty("--look-x", `${towardsX}px`);
      icon.style.setProperty("--look-y", `${towardsY}px`);
      lean(blend, dx / Math.max(22, distance));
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

  useEffect(() => {
    const button = buttonRef.current!;
    const icon = mascotRef.current!;
    if (open) {
      setEncouragement(null);
      return;
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let index = 0;
    let next = 0;
    let hide = 0;
    let speaking = 0;
    let showing = false;

    function stopSpeech() {
      window.clearTimeout(speaking);
      icon.removeAttribute("data-cfa-speaking");
    }

    function dismiss() {
      window.clearTimeout(hide);
      stopSpeech();
      if (showing) {
        showing = false;
        setEncouragement(null);
      }
    }

    function schedule(delay: number) {
      window.clearTimeout(next);
      next = window.setTimeout(show, delay);
    }

    function show() {
      if (document.hidden) return;
      if (icon.hasAttribute("data-cfa-track")) {
        schedule(14_000);
        return;
      }
      if (button.clientWidth === 0 || button.getBoundingClientRect().top < 60) {
        schedule(25_000);
        return;
      }
      button.style.setProperty("--chat-caption-anchor", `${button.clientWidth / 2}px`);
      setEncouragement(ENCOURAGEMENTS[index] ?? ENCOURAGEMENTS[0]);
      index = (index + 1) % ENCOURAGEMENTS.length;
      showing = true;
      if (!reduced.matches) {
        icon.setAttribute("data-cfa-speaking", "");
        speaking = window.setTimeout(stopSpeech, 655);
      }
      hide = window.setTimeout(dismiss, 3_400);
      schedule(60_000);
    }

    function visibility() {
      if (document.hidden) {
        window.clearTimeout(next);
        dismiss();
      } else {
        schedule(25_000);
      }
    }

    const trackingObserver = new MutationObserver(() => {
      if (icon.hasAttribute("data-cfa-track")) dismiss();
    });
    trackingObserver.observe(icon, { attributes: true, attributeFilter: ["data-cfa-track"] });
    schedule(18_000);
    button.addEventListener("pointerdown", dismiss);
    document.addEventListener("visibilitychange", visibility);
    reduced.addEventListener("change", stopSpeech);
    return () => {
      window.clearTimeout(next);
      window.clearTimeout(hide);
      stopSpeech();
      trackingObserver.disconnect();
      button.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("visibilitychange", visibility);
      reduced.removeEventListener("change", stopSpeech);
    };
  }, [open]);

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
          <g className="chat-mascot-lean">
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
                  <g className="chat-mascot-gaze">
                    <g className="chat-mascot-blink" fill="#0a0a0a">
                      <ellipse cx="23.8" cy="25.7" rx="1.72" ry="2.54" />
                      <ellipse cx="32.15" cy="25.7" rx="1.72" ry="2.54" />
                      <circle cx="24.29" cy="24.8" r=".46" fill="#95B4BA" />
                      <circle cx="32.64" cy="24.8" r=".46" fill="#95B4BA" />
                    </g>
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
                <ellipse
                  className="chat-mascot-voice-mouth"
                  cx="27.96"
                  cy="31.1"
                  rx="1.48"
                  ry="1.36"
                  fill="#0a0a0a"
                />
                <circle className="chat-mascot-hum" cx="27.96" cy="31.1" r="1.12" fill="#0a0a0a" />
              </g>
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
      {!open && encouragement && (
        <span className="chat-mascot-caption" aria-hidden="true">
          {encouragement}
          <span className="chat-mascot-caption-heart">♥</span>
        </span>
      )}
    </button>
  );
}
