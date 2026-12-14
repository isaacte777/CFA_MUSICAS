const DESKTOP_SHEET_WIDTH = 960;

async function capture(node: HTMLElement): Promise<HTMLCanvasElement> {
  const { default: html2canvas } = await import('html2canvas-pro');
  return html2canvas(node, {
    scale: 2,
    width: DESKTOP_SHEET_WIDTH,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    onclone: (clonedDocument, clonedNode) => {
      const captureStyles = clonedDocument.createElement('style');
      captureStyles.textContent = `
        *, *::before, *::after {
          animation: none !important;
          transition: none !important;
        }
        .pdf-page.cfa-sheet {
          width: ${DESKTOP_SHEET_WIDTH}px !important;
          min-width: ${DESKTOP_SHEET_WIDTH}px !important;
          max-width: none !important;
        }
        .cfa-head {
          grid-template-columns: 31% 1fr 31% !important;
          gap: 0 !important;
          padding: 0 !important;
        }
        .cfa-body { grid-template-columns: 31.2% 1fr !important; }
        .cfa-left { border-right: var(--cfa-line) !important; }
        .cfa-right { border-top: 0 !important; margin-top: 0 !important; }
        .cfa-row { grid-template-columns: 73.5% 1fr !important; }
        .cfa-fill { display: block !important; }
        .cfa-cell { font-size: 15px !important; }
        .cfa-date, .cfa-title { font-size: 16px !important; }
      `;
      clonedDocument.head.append(captureStyles);
      clonedNode.setAttribute('data-export', '');
      clonedNode.style.zoom = '1';
      clonedNode.querySelectorAll('.song-lyrics').forEach((button) => button.remove());
    },
  });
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
  const { jsPDF } = await import('jspdf');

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
