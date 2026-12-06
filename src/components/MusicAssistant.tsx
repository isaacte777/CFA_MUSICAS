import { useState } from "react";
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
const MAX_SCHEDULE_LENGTH = 1_500;
const MAX_SUGGESTED_NAMES = 8;

type ServiceRow = { date: string; content: Service };
type ChatMessage = { role: "assistant" | "user"; content: string };

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ")
    .trim();
}

function isMentionedPerson(name: string, question: string): boolean {
  const personName = normalizeText(name);
  if (!personName) return false;
  const normalizedQuestion = normalizeText(question);
  if (normalizedQuestion.includes(personName)) return true;
  return personName
    .split(" ")
    .some((part) => part.length >= 3 && new RegExp(`\\b${part}\\b`).test(normalizedQuestion));
}

function getPeople(rows: ServiceRow[], year: number): string[] {
  const people = rows
    .filter((row) => row.date.startsWith(`${year}-`))
    .flatMap((row) => [
      ...row.content.roles.map((role) => role.person),
      ...row.content.voces,
      ...row.content.sections.flatMap((section) => section.songs.map((song) => song.lead)),
    ])
    .map((person) => person.trim())
    .filter(Boolean);
  return [...new Map(people.map((person) => [normalizeText(person), person])).values()].sort(
    (a, b) => a.localeCompare(b, "es"),
  );
}

function isConvocationLookup(question: string): boolean {
  return /\b(convocad\w*|asignad\w*|me toca|mi turno|mi convocatoria|mi servicio)\b/.test(
    normalizeText(question),
  );
}

function buildContext(
  rows: ServiceRow[],
  year: number,
  catalogSongs: LibrarySong[],
  question: string,
): string {
  const yearRows = rows.filter((row) => row.date.startsWith(`${year}-`));
  const matchingRows = yearRows.filter((row) => {
    const people = [
      ...row.content.roles.map((role) => role.person),
      ...row.content.voces,
      ...row.content.sections.flatMap((section) => section.songs.map((song) => song.lead)),
    ];
    return people.some((person) => isMentionedPerson(person, question));
  });
  const filterToMentionedPerson = matchingRows.length > 0;
  const contextRows = matchingRows.length ? matchingRows : yearRows;
  const repertoireRows = contextRows;
  const prioritizedRows = contextRows;
  const schedule = prioritizedRows.flatMap((row) => {
    const rolesText = row.content.roles
      .filter(
        (role) =>
          (!filterToMentionedPerson || isMentionedPerson(role.person, question)) &&
          (role.name.trim() || role.person.trim()),
      )
      .map((role) => `${role.name.trim() || "Rol"}: ${role.person.trim() || "A confirmar"}`)
      .join(", ");
    const vocesText = row.content.voces
      .filter(
        (voice) => voice.trim() && (!filterToMentionedPerson || isMentionedPerson(voice, question)),
      )
      .join(", ");
    const sections = row.content.sections.flatMap((section) => {
      const songs = section.songs
        .filter((song) => song.name.trim())
        .map((song) => {
          const details = [
            song.source.trim(),
            song.lead.trim() && (!filterToMentionedPerson || isMentionedPerson(song.lead, question))
              ? `responsable: ${song.lead.trim()}`
              : "",
            song.note.trim() ? `nota: ${song.note.trim()}` : "",
          ].filter(Boolean);
          return `${song.name.trim()}${details.length ? ` (${details.join("; ")})` : ""}`;
        });
      return songs.length ? [`${section.title.trim()}: ${songs.join(", ")}`] : [];
    });
    const scheduleParts = [
      rolesText ? `Instrumentistas y roles: ${rolesText}` : "",
      vocesText ? `Vocalistas: ${vocesText}` : "",
      sections.length ? sections.join(" | ") : "",
    ].filter(Boolean);
    return scheduleParts.length ? [`${row.date}: ${scheduleParts.join(" — ")}`] : [];
  });
  const repertoire = [
    ...new Set([
      ...repertoireRows.flatMap((row) =>
        row.content.sections.flatMap((section) =>
          section.songs
            .filter((song) => song.name.trim())
            .map(
              (song) =>
                `${song.name.trim()}${song.source.trim() ? ` (${song.source.trim()})` : ""}`,
            ),
        ),
      ),
      ...(matchingRows.length
        ? []
        : catalogSongs
            .filter((song) => song.name.trim())
            .map(
              (song) =>
                `${song.name.trim()}${song.source.trim() ? ` (${song.source.trim()})` : ""}`,
            )),
    ]),
  ].sort((a, b) => a.localeCompare(b, "es"));

  const header = `Datos de CFA Música para ${year}. Se incluyen fechas, músicos, vocalistas, roles, canciones, responsables y notas; no se incluyen letras ni enlaces.`;
  const scheduleLines: string[] = [];
  let scheduleLength = header.length;
  for (const line of schedule) {
    if (scheduleLength + line.length + 1 > MAX_SCHEDULE_LENGTH) break;
    scheduleLines.push(line);
    scheduleLength += line.length + 1;
  }
  const matchingLines = schedule.slice(0, matchingRows.length);
  const matchingLinesMissing = matchingLines.some((line) => !scheduleLines.includes(line));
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
  const matchingNote = matchingLinesMissing
    ? "\n[Hay convocatorias del nombre consultado que no cupieron completas; no concluyas que no existe otra fecha.]"
    : "";

  return `${header}\n\nCalendario${matchingRows.length ? `; primero los servicios coincidentes con el nombre consultado (${matchingRows.length})` : ""}:\n${scheduleLines.join("\n")}${repertoireHeader}${repertoireText || "No hay canciones cargadas."}${omittedNote}${matchingNote}`;
}

export function MusicAssistant({ rows, year }: { rows: ServiceRow[]; year: number }) {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingConvocationQuestion, setPendingConvocationQuestion] = useState("");
  const people = getPeople(rows, year);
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
      content:
        "¡Hola! Puedo consultar convocatorias, roles, voces, canciones y notas del calendario.",
    },
  ]);
  const [error, setError] = useState("");

  async function sendQuestion(rawMessage = question) {
    const message = rawMessage.trim();
    if (!message || sending) return;

    if (
      !pendingConvocationQuestion &&
      isConvocationLookup(message) &&
      !people.some((person) => isMentionedPerson(person, message))
    ) {
      setQuestion("");
      setPendingConvocationQuestion(message);
      setError("");
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        {
          role: "assistant",
          content:
            "¿Cuál es tu nombre, tal como aparece en la convocatoria? Puedes escribirlo o elegirlo aquí.",
        },
      ]);
      return;
    }

    let questionForAssistant = message;
    if (pendingConvocationQuestion) {
      const personIsListed = people.some((person) => isMentionedPerson(person, message));
      setPendingConvocationQuestion("");
      if (!personIsListed) {
        setQuestion("");
        setMessages((current) => [
          ...current,
          { role: "user", content: message },
          {
            role: "assistant",
            content: `No encuentro “${message}” entre las convocatorias de ${year}. Revisa el nombre o prueba con otro.`,
          },
        ]);
        return;
      }
      questionForAssistant = `${pendingConvocationQuestion}\nNombre consultado: ${message}`;
    }

    setQuestion("");
    setError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setSending(true);

    try {
      const context = buildContext(rows, year, catalogQuery.data ?? [], questionForAssistant);
      const prompt = [
        "Responde en español usando solo los datos incluidos. Si preguntan por una persona, indica cada fecha/servicio y su rol o voz; incluye canciones y notas pertinentes. Si hay varias personas con el mismo nombre, acláralo. No inventes datos ni afirmes que no hay convocatorias si el contexto indica que se truncó.",
        context,
        `Pregunta: ${questionForAssistant}`,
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
              <p>Consulta convocatorias, roles y canciones de {year}</p>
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
            {pendingConvocationQuestion && (
              <div
                className="music-assistant-name-options"
                role="group"
                aria-label="Elige tu nombre"
              >
                <span>O elige tu nombre:</span>
                {people.slice(0, MAX_SUGGESTED_NAMES).map((person) => (
                  <button
                    key={normalizeText(person)}
                    type="button"
                    disabled={sending || catalogQuery.isLoading}
                    onClick={() => void sendQuestion(person)}
                  >
                    {person}
                  </button>
                ))}
              </div>
            )}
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
          <form
            className="music-assistant-form"
            onSubmit={(event) => {
              event.preventDefault();
              void sendQuestion();
            }}
          >
            <label className="sr-only" htmlFor="music-assistant-question">
              Pregunta para el asistente
            </label>
            <input
              id="music-assistant-question"
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder={
                pendingConvocationQuestion
                  ? "Escribe tu nombre tal como aparece en la lista…"
                  : "Pregunta por una convocatoria, fecha o canción…"
              }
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
            Para buscar convocatorias, se envían a la IA solo los servicios coincidentes; no letras
            ni enlaces.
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
