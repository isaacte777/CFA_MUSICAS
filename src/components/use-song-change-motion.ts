import { useLayoutEffect, useRef, type RefObject } from 'react';

type Options = {
  root: RefObject<HTMLDivElement | null>;
  title: RefObject<HTMLDivElement | null>;
  score: RefObject<HTMLDivElement | null>;
  layer: RefObject<HTMLDivElement | null>;
  songIndex: number;
  enabled: boolean;
};
type Shot = { bounds: DOMRect; node: HTMLElement; scroll: number; horizontal?: number };
type Prepared = { index: number; direction: number; title?: HTMLElement; score?: Shot; poster?: Shot & { url: string } };
type Pass = { animations: Animation[]; remove: () => void };
const ease = 'cubic-bezier(.18,.78,.2,1)';

export function songChangeFrames(direction: number, distance: number, outgoing = false): Keyframe[] {
  const x = Math.sign(direction) * distance;
  return outgoing
    ? [{ opacity: 1, transform: 'translate3d(0,0,0)' }, { opacity: 0, transform: `translate3d(${-x * .68}px,0,0)` }]
    : [{ opacity: 0, transform: `translate3d(${x}px,0,0)` }, { opacity: 1, transform: 'translate3d(0,0,0)' }];
}

/** A snapshot is visual only. Never duplicate a player, editor or interactive ID. */
export function visualSongCopy(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('iframe, object, embed, audio, video, [data-chord-popover]').forEach(node => node.remove());
  clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
  clone.removeAttribute('id');
  clone.inert = true;
  clone.setAttribute('aria-hidden', 'true');
  return clone;
}
function visible(node: HTMLElement | null | undefined): node is HTMLElement {
  return Boolean(node?.getClientRects().length && !node.closest('[hidden]'));
}
function position(node: HTMLElement, bounds: DOMRect, layer: DOMRect) {
  Object.assign(node.style, {
    left: `${bounds.left - layer.left}px`, top: `${bounds.top - layer.top}px`,
    width: `${bounds.width}px`, height: `${bounds.height}px`,
  });
}
const sameFrame = (a: DOMRect, b: DOMRect) => Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.width - b.width) + Math.abs(a.height - b.height) < 10;

export function useSongChangeMotion({ root, title, score, layer, songIndex, enabled }: Options) {
  const queued = useRef<Prepared | null>(null);
  const active = useRef<Pass | null>(null);

  function clearActive() {
    const pass = active.current;
    active.current = null;
    pass?.remove();
  }

  useLayoutEffect(() => {
    if (!enabled) {
      queued.current = null;
      clearActive();
    }
    return () => {
      queued.current = null;
      clearActive();
    };
  }, [enabled]);

  useLayoutEffect(() => {
    const pending = queued.current;
    if (!pending || pending.index !== songIndex) return;
    queued.current = null;
    const liveTitle = title.current, liveScore = score.current, overlay = layer.current;
    if (!enabled || !visible(liveTitle) || !visible(liveScore) || !overlay) return;
    const titleFace = liveTitle.firstElementChild as HTMLElement | null;
    const scoreFace = liveScore.firstElementChild as HTMLElement | null;
    if (!titleFace || !scoreFace || typeof titleFace.animate !== 'function') return;
    const animations: Animation[] = [];
    const copies: HTMLElement[] = [];
    const animate = (node: HTMLElement, frames: Keyframe[], duration: number) => {
      animations.push(node.animate(frames, { duration, easing: ease, fill: 'both' }));
    };
    const { direction } = pending;
    liveScore.scrollTop = 0;
    liveTitle.dataset['songChanging'] = '';
    liveScore.dataset['songChanging'] = '';
    if (pending.title) {
      pending.title.classList.add('song-change-title-copy');
      liveTitle.appendChild(pending.title);
      copies.push(pending.title);
      animate(pending.title, songChangeFrames(direction, 18, true), 165);
    }
    animate(titleFace, songChangeFrames(direction, 18), 245);
    const overlayBounds = overlay.getBoundingClientRect();
    if (pending.score && sameFrame(pending.score.bounds, liveScore.getBoundingClientRect())) {
      const clip = document.createElement('div');
      clip.className = 'song-change-score-clip';
      position(clip, pending.score.bounds, overlayBounds);
      pending.score.node.classList.add('song-change-score-copy');
      clip.appendChild(pending.score.node);
      overlay.appendChild(clip);
      copies.push(clip);
      pending.score.node.scrollTop = pending.score.scroll;
      const sheet = pending.score.node.querySelector<HTMLElement>('.chord-sheet');
      if (sheet) sheet.scrollLeft = pending.score.horizontal ?? 0;
      animate(pending.score.node, songChangeFrames(direction, 14, true), 170);
    }
    animate(scoreFace, songChangeFrames(direction, 14), 275);
    const video = root.current?.querySelector<HTMLElement>('.lyrics-video');
    const newPoster = video?.style.getPropertyValue('--lyrics-motion-poster');
    if (pending.poster && visible(video) && newPoster && pending.poster.url !== newPoster &&
      sameFrame(pending.poster.bounds, video.getBoundingClientRect())) {
      const tile = pending.poster.node;
      position(tile, pending.poster.bounds, overlayBounds);
      overlay.appendChild(tile);
      copies.push(tile);
      animate(tile, [{ opacity: 1 }, { opacity: 0 }], 215);
    }
    const remove = () => {
      animations.forEach(item => item.cancel());
      copies.forEach(copy => copy.remove());
      delete liveTitle.dataset['songChanging'];
      delete liveScore.dataset['songChanging'];
    };
    const pass = { animations, remove };
    active.current = pass;
    void Promise.allSettled(animations.map(item => item.finished)).then(() => {
      if (active.current === pass) clearActive();
    });
  }, [enabled, songIndex, layer, root, score, title]);

  return (index: number, direction: number) => {
    clearActive();
    queued.current = null;
    const panel = root.current, liveTitle = title.current, liveScore = score.current;
    if (!enabled || !direction || !panel || panel.hasAttribute('data-lyrics-transitioning') ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      !visible(liveTitle) || !visible(liveScore) || typeof liveTitle.animate !== 'function') return;
    const oldTitle = liveTitle.firstElementChild as HTMLElement | null;
    const snapshot: Prepared = { index, direction };
    if (oldTitle) snapshot.title = visualSongCopy(oldTitle);
    // The asynchronous drum/PDF surface stays live rather than being copied.
    if (!liveScore.querySelector('iframe, object, embed, canvas, video, .drum-sheet')) {
      snapshot.score = { bounds: liveScore.getBoundingClientRect(), node: visualSongCopy(liveScore),
        scroll: liveScore.scrollTop, horizontal: liveScore.querySelector<HTMLElement>('.chord-sheet')?.scrollLeft ?? 0 };
    }
    const video = panel.querySelector<HTMLElement>('.lyrics-video');
    const background = video?.style.getPropertyValue('--lyrics-motion-poster');
    if (visible(video) && background) {
      const photo = document.createElement('div');
      photo.className = 'song-change-poster';
      photo.style.backgroundImage = background;
      photo.style.borderRadius = getComputedStyle(video).borderRadius;
      snapshot.poster = { bounds: video.getBoundingClientRect(), node: photo, scroll: 0, url: background };
    }
    queued.current = snapshot;
  };
}
