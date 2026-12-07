import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MessageCircle, Send, X } from "lucide-react";
import { longDate, parseDate, type Service } from "@/lib/cfa-data";
import { useLibraryPeople, type LibrarySong } from "@/lib/library-data";
import { listGlobalSongs } from "@/lib/tenant.functions";

const ASSISTANT_URL = "https://cfa-musicas-ai.aortegaalbares.workers.dev/chat";
const MAX_QUESTION_LENGTH = 500;
const MAX_CONTEXT_LENGTH = 2_200;
const MAX_MESSAGE_LENGTH = 2_900;
const MAX_REQUEST_BYTES = 5_700;
const MAX_SCHEDULE_LENGTH = 1_500;

type ServiceRow = { date: string; content: Service };
type ConvocationSong = { name: string; note: string };
type ConvocationDetail = { date: string; assignments: string[]; songs: ConvocationSong[] };
type ChatMessage = {
  role: "assistant" | "user";
  content: string;
  convocations?: ConvocationDetail[];
  showAssignments?: boolean;
};

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es")
    .replace(/\s+/g, " ")
    .trim();
}

function splitPeople(value: string): string[] {
  return value
    .split(/\s+(?:[-–—/&])\s+|\s*,\s*|\s+(?:y|and)\s+/i)
    .map((person) => person.trim())
    .filter((person) => person && !/^(?:a confirmar|por confirmar|sin asignar)$/i.test(person));
}

function words(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function isOneEditApart(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1 || Math.min(left.length, right.length) < 4)
    return false;
  let leftIndex = 0;
  let rightIndex = 0;
  let edits = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      leftIndex += 1;
      rightIndex += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (left.length > right.length) leftIndex += 1;
    else if (right.length > left.length) rightIndex += 1;
    else {
      leftIndex += 1;
      rightIndex += 1;
    }
  }
  return edits + Number(leftIndex < left.length || rightIndex < right.length) <= 1;
}

function matchesPersonWord(queryWord: string, personWord: string): boolean {
  return (
    queryWord === personWord ||
    (queryWord.length >= 3 && personWord.startsWith(queryWord)) ||
    isOneEditApart(personWord, queryWord)
  );
}

function isSamePerson(assignment: string, selectedPerson: string): boolean {
  const assignmentWords = words(assignment);
  const selectedWords = words(selectedPerson);
  if (assignmentWords.length === 0 || selectedWords.length === 0) return false;

  const firstNamesMatch = matchesPersonWord(assignmentWords[0], selectedWords[0]);
  if (!firstNamesMatch) return false;
  if (assignmentWords.length === 1 || selectedWords.length === 1) return true;

  return matchesPersonWord(
    assignmentWords[assignmentWords.length - 1],
    selectedWords[selectedWords.length - 1],
  );
}

function isMentionedPerson(name: string, question: string): boolean {
  const personName = normalizeText(name);
  if (!personName) return false;
  const normalizedQuestion = normalizeText(question);
  if (normalizedQuestion.includes(personName)) return true;
  const personWords = words(personName);
  const questionWords = words(normalizedQuestion);
  return personWords.some((personWord) =>
    questionWords.some((questionWord) => matchesPersonWord(questionWord, personWord)),
  );
}

function uniquePeople(people: string[]): string[] {
  return [...new Map(people.map((person) => [normalizeText(person), person])).values()].sort(
    (a, b) => a.localeCompare(b, "es"),
  );
}

function getPeople(rows: ServiceRow[], year: number, libraryPeople: string[]): string[] {
  const people = rows
    .filter((row) => row.date.startsWith(`${year}-`))
    .flatMap((row) => [
      ...row.content.roles.flatMap((role) => splitPeople(role.person)),
      ...row.content.voces.flatMap((voice) => splitPeople(voice)),
      ...row.content.sections.flatMap((section) =>
        section.songs.flatMap((song) => splitPeople(song.lead)),
      ),
    ])
    .concat(libraryPeople.flatMap((person) => splitPeople(person)));
  return uniquePeople(people);
}

function getAssignedPeople(rows: ServiceRow[], year: number): string[] {
  return uniquePeople(
    rows
      .filter((row) => row.date.startsWith(`${year}-`))
      .flatMap((row) => [
        ...row.content.roles.flatMap((role) => splitPeople(role.person)),
        ...row.content.voces.flatMap((voice) => splitPeople(voice)),
      ]),
  );
}

function findPersonMatches(value: string, people: string[]): string[] {
  const queryWords = words(value);
  if (queryWords.length === 0) return [];
  const scored = people.map((person) => {
    const personWords = words(person);
    const score = queryWords.filter((queryWord) =>
      personWords.some((personWord) => matchesPersonWord(queryWord, personWord)),
    ).length;
    return { person, score };
  });
  const bestScore = Math.max(0, ...scored.map(({ score }) => score));
  const bestMatches = scored
    .filter(({ score }) => score > 0 && score === bestScore)
    .map(({ person }) => person);
  return bestMatches.filter(
    (person) =>
      !bestMatches.some(
        (other) => other !== person && normalizeText(other).startsWith(`${normalizeText(person)} `),
      ),
  );
}

function getConvocationDetails(
  rows: ServiceRow[],
  year: number,
  personName: string,
): ConvocationDetail[] {
  return rows
    .filter((row) => row.date.startsWith(`${year}-`))
    .flatMap((row) => {
      const roles = row.content.roles
        .filter((role) =>
          splitPeople(role.person).some((person) => isSamePerson(person, personName)),
        )
        .map((role) => role.name.trim() || "Instrumentista");
      const isVocalist = row.content.voces.some((voice) =>
        splitPeople(voice).some((person) => isSamePerson(person, personName)),
      );
      if (roles.length === 0 && !isVocalist) return [];

      const songs = row.content.sections.flatMap((section) =>
        section.songs
          .filter((song) => song.name.trim())
          .map((song) => ({
            name: song.name.trim(),
            note: song.note.trim(),
          })),
      );
      const assignments = [...new Set([...roles, ...(isVocalist ? ["Vocalista"] : [])])];
      return [{ date: longDate(parseDate(row.date)), assignments, songs }];
    });
}

function isConvocationLookup(question: string): boolean {
  return /\b(convocad\w*|asignad\w*|me toca|mi turno|mi convocatoria|mi servicio)\b/.test(
    normalizeText(question),
  );
}

function isSongLookup(question: string): boolean {
  return /\b(cancion(?:es)?|temas|repertorio)\b/.test(normalizeText(question));
}

function isPageRelatedQuestion(
  question: string,
  people: string[],
  rows: ServiceRow[],
  catalogSongs: LibrarySong[],
): boolean {
  const normalizedQuestion = normalizeText(question);
  if (
    /\b(cfa|calendario|servicios?|convocad\w*|asignad\w*|roles?|instrumentistas?|vocalistas?|voces|cancion(?:es)?|temas|repertorio|listas?|fechas?)\b/.test(
      normalizedQuestion,
    )
  ) {
    return true;
  }

  if (people.some((person) => isMentionedPerson(person, question))) return true;

  const pageEntries = [
    ...rows.flatMap((row) => [
      ...row.content.roles.map((role) => role.name),
      ...row.content.sections.flatMap((section) => [
        section.title,
        ...section.songs.map((song) => song.name),
      ]),
    ]),
    ...catalogSongs.map((song) => song.name),
  ];
  return pageEntries.some((entry) => {
    const normalizedEntry = normalizeText(entry);
    return normalizedEntry.length >= 5 && normalizedQuestion.includes(normalizedEntry);
  });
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
      ...row.content.roles.flatMap((role) => splitPeople(role.person)),
      ...row.content.voces.flatMap((voice) => splitPeople(voice)),
      ...row.content.sections.flatMap((section) =>
        section.songs.flatMap((song) => splitPeople(song.lead)),
      ),
    ];
    return people.some((person) => isMentionedPerson(person, question));
  });
  const filterToMentionedPerson = matchingRows.length > 0;
  const contextRows = matchingRows.length ? matchingRows : yearRows;
  const repertoireRows = contextRows;
  const prioritizedRows = contextRows;
  const schedule = prioritizedRows.flatMap((row) => {
    const rolesText = row.content.roles
      .flatMap((role) => {
        const assignedPeople = splitPeople(role.person).filter(
          (person) => !filterToMentionedPerson || isMentionedPerson(person, question),
        );
        if (filterToMentionedPerson && assignedPeople.length === 0) return [];
        if (!role.name.trim() && !role.person.trim()) return [];
        return [
          `${role.name.trim() || "Rol"}: ${assignedPeople.join(", ") || role.person.trim() || "A confirmar"}`,
        ];
      })
      .join(", ");
    const vocesText = row.content.voces
      .flatMap((voice) => splitPeople(voice))
      .filter((person) => !filterToMentionedPerson || isMentionedPerson(person, question))
      .join(", ");
    const sections = row.content.sections.flatMap((section) => {
      const songs = section.songs
        .filter((song) => song.name.trim())
        .map((song) => {
          const responsiblePeople = splitPeople(song.lead).filter(
            (person) => !filterToMentionedPerson || isMentionedPerson(person, question),
          );
          const details = [
            song.source.trim(),
            responsiblePeople.length ? `responsable: ${responsiblePeople.join(", ")}` : "",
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
  const libraryPeople = useLibraryPeople();
  const people = getPeople(rows, year, libraryPeople);
  const assignedPeople = getAssignedPeople(rows, year);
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
        "¡Hola! Solo respondo preguntas relacionadas con esta página de CFA Música: convocatorias, roles, voces, canciones y notas del calendario.",
    },
  ]);
  const [error, setError] = useState("");

  async function sendQuestion(rawMessage = question) {
    const message = rawMessage.trim();
    if (!message || sending) return;

    const isConvocationQuestion = isConvocationLookup(message);
    if (
      !pendingConvocationQuestion &&
      isConvocationQuestion &&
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
            "¿Cuál es tu nombre, tal como aparece en la convocatoria? Escríbelo en el campo de abajo.",
        },
      ]);
      return;
    }

    if (pendingConvocationQuestion || isConvocationQuestion) {
      const assignedMatches = findPersonMatches(message, assignedPeople);
      const personMatches =
        assignedMatches.length > 0 ? assignedMatches : findPersonMatches(message, people);
      if (personMatches.length > 1) {
        setQuestion("");
        setPendingConvocationQuestion(pendingConvocationQuestion || message);
        setMessages((current) => [
          ...current,
          { role: "user", content: message },
          {
            role: "assistant",
            content: `Encontré varios nombres parecidos: ${personMatches.join(", ")}. Escribe el nombre completo para distinguirlos.`,
          },
        ]);
        return;
      }

      const personName = personMatches[0];
      if (!personName) {
        setQuestion("");
        setMessages((current) => [
          ...current,
          { role: "user", content: message },
          {
            role: "assistant",
            content:
              "No reconocí ese nombre en la lista. Prueba con otra parte del nombre o con el nombre completo.",
          },
        ]);
        return;
      }

      const convocations = getConvocationDetails(rows, year, personName);
      setQuestion("");
      setPendingConvocationQuestion("");
      setError("");
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        {
          role: "assistant",
          content:
            convocations.length > 0
              ? `Encontré a ${personName} en ${convocations.length} ${convocations.length === 1 ? "servicio" : "servicios"}:`
              : `Reconozco a ${personName}, pero no aparece convocado en los servicios cargados de ${year}.`,
          ...(convocations.length > 0 ? { convocations } : {}),
        },
      ]);
      return;
    }

    const previousConvocations = [...messages]
      .reverse()
      .find((item) => item.role === "assistant" && item.convocations)?.convocations;
    if (isSongLookup(message) && previousConvocations) {
      const servicesWithSongs = previousConvocations.filter((service) => service.songs.length > 0);
      setQuestion("");
      setError("");
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        {
          role: "assistant",
          content:
            servicesWithSongs.length > 0
              ? "Estas son las canciones de tus servicios convocados:"
              : "No hay canciones cargadas en los servicios de tu convocatoria.",
          ...(servicesWithSongs.length > 0
            ? { convocations: servicesWithSongs, showAssignments: false }
            : {}),
        },
      ]);
      return;
    }

    if (!isPageRelatedQuestion(message, people, rows, catalogQuery.data ?? [])) {
      setQuestion("");
      setError("");
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        {
          role: "assistant",
          content:
            "Solo puedo responder preguntas relacionadas con esta página de CFA Música, como convocatorias, roles, voces, canciones y notas del calendario.",
        },
      ]);
      return;
    }

    setQuestion("");
    setError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setSending(true);

    try {
      const context = buildContext(rows, year, catalogQuery.data ?? [], message);
      const prompt = [
        "Responde en español usando solo los datos incluidos. Si preguntan por una persona, indica cada fecha/servicio y su rol o voz; incluye canciones y notas pertinentes. Si hay varias personas con el mismo nombre, acláralo. No inventes datos ni afirmes que no hay convocatorias si el contexto indica que se truncó.",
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
            {messages.map((item, index) =>
              item.convocations ? (
                <article
                  key={`${item.role}-${index}`}
                  className="music-assistant-message assistant music-assistant-convocations"
                >
                  <p className="music-assistant-convocations-intro">{item.content}</p>
                  {item.convocations.map((service, serviceIndex) => (
                    <section
                      key={`${service.date}-${serviceIndex}`}
                      className="music-assistant-convocation"
                    >
                      <h3>{service.date}</h3>
                      {item.showAssignments !== false && (
                        <div className="music-assistant-assignment">
                          <span>Convocado específicamente como:</span>
                          <div>
                            {service.assignments.map((assignment) => (
                              <strong key={assignment}>{assignment}</strong>
                            ))}
                          </div>
                        </div>
                      )}
                      {service.songs.length > 0 && (
                        <div className="music-assistant-songs">
                          <span>Canciones del servicio</span>
                          <ul>
                            {service.songs.map((song, songIndex) => (
                              <li key={`${song.name}-${songIndex}`}>
                                {song.name}
                                {song.note ? ` — Nota: ${song.note}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  ))}
                </article>
              ) : (
                <p key={`${item.role}-${index}`} className={`music-assistant-message ${item.role}`}>
                  {item.content}
                </p>
              ),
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
            Solo se responden preguntas sobre esta página. Las convocatorias se consultan
            localmente; no se envían letras ni enlaces.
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
