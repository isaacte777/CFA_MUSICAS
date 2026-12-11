import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Layers, Minus, Pause, Play, Plus, RotateCcw, Square, Target, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DrumPdfLinks } from '@/lib/drum-pdf';
import {
  computePlayheadAtTime,
  extractSheetMeasuresFromPages,
  playMetronomeClick,
  type PlayheadPosition,
  type SheetMeasureBox,
  type SheetPageText,
} from '@/lib/drum-playhead';
import type { YouTubePlaybackState } from '@/components/SongVideoPanel';

type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
};

type PdfPageProxy = {
  getViewport: (opts: { scale: number }) => {
    width: number;
    height: number;
    convertToViewportPoint?: (x: number, y: number) => [number, number];
  };
  getTextContent?: () => Promise<{ items: PdfTextItem[] }>;
  render: (params: { canvas: HTMLCanvasElement; viewport: { width: number; height: number } }) => {
    promise: Promise<void>;
    cancel: () => void;
  };
};

type PdfDocumentProxy = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageProxy>;
};

const SYNC_SETTINGS_PREFIX = 'cfa-drum-sheet-sync-v1:';

function readSavedSync(songName: string): { bpm?: number; offset: number } {
  try {
    const raw = window.localStorage.getItem(`${SYNC_SETTINGS_PREFIX}${encodeURIComponent(songName)}`);
    if (!raw) return { offset: 0 };
    const parsed = JSON.parse(raw) as { bpm?: unknown; offset?: unknown };
    return {
      ...(typeof parsed.bpm === 'number' && parsed.bpm >= 40 && parsed.bpm <= 240 ? { bpm: parsed.bpm } : {}),
      offset: typeof parsed.offset === 'number' && Number.isFinite(parsed.offset) ? parsed.offset : 0,
    };
  } catch {
    return { offset: 0 };
  }
}

function saveSync(songName: string, bpm: number, offset: number) {
  try {
    window.localStorage.setItem(`${SYNC_SETTINGS_PREFIX}${encodeURIComponent(songName)}`, JSON.stringify({ bpm, offset }));
  } catch {
    // Ignore storage write errors.
  }
}

function SheetCanvasPage({
  doc,
  pageNumber,
  zoom,
  containerWidth,
  eager,
  playhead,
}: {
  doc: PdfDocumentProxy;
  pageNumber: number;
  zoom: number;
  containerWidth: number;
  eager: boolean;
  playhead: PlayheadPosition | null;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const lastRowBucketRef = useRef<string>('');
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

  useEffect(() => {
    if (!playhead) {
      lastRowBucketRef.current = '';
      return;
    }
    const rowBucket = `${playhead.pageIndex}-${Math.round(playhead.yTopNorm * 50)}`;
    if (rowBucket !== lastRowBucketRef.current) {
      lastRowBucketRef.current = rowBucket;
      cursorRef.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    }
  }, [playhead]);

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
      {playhead && (
        <div
          ref={cursorRef}
          className="cfa-sheet-playhead"
          aria-label={`Cursor en compás ${playhead.measureNumber}`}
          style={{
            left: `${(playhead.xNorm * 100).toFixed(3)}%`,
            top: `${(playhead.yTopNorm * 100).toFixed(3)}%`,
            height: `${((playhead.yBottomNorm - playhead.yTopNorm) * 100).toFixed(3)}%`,
          }}
        >
          <span className="cfa-sheet-playhead-dot" />
        </div>
      )}
      <span className="cfa-sheet-page-tag" aria-hidden="true">
        {pageNumber}
      </span>
    </div>
  );
}

/**
 * Native CFA Músicas view-only sheet viewer rendered directly onto HTML canvas pages.
 * Tracks YouTube playback or an internal practice clock with a green vertical playhead.
 */
export function DrumSheetPagesViewer({
  links,
  songName,
  youtubePlayback,
}: {
  links: DrumPdfLinks;
  songName: string;
  youtubePlayback?: YouTubePlaybackState | undefined;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [measures, setMeasures] = useState<SheetMeasureBox[]>([]);
  const [bpm, setBpm] = useState<number>(() => readSavedSync(songName).bpm ?? 120);
  const [startOffset, setStartOffset] = useState<number>(() => readSavedSync(songName).offset);
  const [manualPlaying, setManualPlaying] = useState(false);
  const [manualTime, setManualTime] = useState(0);
  const [metronomeSound, setMetronomeSound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fallbackEmbed, setFallbackEmbed] = useState(false);
  const [viewMode, setViewMode] = useState<'scroll' | 'page'>('scroll');
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(760);

  const lastBeatMarkerRef = useRef<string>('');
  const isExternalDrivePreview = links.embedUrl.includes('drive.google.com/file/');

  useEffect(() => {
    const saved = readSavedSync(songName);
    setBpm(saved.bpm ?? 120);
    setStartOffset(saved.offset);
    setManualPlaying(false);
    setManualTime(0);
  }, [songName]);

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
    let destroyLoadingTask: (() => Promise<void>) | null = null;
    setDoc(null);
    setPageCount(0);
    setMeasures([]);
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
      destroyLoadingTask = () => loadingTask.destroy();
      const nextDoc = (await loadingTask.promise) as unknown as PdfDocumentProxy;
      if (cancelled) return;
      setDoc(nextDoc);
      setPageCount(nextDoc.numPages);
      setLoading(false);

      // Extract measure coordinates & tempo across pages in the background.
      const pageTexts: SheetPageText[] = [];
      for (let p = 1; p <= nextDoc.numPages; p++) {
        if (cancelled) return;
        const page = await nextDoc.getPage(p);
        if (cancelled) return;
        if (typeof page.getTextContent !== 'function') continue;
        const vp = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const items = content.items.flatMap(raw => {
          if (!raw.str || !raw.transform || raw.transform.length < 6) return [];
          const tx = raw.transform[4] ?? 0;
          const ty = raw.transform[5] ?? 0;
          const pt = vp.convertToViewportPoint ? vp.convertToViewportPoint(tx, ty) : [tx, vp.height - ty];
          const height = Math.hypot(raw.transform[2] ?? 0, raw.transform[3] ?? 0) || raw.height || 10;
          return [{
            str: raw.str,
            x: pt[0] ?? tx,
            yTop: (pt[1] ?? vp.height - ty) - height,
            width: raw.width ?? 0,
            height,
          }];
        });
        pageTexts.push({ pageIndex: p - 1, width: vp.width, height: vp.height, items });
      }
      if (!cancelled && pageTexts.length > 0) {
        const extracted = extractSheetMeasuresFromPages(pageTexts);
        setMeasures(extracted.measures);
        const saved = readSavedSync(songName);
        if (!saved.bpm && extracted.bpm) {
          setBpm(extracted.bpm);
        }
      }
    }

    load().catch(() => {
      if (cancelled) return;
      setLoading(false);
      setFallbackEmbed(true);
    });

    return () => {
      cancelled = true;
      if (destroyLoadingTask) {
        void destroyLoadingTask().catch(cause => {
          console.error('No se pudo liberar el visor PDF de batería.', cause);
        });
      }
    };
  }, [isExternalDrivePreview, links.openUrl, songName]);

  // Stop standalone clock automatically if YouTube playback starts.
  useEffect(() => {
    if (youtubePlayback?.playing && manualPlaying) {
      setManualPlaying(false);
    }
  }, [manualPlaying, youtubePlayback?.playing]);

  // Smooth internal timer when practicing without YouTube.
  useEffect(() => {
    if (!manualPlaying) return;
    let raf = 0;
    let lastNow = performance.now();
    function step(now: number) {
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      setManualTime(prev => prev + dt);
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [manualPlaying]);

  const usingYoutube = Boolean(youtubePlayback && (youtubePlayback.playing || youtubePlayback.currentTime > 0) && !manualPlaying);
  const activeTime = usingYoutube ? (youtubePlayback?.currentTime ?? 0) : manualTime;
  const effectiveOffset = usingYoutube ? startOffset : 0;
  const isTrackingActive = Boolean(measures.length > 0 && (manualPlaying || manualTime > 0 || youtubePlayback?.playing || (youtubePlayback?.currentTime ?? 0) > 0));
  const playhead = isTrackingActive ? computePlayheadAtTime(measures, bpm, activeTime, effectiveOffset) : null;

  // Auto-advance page in `Por página` mode and optional metronome click.
  useEffect(() => {
    if (!playhead) {
      lastBeatMarkerRef.current = '';
      return;
    }
    if (viewMode === 'page' && playhead.pageIndex + 1 !== currentPage) {
      setCurrentPage(playhead.pageIndex + 1);
    }
    if (metronomeSound && (manualPlaying || youtubePlayback?.playing)) {
      const beatIdx = Math.floor(playhead.beatInMeasure);
      const marker = `${playhead.measureNumber}-${beatIdx}`;
      if (marker !== lastBeatMarkerRef.current) {
        lastBeatMarkerRef.current = marker;
        playMetronomeClick(beatIdx === 0);
      }
    }
  }, [currentPage, manualPlaying, metronomeSound, playhead, viewMode, youtubePlayback?.playing]);

  function updateBpm(next: number) {
    const clamped = Math.min(240, Math.max(40, Math.round(next)));
    setBpm(clamped);
    saveSync(songName, clamped, startOffset);
  }

  function updateOffset(next: number) {
    const rounded = Number(Math.max(0, next).toFixed(2));
    setStartOffset(rounded);
    saveSync(songName, bpm, rounded);
  }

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
          {playhead && (
            <span className="cfa-sheet-measure-badge" role="status">
              Compás {playhead.measureNumber} / {measures.length}
            </span>
          )}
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

      {measures.length > 0 && (
        <div className="cfa-sheet-sync-bar" aria-label="Seguimiento de compás">
          <div className="cfa-sync-group">
            <Button
              variant="source"
              size="source"
              type="button"
              className={`musician-scroll-toggle cfa-sync-play ${manualPlaying || youtubePlayback?.playing ? 'is-playing' : ''}`}
              aria-label={manualPlaying ? 'Pausar cursor' : 'Iniciar cursor'}
              onClick={() => {
                if (youtubePlayback?.playing) return;
                setManualPlaying(p => !p);
              }}
              disabled={Boolean(youtubePlayback?.playing)}
              title={youtubePlayback?.playing ? 'Siguiendo al video de YouTube' : 'Seguir compás'}
            >
              {manualPlaying || youtubePlayback?.playing ? <Pause /> : <Play />}
              <span>{youtubePlayback?.playing ? 'Siguiendo YouTube' : manualPlaying ? 'Pausar' : 'Seguir compás'}</span>
            </Button>
            {manualTime > 0 && !youtubePlayback?.playing && (
              <Button
                variant="source"
                size="source"
                type="button"
                className="musician-icon cfa-sheet-btn"
                aria-label="Reiniciar cursor"
                title="Volver al compás 1"
                onClick={() => {
                  setManualPlaying(false);
                  setManualTime(0);
                }}
              >
                <RotateCcw />
              </Button>
            )}
            <Button
              variant="source"
              size="source"
              type="button"
              className={`musician-icon cfa-sheet-btn ${metronomeSound ? 'is-active' : ''}`}
              aria-label={metronomeSound ? 'Silenciar clic' : 'Activar clic de metrónomo'}
              title="Clic de metrónomo"
              onClick={() => setMetronomeSound(v => !v)}
            >
              {metronomeSound ? <Volume2 /> : <VolumeX />}
            </Button>
          </div>

          <div className="cfa-sync-group" aria-label="Tempo BPM">
            <span className="cfa-sync-label">BPM</span>
            <Button
              variant="source"
              size="source"
              type="button"
              className="musician-icon cfa-sheet-btn"
              aria-label="Bajar BPM"
              onClick={() => updateBpm(bpm - 1)}
            >
              <Minus />
            </Button>
            <strong className="cfa-sync-val">{bpm}</strong>
            <Button
              variant="source"
              size="source"
              type="button"
              className="musician-icon cfa-sheet-btn"
              aria-label="Subir BPM"
              onClick={() => updateBpm(bpm + 1)}
            >
              <Plus />
            </Button>
          </div>

          {youtubePlayback && (
            <div className="cfa-sync-group" aria-label="Sincronización con video">
              <Button
                variant="source"
                size="source"
                type="button"
                className="today-btn cfa-sync-tap"
                title="Marca el segundo exacto del video donde empieza el compás 1"
                onClick={() => updateOffset(youtubePlayback.currentTime)}
              >
                <Target className="icon" />
                <span>Compás 1 aquí ({startOffset.toFixed(1)}s)</span>
              </Button>
              <Button
                variant="source"
                size="source"
                type="button"
                className="musician-icon cfa-sheet-btn"
                aria-label="Adelantar inicio"
                title="-0.2s"
                onClick={() => updateOffset(startOffset - 0.2)}
              >
                <Minus />
              </Button>
              <Button
                variant="source"
                size="source"
                type="button"
                className="musician-icon cfa-sheet-btn"
                aria-label="Retrasar inicio"
                title="+0.2s"
                onClick={() => updateOffset(startOffset + 0.2)}
              >
                <Plus />
              </Button>
            </div>
          )}
        </div>
      )}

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
              playhead={playhead && playhead.pageIndex + 1 === currentPage ? playhead : null}
            />
          ) : (
            Array.from({ length: pageCount }, (_, idx) => (
              <SheetCanvasPage
                key={`page-${idx + 1}`}
                doc={doc}
                pageNumber={idx + 1}
                zoom={zoom}
                containerWidth={containerWidth}
                eager={idx < 2 || playhead?.pageIndex === idx}
                playhead={playhead && playhead.pageIndex === idx ? playhead : null}
              />
            ))
          )
        )}
      </div>
    </section>
  );
}
