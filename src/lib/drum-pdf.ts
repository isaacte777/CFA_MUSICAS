import { supabase } from '@/integrations/supabase/client';

export const DRUM_PDF_BUCKET = 'drum-sheets';
const MAX_PDF_BYTES = 15 * 1024 * 1024;

export type DrumPdfLinks = {
  openUrl: string;
  embedUrl: string;
};

/** Validates a user-provided PDF URL and builds an embeddable URL (including Google Drive links). */
export function resolveDrumPdfLinks(rawUrl: string): DrumPdfLinks | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

  const host = parsed.hostname.toLowerCase();

  // Convert Google Drive sharing URLs into embeddable /preview URLs.
  if (host === 'drive.google.com') {
    const fileMatch = /\/file\/d\/([A-Za-z0-9_-]+)/.exec(parsed.pathname);
    const idParam = parsed.searchParams.get('id');
    const fileId = fileMatch?.[1] ?? (idParam && /^[A-Za-z0-9_-]+$/.test(idParam) ? idParam : null);
    if (fileId) {
      return {
        openUrl: `https://drive.google.com/file/d/${fileId}/view`,
        embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      };
    }
  }

  // Convert Dropbox shared PDF links to raw inline rendering when possible.
  if (host.endsWith('dropbox.com')) {
    const embed = new URL(parsed.href);
    embed.searchParams.delete('dl');
    embed.searchParams.set('raw', '1');
    return { openUrl: parsed.href, embedUrl: embed.href };
  }

  return { openUrl: parsed.href, embedUrl: parsed.href };
}

/** Uploads a PDF drum sheet directly to the private Supabase Storage bucket `drum-sheets`. */
export async function uploadDrumPdfToStorage(file: File): Promise<string> {
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    throw new Error('Selecciona un archivo en formato PDF (.pdf).');
  }
  if (file.size > MAX_PDF_BYTES) {
    throw new Error('El archivo PDF supera el límite de 15 MB.');
  }
  if (!supabase) {
    throw new Error(
      'Supabase Storage no está configurado aquí. Pega el enlace del PDF (Google Drive o referencia del archivo) en el campo de enlace.',
    );
  }

  const safeName = file.name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'partitura-bateria.pdf';
  const objectPath = `${Date.now()}-${safeName}`;

  const { error } = await supabase.storage.from(DRUM_PDF_BUCKET).upload(objectPath, file, {
    contentType: 'application/pdf',
    upsert: false,
  });

  if (error) {
    throw new Error(
      `No se pudo subir al bucket '${DRUM_PDF_BUCKET}' (${error.message}). Crea el bucket privado '${DRUM_PDF_BUCKET}' en Supabase Storage o pega directamente el enlace del PDF desde Google Drive.`,
    );
  }

  const { data } = supabase.storage.from(DRUM_PDF_BUCKET).getPublicUrl(objectPath);
  if (!data?.publicUrl) {
    throw new Error('El archivo se subió, pero no se pudo obtener su referencia del archivo.');
  }
  return data.publicUrl;
}

/** Historical public URLs are stable stored object references, not public access. */
export function privateDrumObjectPath(rawUrl:string):string|null {
  try {
    const url=new URL(rawUrl);
    const configured=import.meta.env.VITE_SUPABASE_URL;
    if (url.hostname !== 'wsdsbvenudpgfibgyteb.supabase.co' && (!configured || url.origin!==new URL(configured).origin)) return null;
    const prefix='/storage/v1/object/public/drum-sheets/';
    if(!url.pathname.startsWith(prefix)) return null;
    const path=decodeURIComponent(url.pathname.slice(prefix.length));
    return path && !path.split('/').some(p=>p==='..'||p==='.') ? path : null;
  } catch {return null;}
}
export async function downloadPrivateDrumObject(path:string):Promise<Blob> {
  const {data,error}=await supabase.storage.from(DRUM_PDF_BUCKET).download(path);
  if(error||!data) throw new Error('No se pudo abrir el archivo privado. Verificá tu sesión.');
  return data;
}
