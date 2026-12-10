import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, Minus, Plus, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DrumPdfLinks } from '@/lib/drum-pdf';

type PdfPageProxy = {
  getViewport: (opts: { scale: number }) => { width: number; height: number };
  render: (params: { canvas: HTMLCanvasElement; viewport: { width: number; height: number } }) => {
    promise: Promise<void>;
    cancel: () => void;
  };
};

type PdfDocumentProxy = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageProxy>;
  destroy: () => Promise<void>;
};

function SheetCanvasPage({
  doc,
  pageNumber,
  zoom,
  containerWidth,
  eager,
}: {
  doc: PdfDocumentProxy;
  pageNumber: number;
  zoom: number;
  containerWidth: number;
  eager: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(eager);
  const [renderedSize, setRenderedSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    if (eager) {
      setVisible(true);
      return;
    }
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '450px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [eager]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let activeTask: { cancel: () => void } | null = null;

    async function draw() {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const targetCssWidth = Math.max(260, (containerWidth - 24) * zoom);
      const cssScale = targetCssWidth / Math.max(1, baseViewport.width);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const cssViewport = page.getViewport({ scale: cssScale });
      const renderViewport = page.getViewport({ scale: cssScale * dpr });

      canvas.width = Math.max(1, Math.floor(renderViewport.width));
      canvas.height = Math.max(1, Math.floor(renderViewport.height));
      canvas.style.width = `${Math.floor(cssViewport.width)}px`;
      canvas.style.height = `${Math.floor(cssViewport.height)}px`;

      setRenderedSize({
        width: Math.floor(cssViewport.width),
        height: Math.floor(cssViewport.height),
      });

      const task = page.render({ canvas, viewport: renderViewport });
      activeTask = task;
      await task.promise;
    }

    draw().catch(() => {
      // Cancelled or interrupted render when zooming/closing.
    });

    return () => {
      cancelled = true;
      activeTask?.cancel();
    };
  }, [containerWidth, doc, pageNumber, visible, zoom]);

  return (
    <div
      ref={hostRef}
      className="cfa-sheet-page"
      style={renderedSize ? undefined : { minHeight: `${Math.round(Math.max(320, containerWidth * 1.25))}px` }}
      onContextMenu={event => event.preventDefault()}
    >
      <canvas
        ref={canvasRef}
        className="cfa-sheet-canvas"
        draggable={false}
        aria-label={`Página ${pageNumber} de la partitura`}
      />
      <span className="cfa-sheet-page-tag" aria-hidden="true">
        {pageNumber}
      </span>
    </div>
  );
}

/**
 * Native CFA Músicas view-only sheet viewer rendered directly onto HTML canvas pages.
 * Exposes no browser PDF toolbar, download, print, or annotation/editing controls.
 */
export function DrumSheetPagesViewer({ links, songName }: { links: DrumPdfLinks; songName: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [fallbackEmbed, setFallbackEmbed] = useState(false);
  const [viewMode, setViewMode] = useState<'scroll' | 'page'>('scroll');
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(760);

  const isExternalDrivePreview = links.embedUrl.includes('drive.google.com/file/');

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const updateWidth = () => {
      const next = el.clientWidth;
      if (next > 0) setContainerWidth(next);
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PdfDocumentProxy | null = null;
    setDoc(null);
    setPageCount(0);
    setCurrentPage(1);
    setFallbackEmbed(false);

    if (isExternalDrivePreview) {
      setLoading(false);
      setFallbackEmbed(true);
      return;
    }

    setLoading(true);
    async function load() {
      const [pdfjs, workerModule] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      if (cancelled) return;
      pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
      const loadingTask = pdfjs.getDocument({ url: links.openUrl });
      const nextDoc = (await loadingTask.promise) as unknown as PdfDocumentProxy;
      if (cancelled) {
        await nextDoc.destroy();
        return;
      }
      loadedDoc = nextDoc;
      setDoc(nextDoc);
      setPageCount(nextDoc.numPages);
      setLoading(false);
    }

    load().catch(() => {
      if (cancelled) return;
      setLoading(false);
      setFallbackEmbed(true);
    });

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
    };
  }, [isExternalDrivePreview, links.openUrl]);

  if (fallbackEmbed) {
    return (
      <section className="cfa-sheet-viewer" aria-label={`Partitura de ${songName}`} onContextMenu={e => e.preventDefault()}>
        <div className="cfa-sheet-bar">
          <span className="cfa-sheet-title">Partitura de batería · Solo lectura</span>
        </div>
        <iframe
          className="cfa-sheet-embed"
          src={`${links.embedUrl}${links.embedUrl.includes('#') ? '' : '#toolbar=0&navpanes=0&scrollbar=1'}`}
          title={`Partitura de ${songName}`}
          sandbox="allow-scripts allow-same-origin"
          loading="lazy"
        />
      </section>
    );
  }

  return (
    <section className="cfa-sheet-viewer" aria-label={`Partitura de ${songName}`} onContextMenu={e => e.preventDefault()}>
      <div className="cfa-sheet-bar">
        <div className="cfa-sheet-info">
          <span className="cfa-sheet-title">Partitura de batería</span>
          {pageCount > 0 && <span className="cfa-sheet-count">{pageCount} {pageCount === 1 ? 'página' : 'páginas'}</span>}
        </div>
        <div className="cfa-sheet-controls">
          {pageCount > 1 && (
            <div className="drum-view-switch" role="group" aria-label="Modo de lectura">
              <button
                type="button"
                className={viewMode === 'scroll' ? 'is-active' : ''}
                aria-pressed={viewMode === 'scroll'}
                onClick={() => setViewMode('scroll')}
              >
                <Layers className="icon" />
                <span>Continuo</span>
              </button>
              <button
                type="button"
                className={viewMode === 'page' ? 'is-active' : ''}
                aria-pressed={viewMode === 'page'}
                onClick={() => setViewMode('page')}
              >
                <Square className="icon" />
                <span>Por página</span>
              </button>
            </div>
          )}
          <div className="cfa-sheet-zoom" aria-label="Zoom de partitura">
            <Button
              variant="source"
              size="source"
              type="button"
              className="musician-icon cfa-sheet-btn"
              aria-label="Alejar partitura"
              disabled={zoom <= 0.7}
              onClick={() => setZoom(z => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
            >
              <Minus />
            </Button>
            <span className="cfa-sheet-zoom-val">{Math.round(zoom * 100)}%</span>
            <Button
              variant="source"
              size="source"
              type="button"
              className="musician-icon cfa-sheet-btn"
              aria-label="Acercar partitura"
              disabled={zoom >= 1.75}
              onClick={() => setZoom(z => Math.min(1.75, Number((z + 0.15).toFixed(2))))}
            >
              <Plus />
            </Button>
          </div>
        </div>
      </div>

      {viewMode === 'page' && pageCount > 1 && (
        <div className="cfa-sheet-pager">
          <Button
            variant="source"
            size="source"
            type="button"
            className="musician-icon cfa-sheet-btn"
            aria-label="Página anterior"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
          >
            <ChevronLeft />
          </Button>
          <span className="cfa-sheet-pager-text">
            Página <strong>{currentPage}</strong> de {pageCount}
          </span>
          <Button
            variant="source"
            size="source"
            type="button"
            className="musician-icon cfa-sheet-btn"
            aria-label="Página siguiente"
            disabled={currentPage >= pageCount}
            onClick={() => setCurrentPage(p => Math.min(pageCount, p + 1))}
          >
            <ChevronRight />
          </Button>
        </div>
      )}

      <div className="cfa-sheet-pages" ref={wrapRef}>
        {loading && (
          <p className="cfa-sheet-loading" role="status">
            Cargando partitura de batería…
          </p>
        )}
        {!loading && doc && (
          viewMode === 'page' ? (
            <SheetCanvasPage
              key={`page-${currentPage}`}
              doc={doc}
              pageNumber={currentPage}
              zoom={zoom}
              containerWidth={containerWidth}
              eager
            />
          ) : (
            Array.from({ length: pageCount }, (_, idx) => (
              <SheetCanvasPage
                key={`page-${idx + 1}`}
                doc={doc}
                pageNumber={idx + 1}
                zoom={zoom}
                containerWidth={containerWidth}
                eager={idx < 2}
              />
            ))
          )
        )}
      </div>
    </section>
  );
}
