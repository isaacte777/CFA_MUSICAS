import { useEffect, useId, useRef } from 'react';
import { cfaLogoUrl } from '@/lib/brand';

export function AdminAccessBrand() {
  const id = `cfa-access-${useId().replace(/[^\w-]/g, '')}`;
  const staff = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const drawing = staff.current;
    if (!drawing?.pauseAnimations || !drawing.unpauseAnimations || !window.matchMedia) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const moving = !document.hidden && !reduced.matches;
      drawing.toggleAttribute('data-moving', moving);
      if (moving) drawing.unpauseAnimations();
      else drawing.pauseAnimations();
    };
    sync();
    reduced.addEventListener?.('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      reduced.removeEventListener?.('change', sync);
      document.removeEventListener('visibilitychange', sync);
      drawing.removeAttribute('data-moving');
      drawing.pauseAnimations();
    };
  }, []);

  return <aside className="admin-access-brand">
    <svg className="admin-brand-filters" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id={`${id}-cutout`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -.2126 -.7152 -.0722 0 1" result="knockout" />
          <feComposite in="knockout" in2="SourceAlpha" operator="in" result="bounded" />
          <feComponentTransfer in="bounded"><feFuncA type="linear" slope="1.06" intercept="-.045" /></feComponentTransfer>
        </filter>
      </defs>
    </svg>
    <img className="admin-brand-logo" src={cfaLogoUrl} alt="CFA Artes" width={82} height={82}
      style={{ filter: `url("#${id}-cutout")` }} />
    <div className="admin-brand-desktop" aria-hidden="true">
      <span>CFA ARTES</span><strong>Adoración<br />y arte.</strong><p>El espacio del equipo de música.</p>
    </div>
    <div className="admin-brand-mobile" aria-hidden="true">
      <strong>CFA ARTES</strong><span>Adoración y Arte</span>
    </div>
    <svg ref={staff} className="admin-brand-staff" aria-hidden="true" focusable="false" viewBox="0 0 230 113" preserveAspectRatio="none" fill="none">
      <defs>
        <linearGradient id={`${id}-ink`}><stop stopColor="var(--blue)" stopOpacity=".07" /><stop offset=".7" stopColor="var(--blue)" stopOpacity=".42" /><stop offset="1" stopColor="var(--blue)" stopOpacity=".11" /></linearGradient>
        <radialGradient id={`${id}-halo`}><stop stopColor="var(--blue)" stopOpacity=".42" /><stop offset="1" stopColor="var(--blue)" stopOpacity="0" /></radialGradient>
        <path id={`${id}-upper`} d="M0 89C48 89 63 33 108 33s53 46 122 18" />
        <path id={`${id}-lower`} d="M0 107C56 107 75 51 116 51s43 46 114 18" />
      </defs>
      <g className="admin-staff-breathe">
        <path d="M0 80C44 80 57 24 104 24s58 46 126 18M0 89C48 89 63 33 108 33s53 46 122 18M0 98C52 98 69 42 112 42s48 46 118 18M0 107C56 107 75 51 116 51s43 46 114 18"
          stroke={`url(#${id}-ink)`} strokeWidth="1.4" />
        <g className="admin-staff-rest" fill="var(--blue)">
          <circle cx="116" cy="51" r="3.2" opacity=".8" /><circle cx="193" cy="79" r="2" opacity=".55" />
        </g>
        <g className="admin-staff-motion">
          <g><animateMotion begin="-4.2s" dur="12.8s" repeatCount="indefinite"><mpath href={`#${id}-lower`} /></animateMotion>
            <g className="admin-staff-signal one"><circle r="10" fill={`url(#${id}-halo)`} /><circle r="2.8" fill="#b1cace" /></g>
          </g>
          <g><animateMotion begin="-7.5s" dur="17.6s" repeatCount="indefinite"><mpath href={`#${id}-upper`} /></animateMotion>
            <g className="admin-staff-signal two"><circle r="7.1" fill={`url(#${id}-halo)`} /><circle r="1.7" fill="var(--blue)" /></g>
          </g>
        </g>
      </g>
    </svg>
  </aside>;
}
