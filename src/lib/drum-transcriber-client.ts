import { splitSongLyricsAndDrumTab } from '@/lib/drum-tablature';

const SERVER_URL_STORAGE_KEY = 'cfa-drum-transcriber-url-v1';

export type TranscribeAudioInput = {
  serverUrl: string;
  apiKey?: string;
  youtubeUrl?: string;
  file?: File | null;
  lyrics?: string;
  timeSignature?: '4/4' | '3/4' | '6/8' | '';
};

export type TranscribeAudioResult = {
  drumTab: string;
  bpm: number;
  timeSignature: string;
  barsAnalyzed: number;
};

export function defaultTranscriberUrl(): string {
  try {
    const saved = window.localStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (saved?.trim()) return saved.trim();
  } catch {
    // Ignore storage read issues in restricted browser contexts.
  }
  const envUrl = import.meta.env?.['VITE_DRUM_TRANSCRIBER_URL'];
  return typeof envUrl === 'string' ? envUrl.trim() : '';
}

export function saveTranscriberUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) window.localStorage.setItem(SERVER_URL_STORAGE_KEY, clean);
    else window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
  } catch {
    // Ignore storage write issues.
  }
}

export function normalizeTranscriberUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Ingresa la URL del servidor analizador de batería (por ejemplo tu Space de Hugging Face).');
  }
  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('La URL del servidor analizador no es válida.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    throw new Error(
      'Pegaste un enlace de YouTube en "URL del analizador". Aquí va la URL de tu servidor Python desplegado (ej. https://usuario-cfa-drums.hf.space); el enlace de YouTube va en el campo Link de la canción.',
    );
  }
  const isLoopback = host === 'localhost' || host === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
    throw new Error('El servidor analizador debe usar https:// (o http://localhost en pruebas locales).');
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

export async function transcribeAudioToDrumTab(input: TranscribeAudioInput): Promise<TranscribeAudioResult> {
  const baseUrl = normalizeTranscriberUrl(input.serverUrl);
  const cleanYoutube = (input.youtubeUrl ?? '').trim();
  const hasFile = Boolean(input.file);
  if (!hasFile && !cleanYoutube) {
    throw new Error('Ingresa un enlace de YouTube en el campo Link o selecciona un archivo MP3/WAV.');
  }

  saveTranscriberUrl(baseUrl);

  const form = new FormData();
  if (input.file) {
    form.append('file', input.file);
  } else {
    form.append('youtube_url', cleanYoutube);
  }
  const cleanLyrics = splitSongLyricsAndDrumTab(input.lyrics ?? '').chordLyrics.trim();
  if (cleanLyrics) form.append('lyrics', cleanLyrics.slice(0, 6000));
  if (input.timeSignature) form.append('time_signature', input.timeSignature);

  const headers: Record<string, string> = {};
  if (input.apiKey?.trim()) {
    headers['Authorization'] = `Bearer ${input.apiKey.trim()}`;
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}/transcribe`, {
      method: 'POST',
      headers,
      body: form,
    });
  } catch {
    throw new Error('No se pudo conectar con el servidor analizador. Verifica la URL o si el servicio está encendido.');
  }

  let payload: { detail?: unknown; error?: unknown; drumTab?: unknown; bpm?: unknown; timeSignature?: unknown; barsAnalyzed?: unknown };
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    throw new Error('El servidor analizador devolvió una respuesta inválida.');
  }

  if (!response.ok) {
    const detail = typeof payload.detail === 'string' ? payload.detail : typeof payload.error === 'string' ? payload.error : '';
    throw new Error(detail || `El analizador devolvió un error (${response.status}).`);
  }

  if (typeof payload.drumTab !== 'string' || !payload.drumTab.trim()) {
    throw new Error('El analizador no devolvió ninguna tablatura.');
  }

  return {
    drumTab: payload.drumTab.trim(),
    bpm: typeof payload.bpm === 'number' ? payload.bpm : 120,
    timeSignature: typeof payload.timeSignature === 'string' ? payload.timeSignature : '4/4',
    barsAnalyzed: typeof payload.barsAnalyzed === 'number' ? payload.barsAnalyzed : 0,
  };
}
