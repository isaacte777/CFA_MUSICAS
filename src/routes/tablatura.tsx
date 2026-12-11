import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeft, FileJson, RotateCcw, Upload } from "lucide-react";
import { cfaLogoUrl } from "@/lib/brand";
import { TabViewer } from "@/components/tab/TabViewer";
import { parseSongsterr, parseSongsterrJson, TabParseError, type NormalizedScore } from "@/lib/tab";
import { DEMO_SONGSTERR } from "@/lib/tab/demo";
import "@/components/tab/tab-viewer.css";

export const Route = createFileRoute("/tablatura")({
  validateSearch: (search: Record<string, unknown>) => ({
    url: typeof search["url"] === "string" ? search["url"] : "",
  }),
  head: () => ({
    meta: [
      { title: "CFA Músicas — Tablatura" },
      {
        name: "description",
        content: "Visor de tablaturas multipista para guitarra, bajo, batería, piano y voz.",
      },
      { property: "og:title", content: "CFA Músicas — Tablatura" },
      {
        property: "og:description",
        content: "Visor de tablaturas multipista para guitarra, bajo, batería, piano y voz.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TablaturaPage,
});

function describeError(error: unknown): string {
  if (error instanceof TabParseError) return `${error.message} (código: ${error.code})`;
  if (error instanceof Error) return error.message;
  return "No se pudo leer el archivo.";
}

function TablaturaPage() {
  const { url } = Route.useSearch();
  const demoScore = useMemo(() => parseSongsterr(DEMO_SONGSTERR), []);
  const [score, setScore] = useState<NormalizedScore>(demoScore);
  const [source, setSource] = useState("Canción de demostración");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`No se pudo descargar el JSON (${response.status}).`);
        return response.text();
      })
      .then((text) => {
        setScore(parseSongsterrJson(text));
        setSource(url);
        setError(null);
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(describeError(cause));
        setLoading(false);
      });
    return () => controller.abort();
  }, [url]);

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      setScore(parseSongsterrJson(text));
      setSource(file.name);
      setError(null);
    } catch (cause) {
      setError(describeError(cause));
    }
  };

  const resetDemo = () => {
    setScore(demoScore);
    setSource("Canción de demostración");
    setError(null);
  };

  return (
    <div className="tabv-page">
      <header className="tabv-page-header">
        <div className="tabv-page-inner">
          <div className="tabv-page-brand">
            <img src={cfaLogoUrl} alt="CFA Artes" />
            <div>
              <h1>CFA ARTES</h1>
              <p>Tablaturas del ministerio</p>
            </div>
          </div>
          <Link to="/" className="tabv-back">
            <ArrowLeft aria-hidden="true" />
            Calendario
          </Link>
        </div>
      </header>

      <main className="tabv-page-main">
        <div className="tabv-loader">
          <label className="tabv-loader-label">
            <Upload aria-hidden="true" width={15} height={15} />
            Cargar JSON
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={onFile}
            />
          </label>
          <button type="button" onClick={resetDemo}>
            <RotateCcw aria-hidden="true" width={14} height={14} /> Demo
          </button>
          <p className="tabv-loader-hint">
            <FileJson aria-hidden="true" width={14} height={14} />{" "}
            {loading ? "Descargando…" : source}
            {url ? " · enlace directo" : ""}
          </p>
        </div>

        {error ? (
          <p className="tabv-error" role="alert">
            {error}
          </p>
        ) : null}

        <TabViewer score={score} />
      </main>
    </div>
  );
}
