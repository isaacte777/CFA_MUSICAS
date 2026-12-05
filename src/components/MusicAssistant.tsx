import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MessageCircle, Send, X } from "lucide-react";
import type { Service } from "@/lib/cfa-data";
import type { LibrarySong } from "@/lib/library-data";
import { listGlobalSongs } from "@/lib/tenant.functions";

const ASSISTANT_URL = "https://cfa-musicas-ai.aortegaalbares.workers.dev/chat";
const MAX_QUESTION_LENGTH = 500;
const MAX_CONTEXT_LENGTH = 2_200;
const MAX_MESSAGE_LENGTH = 2_900;
const MAX_REQUEST_BYTES = 5_700;

type ServiceRow = { date: string; content: Service };
type ChatMessage = { role: "assistant" | "user"; content: string };

function buildContext(rows: ServiceRow[], year: number, catalogSongs: LibrarySong[]): string {
  const yearRows = rows.filter((row) => row.date.startsWith(`${year}-`));
  const schedule = yearRows.flatMap((row) => {
    const rolesText =
      row.content.roles && row.content.roles.length > 0
        ? `Convocados: ${row.content.roles
            .map((r) => `${r.name}: ${r.person.trim() || "A confirmar"}`)
            .join(", ")}`
        : "";
    const vocesText =
      row.content.voces && row.content.voces.filter((v) => v.trim()).length > 0
        ? `Voces: ${row.content.voces.filter((v) => v.trim()).join(", ")}`
        : "";
    const sections = row.content.sections.flatMap((section) => {
      const songs = section.songs
        .filter((song) => song.name.trim())
        .map(
          (song) => `${song.name.trim()}${song.source.trim() ? ` (${song.source.trim()})` : ""}`,
        );
      return songs.length ? [`${section.title.trim()}: ${songs.join(", ")}`] : [];
    });
    const scheduleParts = [
      rolesText,
      vocesText,
      sections.length ? sections.join(" | ") : "",
    ].filter(Boolean);
    return scheduleParts.length ? [`${row.date}: ${scheduleParts.join(" — ")}`] : [];
  });
  const repertoire = [
    ...new Set([
      ...yearRows.flatMap((row) =>
        row.content.sections.flatMap((section) =>
          section.songs
            .filter((song) => song.name.trim())
            .map(
              (song) =>
                `${song.name.trim()}${song.source.trim() ? ` (${song.source.trim()})` : ""}`,
            ),
        ),
      ),
      ...catalogSongs
        .filter((song) => song.name.trim())
        .map(
          (song) => `${song.name.trim()}${song.source.trim() ? ` (${song.source.trim()})` : ""}`,
        ),
    ]),
  ].sort((a, b) => a.localeCompare(b, "es"));

  const header = `Datos de CFA Música para ${year}. Se incluyen fechas, secciones, canciones y convocados (roles y voces); no se incluyen letras.`;
  const scheduleLines: string[] = [];
  let scheduleLength = header.length;
  for (const line of schedule) {
    if (scheduleLength + line.length + 1 > 1_500) break;
    scheduleLines.push(line);
    scheduleLength += line.length + 1;
  }
  const scheduleWasTruncated = scheduleLines.length < schedule.length;
  const repertoireHeader = "\n\nCanciones registradas en los repertorios del calendario: ";
  const availableForRepertoire = Math.max(
    0,
    MAX_CONTEXT_LENGTH - scheduleLength - repertoireHeader.length - 100,
  );
  let repertoireText = "";
  for (const song of repertoire) {
    const next = repertoireText ? `${repertoireText}; ${song}` : song;
    if (next.length > availableForRepertoire) break;
    repertoireText = next;
  }
  const repertoireWasTruncated = repertoireText.length < repertoire.join("; ").length;
  const omittedNote =
    scheduleWasTruncated || repertoireWasTruncated
      ? "\n[El contexto se limitó por tamaño; consulta solo los datos incluidos.]"
      : "";

  return `${header}\n\nCalendario:\n${scheduleLines.join("\n")}${repertoireHeader}${repertoireText || "No hay canciones cargadas."}${omittedNote}`;
}

export function MusicAssistant({ rows, year }: { rows: ServiceRow[]; year: number }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const getGlobalSongs = useServerFn(listGlobalSongs);
  const catalogQuery = useQuery({
    queryKey: ["global-songs"],
    queryFn: () => getGlobalSongs(),
    enabled: open,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "¡Hola! Puedo consultar las listas de canciones del calendario.",
    },
  ]);
  const [error, setError] = useState("");

  async function sendQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = question.trim();
    if (!message || sending) return;

    setQuestion("");
    setError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setSending(true);

    try {
      const context = buildContext(rows, year, catalogQuery.data ?? []);
      const prompt = [
        "Responde en español usando los datos de calendario incluidos. Si no contienen la respuesta, indícalo sin inventar datos.",
        context,
        `Pregunta: ${message}`,
      ].join("\n\n");
      const body = JSON.stringify({ message: prompt });
      if (prompt.length > MAX_MESSAGE_LENGTH) {
        throw new Error("La pregunta y el contexto superan el límite del asistente.");
      }
      if (new TextEncoder().encode(body).byteLength > MAX_REQUEST_BYTES) {
        throw new Error("El contexto del calendario es demasiado grande para consultarlo.");
      }

      const response = await fetch(ASSISTANT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      let payload: { reply?: unknown; error?: unknown };
      try {
        payload = (await response.json()) as { reply?: unknown; error?: unknown };
      } catch {
        throw new Error("El asistente devolvió una respuesta inválida.");
      }
      if (!response.ok) {
        throw new Error(
          typeof payload.error === "string" ? payload.error : "No se pudo consultar al asistente.",
        );
      }
      const reply = payload.reply;
      if (typeof reply !== "string")
        throw new Error("El asistente no devolvió una respuesta de texto.");
      setMessages((current) => [...current, { role: "assistant", content: reply }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo consultar al asistente.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="music-assistant">
      {open && (
        <section
          className="music-assistant-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="music-assistant-title"
        >
          <header className="music-assistant-header">
            <div>
              <h2 id="music-assistant-title">Asistente CFA Música</h2>
              <p>Consulta listas y canciones de {year}</p>
            </div>
            <button
              type="button"
              className="music-assistant-close"
              aria-label="Cerrar asistente"
              onClick={() => setOpen(false)}
            >
              <X aria-hidden="true" />
            </button>
          </header>
          <div className="music-assistant-messages" aria-live="polite">
            {messages.map((item, index) => (
              <p key={`${item.role}-${index}`} className={`music-assistant-message ${item.role}`}>
                {item.content}
              </p>
            ))}
            {sending && (
              <p className="music-assistant-message assistant" role="status">
                Consultando las listas…
              </p>
            )}
            {catalogQuery.isError && (
              <p className="music-assistant-error" role="status">
                No se pudo cargar el catálogo global; consultaré las canciones de las listas del
                año.
              </p>
            )}
            {error && (
              <p className="music-assistant-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <form className="music-assistant-form" onSubmit={(event) => void sendQuestion(event)}>
            <label className="sr-only" htmlFor="music-assistant-question">
              Pregunta para el asistente
            </label>
            <input
              id="music-assistant-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder="Pregunta por una fecha o canción…"
              autoComplete="off"
              disabled={sending || catalogQuery.isLoading}
            />
            <button
              type="submit"
              aria-label="Enviar pregunta"
              disabled={sending || catalogQuery.isLoading || !question.trim()}
            >
              <Send aria-hidden="true" />
            </button>
          </form>
          <p className="music-assistant-privacy">
            Se envían fechas, secciones, canciones y nombres de convocados; no letras.
          </p>
        </section>
      )}
      <button
        type="button"
        className="music-assistant-toggle"
        aria-label={open ? "Cerrar asistente de música" : "Abrir asistente de música"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X aria-hidden="true" /> : <MessageCircle aria-hidden="true" />}
      </button>
    </div>
  );
}
