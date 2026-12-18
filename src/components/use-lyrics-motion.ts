import { useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';

type MotionOptions = {
  open: boolean;
  enabled: boolean;
  source: RefObject<HTMLButtonElement | null>;
  overlay: RefObject<HTMLDivElement | null>;
  modal: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onExited: () => void;
};

const mix = (from: number, to: number, p: number) => from + (to - from) * p;
const clamp = (p: number) => Math.max(0, Math.min(1, p));
function ramp(a: number, b: number, p: number) {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function useLyricsMotion(options: MotionOptions) {
  const shade = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const icon = useRef<SVGSVGElement>(null);
  const progress = useRef(0);
  const drag = useRef<{ id: number; top: number; time: number; dy: number } | null>(null);
  const driver = useRef<{ seek: (p: number) => void; play: (goal: number) => void } | null>(null);
  const latest = useRef(options);
  latest.current = options;
  const { open, enabled, source, overlay, modal } = options;

  useLayoutEffect(() => {
    const panel = modal.current, stage = overlay.current;
    const back = shade.current, card = shell.current, glyph = icon.current;
    if (!enabled || !panel || !stage || !back || !card || !glyph) {
      progress.current = open ? 1 : 0;
      if (!open) latest.current.onExited();
      return;
    }

    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (media?.matches || !panel.getBoundingClientRect().width) {
      progress.current = open ? 1 : 0;
      if (!open) latest.current.onExited();
      return;
    }
    const title = panel.querySelector<HTMLElement>('.lyrics-heading');
    const actions = panel.querySelector<HTMLElement>('.lyrics-head-actions');
    const reading = panel.querySelector<HTMLElement>('.lyrics-text-wrap');
    const tools = panel.querySelector<HTMLElement>('.lyrics-desktop-side, .lyrics-media');
    const layers = [title, actions, reading, tools];
    const headingIcon = panel.querySelector<SVGElement>('.lyrics-eyebrow svg');
    let frame = 0, goal = open ? 1 : 0;
    let box = panel.getBoundingClientRect();
    let base = stage.getBoundingClientRect();
    let button = source.current?.getBoundingClientRect();
    let note = headingIcon?.getBoundingClientRect();
    let corner = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0;

    function measure() {
      box = panel!.getBoundingClientRect();
      base = stage!.getBoundingClientRect();
      button = source.current?.getBoundingClientRect();
      note = headingIcon?.getBoundingClientRect();
      corner = parseFloat(getComputedStyle(panel!).borderTopLeftRadius) || 0;
    }

    function paint(value: number) {
      if (!panel || !stage || !back || !card || !glyph) return;
      const p = progress.current = clamp(value);
      const k = 1 - (1 - p) ** 3;
      const offsetLeft = base.left + stage.clientLeft, offsetTop = base.top + stage.clientTop;
      const canAnchor = button && button.width > 0 && button.height > 0 &&
        button.bottom > base.top && button.top < base.bottom && button.right > base.left && button.left < base.right;
      back.style.opacity = String(ramp(0, .89, p));
      panel.dataset.lyricsTransitioning = 'true';
      if (!canAnchor || !button) {
        card.hidden = true;
        glyph.removeAttribute('data-motion-visible');
        panel.style.opacity = String(k);
        panel.style.clipPath = '';
        source.current?.removeAttribute('data-lyrics-source-moving');
        return;
      }

      card.hidden = false;
      glyph.setAttribute('data-motion-visible', '');
      source.current?.setAttribute('data-lyrics-source-moving', '');
      const x = mix(button.left, box.left, k), y = mix(button.top, box.top, k);
      const w = mix(button.width, box.width, k), h = mix(button.height, box.height, k);
      const radius = mix(button.width / 2, corner, k);
      card.style.width = `${w}px`;
      card.style.height = `${h}px`;
      card.style.borderRadius = `${radius}px`;
      card.style.transform = `translate3d(${x-offsetLeft}px,${y-offsetTop}px,0)`;
      card.style.setProperty('--lyrics-card-tint', `${Math.round(100*(1-ramp(.05,.45,p)))}%`);
      panel.style.clipPath = `inset(${y-box.top}px ${box.right-x-w}px ${box.bottom-y-h}px ${x-box.left}px round ${radius}px)`;
      panel.style.opacity = String(ramp(.10,.34,p));

      const paintLayer = (el: HTMLElement | null, from: number, to: number, horizontal: number, rise: number) => {
        if (!el) return;
        const amount = ramp(from,to,p);
        el.style.opacity = String(amount);
        el.style.transform = `translate3d(${horizontal}px,${(1-amount)*rise}px,0)`;
      };
      const nearLeft = Math.max(0,x-box.left), nearRight = Math.min(0,x+w-box.right);
      paintLayer(title,.22,.58,nearLeft,9);
      paintLayer(actions,.41,.78,nearRight,5);
      paintLayer(reading,.34,.78,nearLeft,12);
      paintLayer(tools,.48,.9,nearRight,9);
      const g = ramp(.035,.66,p);
      const size = mix(18,12,g);
      const cx = mix(button.left+button.width/2,note ? note.left+note.width/2 : box.left+22,g);
      const cy = mix(button.top+button.height/2,note ? note.top+note.height/2 : box.top+23,g);
      glyph.style.width = `${size}px`;
      glyph.style.height = `${size}px`;
      glyph.style.opacity = String(1-ramp(.51,.76,p));
      glyph.style.transform = `translate3d(${cx-offsetLeft-size/2}px,${cy-offsetTop-size/2}px,0)`;
    }

    const anchor = source.current;
    function restoreVisuals() {
      if (!panel || !back || !card || !glyph) return;
      anchor?.removeAttribute('data-lyrics-source-moving');
      panel.removeAttribute('data-lyrics-transitioning');
      panel.style.opacity = '';
      panel.style.clipPath = '';
      for (const layer of layers) if (layer) {
        layer.style.opacity = '';
        layer.style.transform = '';
      }
      back.style.opacity = '';
      card.hidden = true;
      glyph.removeAttribute('data-motion-visible');
    }

    function finish(end: number) {
      progress.current = end;
      if (end) restoreVisuals();
      else latest.current.onExited();
    }

    function play(end: number) {
      cancelAnimationFrame(frame);
      goal = end;
      const initial = progress.current;
      if (media?.matches || initial === end) { finish(end); return; }
      if (!panel?.hasAttribute('data-lyrics-transitioning')) measure();
      paint(initial);
      const start = performance.now();
      const duration = (end === 1 ? 460 : 340) * Math.max(.16, Math.abs(end - initial));
      function tick(time: number) {
        const t = clamp((time-start)/duration);
        if (t < 1) {
          paint(mix(initial,end,t));
          frame = requestAnimationFrame(tick);
        } else {
          paint(end);
          finish(end);
        }
      }
      frame = requestAnimationFrame(tick);
    }

    const controller = { seek(p: number) { cancelAnimationFrame(frame); paint(p); }, play };
    driver.current = controller;
    function changeMotion() { if (media?.matches) { cancelAnimationFrame(frame); finish(goal); } }
    function resize() { if (panel?.hasAttribute('data-lyrics-transitioning')) { measure(); paint(progress.current); } }
    window.addEventListener('resize', resize);
    media?.addEventListener?.('change', changeMotion);
    play(goal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      media?.removeEventListener?.('change', changeMotion);
      if (driver.current === controller) driver.current = null;
      restoreVisuals();
    };
  }, [open, enabled, source, overlay, modal]);

  function startDrag(event: ReactPointerEvent<HTMLElement>) {
    if (!open || !driver.current || progress.current !== 1 || event.button !== 0 || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea')) return;
    drag.current = { id: event.pointerId, top: event.clientY, time: event.timeStamp, dy: 0 };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const dy = Math.max(0, event.clientY - current.top);
    if (dy < 4 && !current.dy) return;
    current.dy = dy;
    driver.current?.seek(1 - clamp(dy / 260) * .78);
  }
  function finishDrag(event: ReactPointerEvent<HTMLElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    const velocity = current.dy / Math.max(1, event.timeStamp - current.time);
    if (event.type !== 'pointercancel' && (current.dy >= 92 || (current.dy >= 32 && velocity > .55))) {
      latest.current.onClose();
    } else if (progress.current < 1) {
      driver.current?.play(1);
    }
  }
  return { shade, shell, icon, headerPointer: { onPointerDown: startDrag, onPointerMove: moveDrag, onPointerUp: finishDrag, onPointerCancel: finishDrag } };
}
