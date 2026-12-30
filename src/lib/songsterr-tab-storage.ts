import { supabase } from '@/integrations/supabase/client';
import { parseSongsterrJson, type NormalizedScore } from '@/lib/tab';
import { DRUM_PDF_BUCKET, privateDrumObjectPath, downloadPrivateDrumObject } from './drum-pdf';

const MAX_SONGSTERR_JSON_BYTES = 25 * 1024 * 1024;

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

export async function uploadSongsterrTabJsonText(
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
      `No se pudo subir la tablatura a Supabase Storage (${error.message}). El bucket privado '${DRUM_PDF_BUCKET}' debe permitir archivos JSON.`,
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
  return uploadSongsterrTabJsonText(await file.text(), file.name);
}

export async function importSongsterrTabFromClipboard(): Promise<{ url: string; score: NormalizedScore }> {
  if (!navigator.clipboard?.readText) {
    throw new Error('Este navegador no permite leer el portapapeles. Usa la opción de subir el archivo JSON.');
  }
  let text: string;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    throw new Error('No se pudo leer el portapapeles. Permite el acceso o sube el archivo JSON descargado.');
  }
  if (!text.trim()) {
    throw new Error(
      'El portapapeles está vacío. Abrir Songsterr no importa las pistas: ejecuta allí el script y espera el aviso «JSON copiado».',
    );
  }
  try {
    JSON.parse(text);
  } catch {
    throw new Error(
      'El portapapeles todavía tiene el script, no las pistas. Ejecútalo en la consola de Songsterr y espera el aviso «JSON copiado».',
    );
  }
  return uploadSongsterrTabJsonText(text, 'songsterr-browser-import.json');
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

  const privatePath=privateDrumObjectPath(url.href);
  if(privatePath) {
    const blob=await downloadPrivateDrumObject(privatePath);
    if(signal?.aborted) throw new DOMException('Aborted','AbortError');
    if(blob.size>MAX_SONGSTERR_JSON_BYTES) throw new Error('El archivo JSON supera el límite de 25 MB.');
    return parseCompleteScore(await blob.text());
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
