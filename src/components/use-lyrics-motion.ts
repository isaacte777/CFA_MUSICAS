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

type Track = { node: HTMLElement | SVGElement; sample: (p: number) => { opacity: number; transform?: string } };
type Running = { animations: Animation[]; from: number; to: number; duration: number };

export const lyricsMotionDuration = { enter: 460, exit: 340 } as const;

const mix = (from: number, to: number, p: number) => from + (to - from) * p;
const clamp = (p: number) => Math.max(0, Math.min(1, p));
function ramp(a: number, b: number, p: number) {
  const t = clamp((p - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function visibleSource(button: DOMRect | undefined, stage: DOMRect): button is DOMRect {
  return Boolean(button && button.width > 0 && button.height > 0 &&
    button.bottom > stage.top && button.top < stage.bottom && button.right > stage.left && button.left < stage.right);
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
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const touch = window.matchMedia?.('(max-width: 959px), (hover: none) and (pointer: coarse)');
    if (!enabled || !panel || !stage || !back || !card || !glyph ||
        !panel.animate || !panel.getBoundingClientRect().width) return;

    const headingIcon = panel.querySelector<SVGElement>('.lyrics-eyebrow svg');
    const anchor = source.current;
    const layers = [panel, back, card, glyph];
    let active: Running | null = null;
    let goal = latest.current.open ? 1 : 0;
    let tracks: Track[] = [];
    let lockedWidth = 0;
    let revealFrame = 0;
    let revealNext = 0;
    let videoSettled = progress.current === 1 && !panel.hasAttribute('data-lyrics-video-hold');

    function prepareSurface() {
      if (!panel) return;
      cancelAnimationFrame(revealFrame);
      cancelAnimationFrame(revealNext);
      // The cover is used only on the initial entrance. A ready player never
      // swaps back to the thumbnail as the viewer closes or reverses direction.
      if (!videoSettled && !panel.hasAttribute('data-lyrics-video-hold')) panel.dataset.lyricsVideoHold = 'true';
      if (!touch?.matches) return;
      if (!panel.hasAttribute('data-lyrics-touch-transition')) {
        lockedWidth = window.innerWidth;
        panel.style.setProperty('--lyrics-locked-height', `${panel.getBoundingClientRect().height}px`);
        panel.dataset.lyricsTouchTransition = 'true';
      }
    }

    function releaseTouchSurface() {
      if (!panel) return;
      panel.removeAttribute('data-lyrics-touch-transition');
      panel.style.removeProperty('--lyrics-locked-height');
      lockedWidth = 0;
    }

    function measure() {
      if (!panel || !stage || !back || !card || !glyph) return;
      const box = panel.getBoundingClientRect(), viewport = stage.getBoundingClientRect();
      const button = anchor?.getBoundingClientRect();
      const note = headingIcon?.getBoundingClientRect();
      const backTrack: Track = { node: back, sample: p => ({ opacity: ramp(0, .90, p) }) };

      if (!visibleSource(button, viewport)) {
        card.hidden = true;
        glyph.removeAttribute('data-motion-visible');
        anchor?.removeAttribute('data-lyrics-source-moving');
        tracks = [backTrack, { node: panel, sample: p => ({ opacity: p }) }];
        return;
      }

      // The same proxy and timing run on every screen. The actual panel stays laid out
      // at its final size: no clip path, scale, backdrop blur or per-frame layout.
      const left = viewport.left + stage.clientLeft, top = viewport.top + stage.clientTop;
      card.style.width = `${box.width}px`;
      card.style.height = `${box.height}px`;
      card.style.borderRadius = getComputedStyle(panel).borderTopLeftRadius;
      card.hidden = false;
      glyph.setAttribute('data-motion-visible', '');
      anchor?.setAttribute('data-lyrics-source-moving', '');
      const tx = (p: number) => 1 - (1 - p) ** 3;
      const cardTrack: Track = { node: card, sample: p => {
        const k = tx(p);
        const x = mix(button.left, box.left, k) - left;
        const y = mix(button.top, box.top, k) - top;
        const sx = mix(button.width / box.width, 1, k);
        const sy = mix(button.height / box.height, 1, k);
        return { opacity: ramp(0, .06, p) * (1 - ramp(.96, 1, p)), transform: `translate3d(${x}px,${y}px,0) scale(${sx},${sy})` };
      }};
      const iconTrack: Track = { node: glyph, sample: p => {
        const g = ramp(.04, .76, p);
        const x = mix(button.left + button.width / 2, note ? note.left + note.width / 2 : box.left + 22, g) - left;
        const y = mix(button.top + button.height / 2, note ? note.top + note.height / 2 : box.top + 23, g) - top;
        const size = mix(18, 12, g);
        return { opacity: 1 - ramp(.62, .88, p), transform: `translate3d(${x-size/2}px,${y-size/2}px,0) scale(${size/18})` };
      }};
      // Fade the finished viewer as one surface. Fading its scrolling content
      // and video wrapper again can flash nested composited layers on phones.
      tracks = [backTrack, cardTrack, iconTrack,
        { node: panel, sample: p => ({ opacity: ramp(.64, .94, p) }) },
      ];
    }

    function restoreVisuals() {
      anchor?.removeAttribute('data-lyrics-source-moving');
      panel?.removeAttribute('data-lyrics-transitioning');
      for (const layer of layers) if (layer) {
        layer.style.opacity = '';
        layer.style.transform = '';
      }
      if (card) card.hidden = true;
      glyph?.removeAttribute('data-motion-visible');
    }

    function paint(p: number) {
      progress.current = clamp(p);
      for (const { node, sample } of tracks) {
        const frame = sample(progress.current);
        node.style.opacity = String(frame.opacity);
        if (frame.transform !== undefined) node.style.transform = frame.transform;
      }
      if (panel) panel.dataset.lyricsTransitioning = 'true';
    }

    function stop() {
      if (!active) return;
      const current = active;
      active = null;
      const clock = current.animations[0];
      const fraction = clock?.effect?.getComputedTiming().progress;
      const t = typeof fraction === 'number' ? fraction : typeof clock?.currentTime === 'number'
        ? clamp(clock.currentTime / current.duration) : null;
      if (t !== null) progress.current = mix(current.from,current.to,t);
      current.animations.forEach(animation => animation.cancel());
    }

    function finish(end: number) {
      stop();
      progress.current = end;
      if (end) {
        restoreVisuals();
        releaseTouchSurface();
        // The live video stays mounted. Reveal it after the modal has a settled frame,
        // rather than compositing the iframe while the rest of the viewer is moving.
        if (panel?.hasAttribute('data-lyrics-video-hold')) {
          revealFrame = requestAnimationFrame(() => {
            revealNext = requestAnimationFrame(() => {
              panel.removeAttribute('data-lyrics-video-hold');
              videoSettled = true;
            });
          });
        } else videoSettled = true;
      } else {
        // Cancelling a filled WAAPI track restores its starting inline frame.
        // Hold the closed frame until React removes the portal, even if commit is late.
        paint(0);
        if (card) card.hidden = true;
        glyph?.removeAttribute('data-motion-visible');
        anchor?.removeAttribute('data-lyrics-source-moving');
        latest.current.onExited();
      }
    }

    function play(end: number) {
      stop();
      goal = end;
      const from = progress.current;
      if (from === end || reduced?.matches) { finish(end); return; }
      prepareSurface();
      measure();
      paint(from);
      const duration = (end ? lyricsMotionDuration.enter : lyricsMotionDuration.exit) * Math.max(.16,Math.abs(end-from));
      const animations = tracks.map(({ node, sample }) => node.animate(
        Array.from({ length: 25 }, (_, n) => ({ ...sample(mix(from,end,n/24)), offset: n/24 })),
        { duration, easing: 'linear', fill: 'both' },
      ));
      const run = { animations, from, to: end, duration };
      active = run;
      void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
        if (active === run) finish(end);
      });
    }

    const controller = {
      seek(p: number) {
        stop();
        prepareSurface();
        if (!tracks.length || card.hidden) measure();
        paint(p);
      },
      play,
    };
    driver.current = controller;
    function changePreference() { if (reduced?.matches) finish(goal); }
    function resize() {
      if (lockedWidth > 0) {
        // Mobile address bars emit height-only changes as they settle. Keep the same
        // timeline in that case; rotation settles to the latest requested state.
        if (Math.abs(window.innerWidth - lockedWidth) > 2) {
          drag.current = null;
          finish(goal);
        }
      } else if (active) play(goal);
    }
    window.addEventListener('resize', resize);
    reduced?.addEventListener?.('change', changePreference);

    return () => {
      stop();
      cancelAnimationFrame(revealFrame);
      cancelAnimationFrame(revealNext);
      panel.removeAttribute('data-lyrics-video-hold');
      releaseTouchSurface();
      window.removeEventListener('resize', resize);
      reduced?.removeEventListener?.('change', changePreference);
      if (driver.current === controller) driver.current = null;
      restoreVisuals();
    };
  }, [enabled, source, overlay, modal]);

  // Reversing an in-flight transition does not tear down the controller or
  // release its geometry/video hold. Start the next run at the painted frame.
  useLayoutEffect(() => {
    const target = open ? 1 : 0;
    if (driver.current) driver.current.play(target);
    else {
      progress.current = target;
      if (!open) latest.current.onExited();
    }
  }, [open, enabled, source, overlay, modal]);

  function startDrag(event: ReactPointerEvent<HTMLElement>) {
    if (!open || !driver.current || progress.current !== 1 || event.button !== 0 || !event.isPrimary ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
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
