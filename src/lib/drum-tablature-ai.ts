import { buildDrumLyricsView, splitSongLyricsAndDrumTab } from '@/lib/drum-tablature';

export const DRUM_TAB_ASSISTANT_URL = 'https://cfa-musicas-ai.aortegaalbares.workers.dev/chat';
const MAX_AI_MESSAGE_LENGTH = 2800;
const MAX_AI_REQUEST_BYTES = 5500;

export type SuggestDrumTabInput = {
  name: string;
  source?: string;
  note?: string;
  lyrics?: string;
};

/** Strips optional Markdown code fences or [[BATERIA]] tags returned by the AI. */
export function cleanSuggestedDrumTab(rawReply: string): string {
  let text = rawReply.replace(/\r\n?/g, '\n').trim();
  const fenced = /```(?:[a-z0-9_-]*)\n([\s\S]*?)```/i.exec(text);
  if (fenced?.[1]) {
    text = fenced[1].trim();
  }
  const { drumTab, chordLyrics } = splitSongLyricsAndDrumTab(text);
  return (drumTab || chordLyrics).replace(/^\n+|\n+$/g, '');
}

function buildLyricsOutline(rawLyrics: string): string {
  const { chordLyrics } = splitSongLyricsAndDrumTab(rawLyrics);
  if (!chordLyrics.trim()) return '';
  const view = buildDrumLyricsView(chordLyrics, '');
  const lines: string[] = [];
  for (const block of view.blocks) {
    if (block.kind === 'heading') lines.push(block.text);
    else if (block.kind === 'lyric' && !/^\s*(?:Tono|Tonalidad|Key)\s*[:=]/i.test(block.text)) {
      lines.push(block.text);
    }
  }
  return lines.join('\n').slice(0, 1400).trim();
}

export function buildDrumTabPrompt(input: SuggestDrumTabInput): string {
  const title = input.name.trim();
  const artist = input.source?.trim();
  const note = input.note?.trim();
  const outline = buildLyricsOutline(input.lyrics ?? '');

  const header = [
    `Canción: ${title}`,
    artist ? `Artista / Fuente: ${artist}` : '',
    note ? `Tonalidad / Nota: ${note}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const instructions = [
    'Eres un baterista y director musical de alabanza.',
    'Genera una guía de batería ordenada que muestre la partitura de cada sección Y exactamente dónde cae cada golpe, redoble o cambio sobre la letra (igual que un cifrado de acordes).',
    'Para cada sección (INTRO, VERSO 1, CORO, PUENTE, FINAL): 1) escribe el compás en su línea (4/4, 3/4 o 6/8) seguido de un patrón completo de 16 pasos (o 12 para 6/8 o 3/4) con CC |...|, HH |...|, RC |...|, SD |...|, BD |...| (evita compases casi vacíos).',
    '2) Si hay letra debajo de esa sección, incluye las líneas de la letra marcando entre corchetes justo antes de la palabra/sílaba exacta dónde entra un golpe o cambio, por ejemplo: [Crash]Fue por amor / Que te entre[Redoble]gaste / [Ride]Contigo estoy crucificado.',
    'Responde ÚNICAMENTE con la guía ordenada (secciones, compases y letra con marcas entre corchetes), sin explicaciones, sin saludo ni bloques ```.',
  ].join(' ');

  let prompt = `${instructions}\n\n${header}${outline ? `\n\nEstructura y letra:\n${outline}` : ''}`;
  if (prompt.length > MAX_AI_MESSAGE_LENGTH) {
    prompt = prompt.slice(0, MAX_AI_MESSAGE_LENGTH);
  }
  while (new TextEncoder().encode(JSON.stringify({ message: prompt })).byteLength > MAX_AI_REQUEST_BYTES && prompt.length > 200) {
    prompt = prompt.slice(0, prompt.length - 100);
  }
  return prompt;
}

export async function suggestDrumTab(input: SuggestDrumTabInput): Promise<string> {
  if (!input.name.trim()) {
    throw new Error('Escribe primero el nombre de la canción para sugerir la tablatura.');
  }

  const prompt = buildDrumTabPrompt(input);
  const body = JSON.stringify({ message: prompt });

  const response = await fetch(DRUM_TAB_ASSISTANT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });

  let payload: { reply?: unknown; error?: unknown };
  try {
    payload = (await response.json()) as { reply?: unknown; error?: unknown };
  } catch {
    throw new Error('El asistente devolvió una respuesta inválida.');
  }

  if (!response.ok) {
    throw new Error(typeof payload.error === 'string' ? payload.error : 'No se pudo generar la tablatura.');
  }

  if (typeof payload.reply !== 'string' || !payload.reply.trim()) {
    throw new Error('El asistente no devolvió ninguna tablatura.');
  }

  return cleanSuggestedDrumTab(payload.reply);
}
