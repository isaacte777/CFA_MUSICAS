import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Exporta un elemento de la planilla (`.cfa-sheet`) tal como se ve en la página
 * web, a imagen (PNG) y PDF.
 *
 * html2canvas no parsea colores oklch (usado por el tema) y emite el error
 * "Attempting to parse an unsupported color function oklch", dejando el
 * resultado plano. Para evitarlo, antes de capturar se reescribe el clon del
 * documento convirtiendo TODOS los colores oklch (reglas de stylesheet y
 * estilos inline) a rgb.
 */

// ── Conversión oklch → sRGB ──────────────────────────────────────────────────
function clamp(v: number, min = 0, max = 1) { return Math.min(max, Math.max(min, v)); }

function oklchToRgb(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.2914855480 * b;
  const l3 = l_ ** 3, m3 = m_ ** 3, s3 = s_ ** 3;
  let r = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  let g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  let bl = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;
  r = clamp(r) ** (1 / 2.4); r = r <= 0.0031308 ? 12.92 * clamp(r) : 1.055 * r - 0.055;
  g = clamp(g) ** (1 / 2.4); g = g <= 0.0031308 ? 12.92 * clamp(g) : 1.055 * g - 0.055;
  bl = clamp(bl) ** (1 / 2.4); bl = bl <= 0.0031308 ? 12.92 * clamp(bl) : 1.055 * bl - 0.055;
  return [Math.round(r * 255), Math.round(g * 255), Math.round(bl * 255)];
}

/** Reemplaza cada `oklch(l c h[ / a])` por su equivalente rgb/rgba. */
function replaceOklch(input: string): string {
  return input.replace(
    /oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)(?:\s*\/\s*([0-9.]+))?\s*\)/gi,
    (_m, l: string, c: string, h: string, a?: string) => {
      const [r, g, b] = oklchToRgb(parseFloat(l), parseFloat(c), parseFloat(h));
      return a !== undefined ? `rgba(${r}, ${g}, ${b}, ${a})` : `rgb(${r}, ${g}, ${b})`;
    },
  );
}

/** Reescribe una lista/colección de reglas CSS reemplazando oklch por rgb. */
function rewriteRules(rules: CSSRuleList | CSSRule[]) {
  for (const rule of Array.from(rules) as CSSRule[]) {
    if (rule instanceof CSSStyleRule) {
      const rewritten = replaceOklch(rule.style.cssText);
      if (rewritten !== rule.style.cssText) {
        // Reconstruir la regla re-aplicando las declaraciones.
        for (let i = rule.style.length - 1; i >= 0; i--) rule.style.removeProperty(rule.style.item(i));
        rewritten.split(';').forEach((decl) => {
          const idx = decl.indexOf(':');
          if (idx > 0) rule.style.setProperty(decl.slice(0, idx).trim(), decl.slice(idx + 1).trim());
        });
      }
    } else if (rule instanceof CSSMediaRule) {
      rewriteRules(rule.cssRules); // recursar (print, etc.)
    }
  }
}

/** Reescribe todo el clon del documento: stylesheets + estilos inline. */
function rewriteOklchInDoc(doc: Document) {
  // 1. Reglas de stylesheet (estilos del tema inyectados por Vite).
  for (const sheet of Array.from(doc.styleSheets)) {
    let rules: CSSRuleList | null = null;
    try { rules = sheet.cssRules; } catch { continue; } // cross-origin: ignorar
    if (rules) rewriteRules(rules);
  }
  // 2. Estilos inline en los elementos.
  doc.querySelectorAll('*').forEach((el) => {
    const inline = el.getAttribute('style');
    if (inline && inline.includes('oklch')) {
      el.setAttribute('style', replaceOklch(inline));
    }
  });
}

async function capture(node: HTMLElement): Promise<HTMLCanvasElement> {
  const canvas = await html2canvas(node, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    onclone: (clonedDoc) => rewriteOklchInDoc(clonedDoc),
  });
  return canvas;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se pudo crear la imagen'))), type);
  });
}

/** Exporta el elemento a una imagen PNG, tal como se ve en la página. */
export async function exportSheetAsImage(node: HTMLElement, filename: string): Promise<void> {
  const canvas = await capture(node);
  const blob = await canvasToBlob(canvas, 'image/png');
  downloadBlob(blob, filename);
}

/**
 * Exporta el elemento a PDF, adaptando el contenido a páginas A4 por altura,
 * conservando la proporción y el aspecto visual del sheet.
 */
export async function exportSheetAsPdf(node: HTMLElement, filename: string): Promise<void> {
  const canvas = await capture(node);
  const imgData = canvas.toDataURL('image/png');

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();

  const imgWidthMm = pageWidthMm;
  const imgHeightMm = (canvas.height / canvas.width) * imgWidthMm;

  if (imgHeightMm <= pageHeightMm) {
    pdf.addImage(imgData, 'PNG', 0, 0, imgWidthMm, imgHeightMm);
  } else {
    // Páginas solapadas sin margen: recorremos el canvas en segmentos.
    const sliceHeightMm = pageHeightMm;
    const sliceHeightPx = (canvas.height / imgHeightMm) * sliceHeightMm;
    let offsetPx = 0;
    let pageIndex = 0;

    while (offsetPx < canvas.height) {
      const remainingPx = canvas.height - offsetPx;
      const slicePx = Math.min(sliceHeightPx, remainingPx);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = slicePx;
      const ctx = slice.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, slice.width, slice.height);
        ctx.drawImage(canvas, 0, offsetPx, canvas.width, slicePx, 0, 0, canvas.width, slicePx);
      }
      const sliceData = slice.toDataURL('image/png');
      if (pageIndex > 0) pdf.addPage();
      const sliceHeightMmOut = (slicePx / canvas.width) * imgWidthMm;
      pdf.addImage(sliceData, 'PNG', 0, 0, imgWidthMm, sliceHeightMmOut);
      offsetPx += slicePx;
      pageIndex += 1;
    }
  }

  pdf.save(filename);
}
