import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ExternalLink, Eye, EyeOff, Maximize, Maximize2, Minimize, Minimize2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

export type YouTubePlaybackState = { playing: boolean; currentTime: number; duration?: number | undefined; ended?: boolean };

type YouTubePlayer = {
  destroy: () => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlaybackRate?: () => number;
};
type YouTubeApi = {
  Player: new (
    target: HTMLIFrameElement,
    options: {
      events: {
        onError: (event: { data: number }) => void;
        onStateChange?: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayer;
};

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let youtubeApiPromise: Promise<YouTubeApi> | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise((resolve, reject) => {
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      if (window.YT) resolve(window.YT);
      else reject(new Error("YouTube Player API did not initialize."));
    };

    let script = document.getElementById("youtube-iframe-api") as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = "youtube-iframe-api";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("YouTube Player API could not be loaded."));
      document.head.appendChild(script);
    }
  });

  return youtubeApiPromise;
}

/** Keep one iframe mounted so changing its presentation never restarts playback. */
export function SongVideoPanel({
  video,
  name,
  onPlaybackChange,
  label = 'YouTube', expanded, onExpand, onFullscreenFallback, fallbackFullscreen = false,
}: {
  video: string;
  name: string;
  onPlaybackChange?: (state: YouTubePlaybackState) => void;
  label?: string; expanded?: boolean | undefined; onExpand?: (() => void) | undefined;
  onFullscreenFallback?: (() => void) | undefined; fallbackFullscreen?: boolean;
}) {
  const [compact, setCompact] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  useEffect(() => {
    function changed() { setNativeFullscreen(document.fullscreenElement === panelRef.current); }
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  async function toggleFullscreen() {
    if (fallbackFullscreen) { onFullscreenFallback?.(); return; }
    if (document.fullscreenElement === panelRef.current) { await document.exitFullscreen?.(); return; }
    if (!panelRef.current?.requestFullscreen) { onFullscreenFallback?.(); return; }
    try { await panelRef.current.requestFullscreen(); }
    catch { onFullscreenFallback?.(); }
  }
  const [hidden, setHidden] = useState(false);
  const [unavailableVideo, setUnavailableVideo] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ id: string; frame: HTMLIFrameElement } | null>(null);
  const poster = /^[a-zA-Z0-9_-]{11}$/.test(video) ? `https://i.ytimg.com/vi/${video}/hqdefault.jpg` : null;
  const unavailable = unavailableVideo === video;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playbackCallbackRef = useRef(onPlaybackChange);
  playbackCallbackRef.current = onPlaybackChange;

  useEffect(() => {
    let player: YouTubePlayer | undefined;
    let active = true;
    let rafId = 0;
    let ytPlaying = false;
    let anchorTime = 0;
    let anchorPerf = 0;
    let pausedTimer: number | undefined;

    function stopLoop() {
      window.clearInterval(pausedTimer);
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function tick() {
      if (!active || !ytPlaying) return;
      const reported = player?.getCurrentTime?.() ?? anchorTime;
      const now = performance.now();
      if (Math.abs(reported - anchorTime) > 0.04) {
        anchorTime = reported;
        anchorPerf = now;
      }
      const rate = player?.getPlaybackRate?.() || 1;
      const smoothTime = anchorTime + rate * Math.min(0.35, Math.max(0, (now - anchorPerf) / 1000));
      playbackCallbackRef.current?.({ playing: true, currentTime: smoothTime, duration: player?.getDuration?.() });
      rafId = requestAnimationFrame(tick);
    }

    void loadYouTubeApi()
      .then((api) => {
        if (!active || !iframeRef.current) return;
        setUnavailableVideo(null);
        player = new api.Player(iframeRef.current, {
          events: {
            onError: (event) => {
              if (!active) return;
              stopLoop();
              ytPlaying = false;
              playbackCallbackRef.current?.({ playing: false, currentTime: 0, ended: true });
              if ([100, 101, 150].includes(event.data)) setUnavailableVideo(video);
            },
            onStateChange: (event) => {
              if (!active) return;
              const current = player?.getCurrentTime?.() ?? 0;
              if (event.data === 1) {
                ytPlaying = true;
                anchorTime = current;
                anchorPerf = performance.now();
                stopLoop();
                rafId = requestAnimationFrame(tick);
              } else {
                ytPlaying = false;
                stopLoop();
                playbackCallbackRef.current?.({ playing: false, currentTime: current, duration: player?.getDuration?.(), ended: event.data === 0 });
                if (event.data === 2) {
                  let last = current;
                  pausedTimer = window.setInterval(() => {
                    const position = player?.getCurrentTime?.() ?? last;
                    if (!active || position === last) return;
                    last = position;
                    playbackCallbackRef.current?.({ playing: false, currentTime: position, duration: player?.getDuration?.() });
                  }, 250);
                }
              }
            },
          },
        });
      })
      .catch((error) => {
        console.error("Could not monitor YouTube playback errors.", error);
      });

    return () => {
      active = false;
      ytPlaying = false;
      stopLoop();
      player?.destroy();
    };
  }, [video]);

  return (
    <section ref={panelRef}
      className={`song-video-panel ${compact && !onExpand ? "is-compact" : ""} ${hidden ? "is-hidden" : ""} ${unavailable ? "is-unavailable" : ""}`}
      aria-label="Reproductor de la canción"
    >
      <header className="song-video-head">
        <span className="song-video-label">
          <Play aria-hidden="true" />
          {label}
        </span>
        <div className="song-video-actions">
          {!hidden && !nativeFullscreen && !fallbackFullscreen && (
            <Button
              variant="source"
              size="source"
              className="song-video-control"
              aria-label={onExpand ? (expanded ? "Volver a letra y tablatura" : "Ampliar video en el visor") : compact ? "Ampliar video" : "Achicar video"}
              title={onExpand ? (expanded ? "Volver a letra y tablatura" : "Ampliar video en el visor") : compact ? "Ampliar video" : "Achicar video"}
              aria-pressed={onExpand ? expanded : undefined}
              onClick={onExpand ?? (() => setCompact((value) => !value))}
            >
              {onExpand ? (expanded ? <Minimize2 /> : <Maximize2 />) : compact ? <Maximize2 /> : <Minimize2 />}
            </Button>
          )}
          {onFullscreenFallback && !hidden && <Button variant="source" size="source" type="button" className="song-video-control"
            aria-label={nativeFullscreen || fallbackFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            title={nativeFullscreen || fallbackFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            onClick={() => { void toggleFullscreen(); }}>
            {nativeFullscreen || fallbackFullscreen ? <Minimize /> : <Maximize />}
          </Button>}
          {!expanded && !nativeFullscreen && <Button
            variant="source"
            size="source"
            className="song-video-control"
            aria-label={hidden ? "Mostrar video" : "Ocultar video"}
            title={hidden ? "Mostrar video" : "Ocultar video"}
            aria-expanded={!hidden}
            onClick={() => setHidden((value) => !value)}
          >
            {hidden ? <Eye /> : <EyeOff />}
          </Button>}
        </div>
      </header>
      <div className="song-video-content" hidden={hidden}>
        {unavailable ? (
          <div className="song-video-unavailable" role="status">
            <strong>Este video no se puede reproducir aquí</strong>
            <p>
              El propietario del video restringió la reproducción en otras aplicaciones o sitios.
              Puedes intentar abrirlo directamente en YouTube.
            </p>
            <a
              href={`https://www.youtube.com/watch?v=${encodeURIComponent(video)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink aria-hidden="true" />
              Abrir en YouTube
            </a>
          </div>
        ) : (
          <div className="lyrics-video" data-embed-ready={loaded?.id === video && loaded.frame === iframeRef.current}
            style={poster ? { '--lyrics-motion-poster': `url("${poster}")` } as CSSProperties : undefined}>
            {/* YouTube removes its iframe on destroy. Never reuse it for a different video. */}
            <iframe
              key={video}
              ref={iframeRef}
              onLoad={event => setLoaded({ id: video, frame: event.currentTarget })}
              src={`https://www.youtube-nocookie.com/embed/${video}?rel=0&enablejsapi=1`}
              title={`Video de ${name}`}
              allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}
        {compact && !onExpand && <span className="song-video-name">{name}</span>}
      </div>
    </section>
  );
}
