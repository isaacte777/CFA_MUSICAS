// Formato corto de técnicas para la rejilla de tablatura.

import type { NormalizedNote, NoteSlide } from "@/lib/tab";

const FRACTIONS: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };

export function formatBend(semitones: number): string {
  const rounded = Math.round(semitones * 4) / 4;
  const whole = Math.trunc(rounded);
  const fraction = FRACTIONS[String(rounded - whole)] ?? "";
  if (whole === 0) return fraction;
  return `${whole}${fraction}`;
}

export function slideGlyph(slide: NoteSlide): string {
  switch (slide) {
    case "upwards":
      return "↗";
    case "downwards":
      return "↘";
    case "shift":
      return "⟩";
    case "legato":
      return "⌒";
    default:
      return "~";
  }
}

export function noteTitle(note: NormalizedNote): string {
  const parts: string[] = [];
  parts.push(note.noteName ?? (note.dead ? "nota muerta" : "nota"));
  if (note.frequency !== null) parts.push(`${note.frequency.toFixed(1)} Hz`);
  if (note.dead) parts.push("apagada");
  if (note.tie) parts.push("ligadura");
  if (note.legato) parts.push("hammer-on / pull-off");
  if (note.slide) parts.push(`slide ${note.slide}`);
  if (note.bend) parts.push(`bend ${formatBend(note.bend.semitones)}`);
  return parts.join(" · ");
}

export function cleanTrackName(name: string): string {
  return name
    .replace(/\s*\(retranscribed\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
