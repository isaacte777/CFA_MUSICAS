import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import logo from '@/assets/intro-aa.svg';
import brush from '@/assets/intro-brush.webp';
import './first-visit-intro.css';

const seenKey = 'cfa-artes:entrada-aa';
const duration = 2700;

function rememberIntro() {
  try {
    localStorage.setItem(seenKey, '1');
  } catch {
    try { sessionStorage.setItem(seenKey, '1'); } catch { /* Storage is optional. */ }
  }
}

// Stroke start, end, width and points in the original 88 × 75 logo coordinates.
const strokes = [
  [170, 660, 7, '3,70 9,69 13,66 19,53 29,28 38,6 40,6'],
  [560, 830, 8, '38,5 42,15 47,30 50,35'],
  [480, 830, 5, '24,47 33,47 40,47'],
  [580, 990, 16, '42,66 46,48 54,30 65,6'],
  [910, 1220, 14, '65,6 69,17 73,33 77,47 83,66'],
  [840, 1160, 9, '39,48 52,43 65,41 79,39'],
  [730, 1150, 12, '55,52 59,63 65,69 74,71'],
  [570, 810, 5, '17,66 19,70 26,71'],
] as const;

// Hold the welcome dialogs until the calendar has been revealed.
export function FirstVisitIntro({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<'checking' | 'loading' | 'playing' | 'done'>('checking');
  const loaded = useRef(0);
  function finish() { setPhase('done'); }
  function skip() {
    rememberIntro();
    finish();
  }

  useLayoutEffect(() => {
    const home = import.meta.env.BASE_URL.replace(/\/$/, '');
    const path = window.location.pathname.replace(/\/(index\.html)?$/, '');
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (path !== home || motion?.matches) return finish();
    try {
      if (localStorage.getItem(seenKey)) return finish();
    } catch { /* Try the session if persistent storage is unavailable. */ }
    try { if (sessionStorage.getItem(seenKey)) return finish(); } catch { /* Storage is optional. */ }
    setPhase('loading');
  }, []);

  useEffect(() => {
    if (phase === 'checking' || phase === 'done') return;
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') skip();
    };
    const timer = window.setTimeout(finish, phase === 'loading' ? 2500 : duration);
    if (phase === 'playing') rememberIntro();
    motion?.addEventListener?.('change', finish);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pagehide', finish);
    return () => {
      window.clearTimeout(timer);
      motion?.removeEventListener?.('change', finish);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', finish);
    };
  }, [phase]);

  if (phase === 'done') return children;
  if (phase === 'checking') return null;
  function ready() {
    if (++loaded.current === 2) setPhase('playing');
  }
  return (
    <div className="cfa-intro" data-playing={phase === 'playing'} aria-hidden="true" onClick={skip}>
      <svg viewBox="0 0 184 117" focusable="false">
        <defs>
          <mask id="cfa-intro-ink" maskUnits="userSpaceOnUse" x="48" y="21" width="88" height="75">
            <g transform="translate(48 21)" fill="none" stroke="white" strokeLinecap="round" strokeLinejoin="round">
              {strokes.map(([start, end, width, points]) => (
                <polyline key={points} points={points} pathLength="1" strokeDasharray="1" strokeWidth={width}
                  style={{ animationDelay: start + 'ms', animationDuration: (end - start) + 'ms' }} />
              ))}
            </g>
            <rect x="48" y="21" width="88" height="75" fill="white" />
          </mask>
        </defs>
        <image className="cfa-intro-brush" href={brush} width="184" height="117" onLoad={ready} onError={finish} />
        <image href={logo} x="48" y="21" width="88" height="75" mask="url(#cfa-intro-ink)" onLoad={ready} onError={finish} />
      </svg>
    </div>
  );
}
