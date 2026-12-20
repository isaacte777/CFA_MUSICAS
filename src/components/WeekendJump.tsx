import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DAYS, MONTHS, parseDate } from '@/lib/cfa-data';
import './weekend-jump.css';

export function WeekendJump({ date }: { date: string }) {
  const id = `year-day-${date}`;
  const [direction, setDirection] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    const target = document.getElementById(id);
    if (!target) return;
    const header = document.querySelector('.cfa-holiday-header-shell, .app-header');
    const dock = document.querySelector('.section-dock');
    let observer: IntersectionObserver;

    const observe = () => {
      observer?.disconnect();
      const top = header && getComputedStyle(header).position === 'sticky' ? header.clientHeight : 0;
      const bottom = dock && getComputedStyle(dock).position === 'fixed'
        ? Math.max(0, window.innerHeight - dock.getBoundingClientRect().top) : 0;
      observer = new IntersectionObserver(([entry]) => {
        if (!entry) return;
        setDirection(entry.intersectionRatio >= 0.98 ? null : entry.boundingClientRect.top < top ? 'up' : 'down');
      }, { rootMargin: `-${top}px 0px -${bottom}px 0px`, threshold: 0.98 });
      observer.observe(target);
    };

    observe();
    const resize = new ResizeObserver(observe);
    if (header) resize.observe(header);
    if (dock) resize.observe(dock);
    window.addEventListener('resize', observe);
    // An instant jump (Home/End) can skip the target without crossing an observer threshold.
    window.addEventListener('scrollend', observe);
    return () => {
      window.removeEventListener('resize', observe);
      window.removeEventListener('scrollend', observe);
      resize.disconnect();
      observer.disconnect();
    };
  }, [id]);

  if (!direction) return null;
  const day = parseDate(date);
  const weekday = DAYS[day.getDay()];
  const month = MONTHS[day.getMonth()]!.toLowerCase();
  const Arrow = direction === 'down' ? ArrowDown : ArrowUp;

  function jump() {
    const target = document.getElementById(id);
    if (!target) return;
    target.focus({ preventScroll: true });
    // Native scrolling follows the display refresh rate and respects manual interruption.
    target.scrollIntoView({
      block: 'center',
      inline: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <button type="button" className="weekend-jump" aria-controls={id} onClick={jump}
      aria-label={`Ir al ${weekday?.toLowerCase()} ${day.getDate()} de ${month}`}>
      <Arrow aria-hidden="true" size={20} />
      <span>{weekday} {day.getDate()} <span className="jump-month">de {month}</span>
        <span className="jump-short">{month.slice(0, 3)}</span>
      </span>
    </button>
  );
}
