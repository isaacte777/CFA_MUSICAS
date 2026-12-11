import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Exporta un elemento de la planilla (`.cfa-sheet`) tal como se ve en la página
 * web, a imagen (PNG) y PDF. Usa html2canvas para capturar el DOM renderizado
 * y jsPDF para componer el PDF, conservando el aspecto visual de la página.
 */


async function capture(node: HTMLElement): Promise<HTMLCanvasElement> {
  // Captura el elemento con su tamaño natural, sin degradar el diseño.
  // scale alto para MP suficiente en PDF/imagen; background blanco para
  // asegurar que el PDF no quede con fondo transparente.
  const canvas = await html2canvas(node, {
    scale: 2,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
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
 * Exporta el elemento a PDF, adaptando el contenido a páginas A4 por poca
 * altura, conservando la proporción y el aspecto visual del sheet.
 */
export async function exportSheetAsPdf(node: HTMLElement, filename: string): Promise<void> {
  const canvas = await capture(node);
  const imgData = canvas.toDataURL('image/png');

  // Tamaño A4 en píxeles a la misma escala que la captura (scale 2).
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidthMm = pdf.internal.pageSize.getWidth();
  const pageHeightMm = pdf.internal.pageSize.getHeight();

  const imgWidthMm = pageWidthMm;
  const imgHeightMm = (canvas.height / canvas.width) * imgWidthMm;

  // Si cabe en una página, una sola. Si es más alto, lo particiona en páginas.
  if (imgHeightMm <= pageHeightMm) {
    pdf.addImage(imgData, 'PNG', 0, 0, imgWidthMm, imgHeightMm);
  } else {
    // Páginas solapadas sin margen: recorremos el canvas en segmentos.
    const sliceHeightMm = pageHeightMm;
    const sliceHeightPx = (canvas.height / imgHeightMm) * sliceHeightMm;
    let renderedHeightMm = 0;
    let offsetPx = 0;
    let pageIndex = 0;

    while (offsetPx < canvas.height) {
      // Altura restante en píxeles (sin pasar del final).
      const remainingPx = canvas.height - offsetPx;
      const slicePx = Math.min(sliceHeightPx, remainingPx);
      // Cortar un segmento del canvas completo.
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
      renderedHeightMm += sliceHeightMmOut;
      offsetPx += slicePx;
      pageIndex += 1;
    }
  }

  pdf.save(filename);
}
