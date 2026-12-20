import type { ReactNode } from 'react';
import { rosterFold, rosterFunctionKind } from '@/lib/roster-functions';

export function rosterFunctionGlyph(label: string) {
  const name = rosterFold(label);
  if (rosterFunctionKind(label) === 'voice') return 'voice';
  if (/\b(bajo|bass)\b/.test(name)) return 'bass';
  if (/\b(teclados?|pianos?|sintetizador(?:es)?|keyboard|organo)\b/.test(name)) return 'keyboard';
  if (/\b(cajon|cajones)\b/.test(name)) return 'cajon';
  if (/\b(bateria|drum(?:s|set)?)\b/.test(name)) return 'drums';
  if (/\b(electro\s*acustica|electro\s*acustico|electro\s*acusticas)\b/.test(name)) return 'electroacoustic';
  if (/\b(electric[ao]s?|electric|les paul|stratocaster)\b/.test(name)) return 'electric';
  if (/\b(guitarras?|acustic[ao]s?|criolla)\b/.test(name)) return 'acoustic';
  if (/\b(percusion|conga|congas|bongo|bongos|djembe|tambores?)\b/.test(name)) return 'percussion';
  if (/\b(sonido|audio)\b/.test(name)) return 'audio';
  if (/\b(multimedia|proyeccion|video|streaming|transmision)\b/.test(name)) return 'screen';
  if (/\b(redes)\b/.test(name)) return 'network';
  if (rosterFunctionKind(label) === 'tech') return 'audio';
  return 'other';
}

const acousticBody = 'M11.4 8.1a3.6 3.6 0 0 0-3.8 1.2c-1 1.2-.8 2.4-1.8 3.4-.6.6-1.8.6-2.7 1.6-1.9 1.9-1.7 4.5.2 6.4 1.8 1.8 4.5 2.1 6.4.2 1-1 1-2.1 1.7-2.8 1-1 2.2-.8 3.4-1.8a3.6 3.6 0 0 0 1.2-3.8';
const guitarNeck = 'M11.4 8.1 17 2.5 21.6 2l-.4 4.4-5.4 5.8';
const glyphs: Record<ReturnType<typeof rosterFunctionGlyph>, ReactNode> = {
  voice: <><rect x="9" y="2.5" width="6" height="12" rx="3" /><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3.5m-3 0h6" /></>,
  bass: <><path d="M10.2 10.2 17 3.5l.6-1.7 4.6-.2-.2 4.5-1.7.6-7.1 7.1c-.8.8-.1 2.2-1.3 3.6l-2.1 2.1c-2 2-4.8 1.9-6.6.1-1.8-1.8-1.8-4.5.2-6.5l1.3-1.3c1.8-1.7 4.4.1 5.5-1.6Z" /><path d="m6.5 17.8 5.5-5.5m-6 2.2 3.5 3.5m9.8-13.8.1-.1" /></>,
  keyboard: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M7 13v6m5-6v6m5-6v6" /><path d="M6 5h2v8H6zm5 0h2v8h-2zm5 0h2v8h-2z" fill="currentColor" stroke="none" /></>,
  drums: <><ellipse cx="12" cy="10" rx="9" ry="3.5" /><path d="M3 10v7c0 2 4 3.5 9 3.5s9-1.5 9-3.5v-7M7 13v6.5m5-6v7m5-7.5v6.5m-4-13 5.5-4m-8 3.5L6 2.5" /></>,
  cajon: <><path d="m5 5 9-2.5L20 5v14l-6 2.5L5 20zm9-2.5V21M5 5l9 2.3L20 5" /><path d="M8.4 11.5h2.2m-2.2 5h2.2" /></>,
  acoustic: <><path d={acousticBody + ' ' + guitarNeck} /><circle cx="11.2" cy="13" r="2" /><path d="m5.8 16.6 2.2 2.2" /></>,
  electroacoustic: <><path d={acousticBody + ' ' + guitarNeck} /><circle cx="11.2" cy="13" r="1.7" /><path d="m5.8 16.6 2.2 2.2M6.3 22c1.5.4 4.1.4 6.5-.1 1.6-.4 2.5-1.3 3.5-1.3h2.4m0-1.1v2.2h2.1" /></>,
  electric: <><path d="m10 8 3 1 5.3-5.3 2-.8L22 4.7l-.9 2-5.2 5.2.5 3.1-2.7-1.1-5.9 6.2-5.4-1.3L2 13.7l5.6-5.6 2.4 3.4V8Z" /><path d="m6 16.3 2 2.1m.7-4.6 1.9 1.9" /></>,
  percussion: <><ellipse cx="12" cy="5.5" rx="6.2" ry="2.7" /><path d="m5.8 5.5 3 14c.3 1.2 1.5 2 3.2 2s2.9-.8 3.2-2l3-14M7 10.5h10m-8.5 7h7m-5.8-9.8 1 11m3.6-11-1 11" /></>,
  audio: <><path d="M5 3v6m0 4v8M12 3v11m0 4v3M19 3v3m0 4v11" /><circle cx="5" cy="11" r="2" /><circle cx="12" cy="16" r="2" /><circle cx="19" cy="8" r="2" /></>,
  screen: <><rect x="2.5" y="4" width="19" height="13" rx="2" /><path d="M8 21h8m-4-4v4m-2-13 5 2.5-5 2.5Z" /></>,
  network: <><circle cx="12" cy="5" r="3" /><circle cx="5" cy="18.5" r="3" /><circle cx="19" cy="18.5" r="3" /><path d="m10.5 7.6-4 8.2m7-8.2 4 8.2M8 18.5h8" /></>,
  other: <><path d="M3 4h8l10 10-7 7L3 10Z" /><circle cx="7.5" cy="7.5" r="1" /></>,
};

export function RosterFunctionIcon({ label }: { label: string }) {
  const glyph = rosterFunctionGlyph(label);
  return <svg data-roster-glyph={glyph} aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    {glyphs[glyph]}
  </svg>;
}
