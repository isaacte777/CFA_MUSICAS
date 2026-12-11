import { supabase } from '@/integrations/supabase/client';
import { parseSongsterrJson, type NormalizedScore } from '@/lib/tab';
import { DRUM_PDF_BUCKET } from './drum-pdf';

const MAX_SONGSTERR_JSON_BYTES = 25 * 1024 * 1024;
const SONGSTERR_IMPORT_ENDPOINT = 'https://cfa-musicas.pages.dev/api/songsterr/import';

function parseCompleteScore(text: string): NormalizedScore {
  const score = parseSongsterrJson(text);
  if (score.metadataOnly) {
    throw new Error(
      'Este JSON solo contiene los metadatos de la canción. Descarga el archivo completo de Songsterr que incluye partsData.',
    );
  }
  if (!score.tracks.some(track => track.noteCount > 0)) {
    throw new Error('El JSON no contiene notas de tablatura para mostrar.');
  }
  return score;
}

function safeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'songsterr-tab.json';
}

async function uploadSongsterrTabText(
  text: string,
  fileName: string,
): Promise<{ url: string; score: NormalizedScore }> {
  if (!supabase) {
    throw new Error('Supabase Storage no está configurado; no se puede guardar la tablatura en línea.');
  }
  const file = new Blob([text], { type: 'application/json' });
  if (file.size > MAX_SONGSTERR_JSON_BYTES) {
    throw new Error('El archivo JSON supera el límite de 25 MB.');
  }

  const score = parseCompleteScore(text);
  const objectPath = `songsterr/${crypto.randomUUID()}-${safeFileName(fileName)}`;
  const { error } = await supabase.storage.from(DRUM_PDF_BUCKET).upload(objectPath, file, {
    contentType: 'application/json',
    upsert: false,
  });
  if (error) {
    throw new Error(
      `No se pudo subir la tablatura a Supabase Storage (${error.message}). El bucket público '${DRUM_PDF_BUCKET}' debe permitir archivos JSON.`,
    );
  }

  const { data } = supabase.storage.from(DRUM_PDF_BUCKET).getPublicUrl(objectPath);
  if (!data?.publicUrl) {
    throw new Error('El JSON se subió, pero no se pudo obtener su URL pública.');
  }
  return { url: data.publicUrl, score };
}

export async function uploadSongsterrTabJson(file: File): Promise<{ url: string; score: NormalizedScore }> {
  if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
    throw new Error('Selecciona el archivo JSON completo de Songsterr (.json).');
  }
  if (file.size > MAX_SONGSTERR_JSON_BYTES) {
    throw new Error('El archivo JSON supera el límite de 25 MB.');
  }
  return uploadSongsterrTabText(await file.text(), file.name);
}

export async function importSongsterrTabFromUrl(rawUrl: string): Promise<{ url: string; score: NormalizedScore }> {
  if (!supabase) {
    throw new Error('Supabase no está configurado; no se puede importar la tablatura en línea.');
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(`No se pudo verificar la sesión (${error.message}).`);
  if (!data.session) throw new Error('Inicia sesión como administrador para importar una canción de Songsterr.');

  const apiKey = import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'];
  if (!apiKey) throw new Error('Falta configurar la clave pública de Supabase para importar la canción.');

  const response = await fetch(SONGSTERR_IMPORT_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      'Content-Type': 'application/json',
      apikey: apiKey,
    },
    body: JSON.stringify({ url: rawUrl.trim() }),
  });
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_SONGSTERR_JSON_BYTES) {
    throw new Error('El paquete multipista supera el límite de 25 MB.');
  }
  const text = await response.text();
  if (new Blob([text]).size > MAX_SONGSTERR_JSON_BYTES) {
    throw new Error('El paquete multipista supera el límite de 25 MB.');
  }
  if (!response.ok) {
    let message = `No se pudo importar la canción (HTTP ${response.status}).`;
    try {
      const body: unknown = JSON.parse(text);
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
        message = body.error;
      }
    } catch {
      if (text.trim()) message = text.slice(0, 300);
    }
    throw new Error(message);
  }
  return uploadSongsterrTabText(text, 'songsterr-import.json');
}

export async function fetchSongsterrTabScore(rawUrl: string, signal?: AbortSignal): Promise<NormalizedScore> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('El enlace de la tablatura no es válido.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('El enlace de la tablatura debe usar HTTPS.');
  }

  const response = await fetch(url, signal ? { signal } : {});
  if (!response.ok) {
    throw new Error(`No se pudo cargar el archivo de tablatura (HTTP ${response.status}).`);
  }
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_SONGSTERR_JSON_BYTES) {
    throw new Error('El archivo JSON supera el límite de 25 MB.');
  }
  const text = await response.text();
  if (new Blob([text]).size > MAX_SONGSTERR_JSON_BYTES) {
    throw new Error('El archivo JSON supera el límite de 25 MB.');
  }
  return parseCompleteScore(text);
}
