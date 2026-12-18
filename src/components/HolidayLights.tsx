import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import './holiday-lights.css';

const OVERLAP = 8;
const BULB_SHAPE = 'M-2.1 .1Q-3.6 2.5 -2.5 4.8Q-1.25 7 0 7.7Q1.25 7 2.5 4.8Q3.6 2.5 2.1 .1Z';

function scatter(index: number, salt: number) {
  const value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function layout(width: number, height: number) {
  const count = Math.max(3, Math.min(24, Math.round(width / (width < 650 ? 60 : 87))));
  const gap = width / count;
  const bulbs = Array.from({ length: count }, (_, i) => {
    const x = (i + .19 + scatter(i, 2) * .62) * gap;
    const y = 5 + scatter(i, 3) ** 1.22 * (height - 14);
    const angle = (scatter(i, 5) - .5) * 35;
    const period = 3.6 + scatter(i, 8) * 1.8;
    const phase = (i % 2 === 0 ? .29 : .83) + (scatter(i, 11) - .5) * .22;
    return { x, y, angle, period, phase, offset: (scatter(i, 7) - .5) * 9 };
  });
  const wire = bulbs.map((_, i) => `Q${(i + .5) * gap} ${5 + scatter(i, 9) * 10} ${(i + 1) * gap} 2`).join(' ');
  return { bulbs, wire: `M0 2 ${wire}` };
}

export function HolidayLights() {
  const element = useRef<HTMLSpanElement>(null);
  const glowId = `cfa-holiday-halo-${useId().replace(/[^\w-]/g, '')}`;
  const [twinkle, setTwinkle] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const strip = element.current;
    if (!strip) return;
    const resize = () => {
      const width = strip.clientWidth;
      const height = strip.clientHeight + OVERLAP;
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    resize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(resize);
      observer.observe(strip);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', resize, { passive: true });
    return () => window.removeEventListener('resize', resize);
  }, []);

  useEffect(() => {
    // Paint the stable header and decoration first, before compositing the glow.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setTwinkle(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  const { width, height } = size;
  const geometry = width > 0 && height > OVERLAP ? layout(width, height) : null;

  return (
    <div className="cfa-holiday-anchor" aria-hidden="true">
    <span ref={element} className="cfa-holiday-lights" data-twinkle={twinkle || undefined} aria-hidden="true">
      {geometry && <svg viewBox={`0 ${OVERLAP} ${width} ${height - OVERLAP}`} overflow="hidden" focusable="false">
        <defs>
          <radialGradient id={glowId}>
            <stop offset="0" stopColor="#95B4BA" stopOpacity=".8" />
            <stop offset=".42" stopColor="#95B4BA" stopOpacity=".36" />
            <stop offset="1" stopColor="#95B4BA" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path d={geometry.wire} fill="none" stroke="#435558" strokeOpacity=".52" strokeWidth=".9" />
        {geometry.bulbs.map(({ x, y, angle, period, phase, offset }, i) =>
          <g key={i} className="cfa-holiday-bulb">
            <path d={`M${x + offset} 2 Q${x - 1} ${y - 4} ${x} ${y}`}
              fill="none" stroke="#53686C" strokeOpacity=".8" strokeWidth="1" />
            <g transform={`translate(${x} ${y}) rotate(${angle})`}>
              <path d={BULB_SHAPE} fill="#4A5C60" stroke="#485B60" strokeWidth=".35" />
              <g className="cfa-holiday-shine" style={{
                '--bulb-period': `${period}s`, '--bulb-delay': `${-period * phase}s`,
              } as CSSProperties}>
                <circle cy="3.5" r="9.4" fill={`url(#${glowId})`} />
                <path d={BULB_SHAPE} fill="#95B4BA" />
                <ellipse cx="-.6" cy="3" rx=".8" ry="1.6" fill="#CFDEE1" />
              </g>
              <rect x="-1.65" y="-1.6" width="3.3" height="2.2" rx=".48" fill="#607479" />
            </g>
          </g>
        )}
      </svg>}
    </span>
    </div>
  );
}
