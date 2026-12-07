import { useEffect, useRef, useState } from "react";
import { ExternalLink, Eye, EyeOff, Maximize2, Minimize2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

type YouTubePlayer = { destroy: () => void };
type YouTubeApi = {
  Player: new (
    target: HTMLIFrameElement,
    options: { events: { onError: (event: { data: number }) => void } },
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
  if (window.YT) return Promise.resolve(window.YT);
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
export function SongVideoPanel({ video, name }: { video: string; name: string }) {
  const [compact, setCompact] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let player: YouTubePlayer | undefined;
    let active = true;

    void loadYouTubeApi()
      .then((api) => {
        if (!active || !iframeRef.current) return;
        player = new api.Player(iframeRef.current, {
          events: {
            onError: (event) => {
              if ([100, 101, 150].includes(event.data)) setUnavailable(true);
            },
          },
        });
      })
      .catch((error) => {
        console.error("Could not monitor YouTube playback errors.", error);
      });

    return () => {
      active = false;
      player?.destroy();
    };
  }, [video]);

  return (
    <section
      className={`song-video-panel ${compact ? "is-compact" : ""} ${hidden ? "is-hidden" : ""} ${unavailable ? "is-unavailable" : ""}`}
      aria-label="Reproductor de la canción"
    >
      <header className="song-video-head">
        <span className="song-video-label">
          <Play aria-hidden="true" />
          YouTube
        </span>
        <div className="song-video-actions">
          {!hidden && (
            <Button
              variant="source"
              size="source"
              className="song-video-control"
              aria-label={compact ? "Ampliar video" : "Achicar video"}
              title={compact ? "Ampliar video" : "Achicar video"}
              onClick={() => setCompact((value) => !value)}
            >
              {compact ? <Maximize2 /> : <Minimize2 />}
            </Button>
          )}
          <Button
            variant="source"
            size="source"
            className="song-video-control"
            aria-label={hidden ? "Mostrar video" : "Ocultar video"}
            title={hidden ? "Mostrar video" : "Ocultar video"}
            aria-expanded={!hidden}
            onClick={() => setHidden((value) => !value)}
          >
            {hidden ? <Eye /> : <EyeOff />}
          </Button>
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
          <div className="lyrics-video">
            <iframe
              ref={iframeRef}
              src={`https://www.youtube-nocookie.com/embed/${video}?rel=0&enablejsapi=1`}
              title={`Video de ${name}`}
              allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        )}
        {compact && <span className="song-video-name">{name}</span>}
      </div>
    </section>
  );
}
