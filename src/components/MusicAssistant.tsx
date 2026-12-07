import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, MessageCircle, Music2, Send, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { longDate, MONTHS, parseDate, type Service } from "@/lib/cfa-data";
import { useLibraryPeople, type LibrarySong } from "@/lib/library-data";
import { listGlobalSongs } from "@/lib/tenant.functions";

const ASSISTANT_URL = "https://cfa-musicas-ai.aortegaalbares.workers.dev/chat";
const MAX_QUESTION_LENGTH = 500;
const MAX_CONTEXT_LENGTH = 1_600;
const MAX_MESSAGE_LENGTH = 2_900;
const MAX_REQUEST_BYTES = 5_700;
const MAX_SCHEDULE_LENGTH = 1_300;
const MAX_HISTORY_LENGTH = 700;
const RECENT_MESSAGE_COUNT = 6;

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

  const firstNamesMatch = matchesPersonWord(assignmentWords[0]!, selectedWords[0]!);
  if (!firstNamesMatch) return false;
  if (assignmentWords.length === 1 || selectedWords.length === 1) return true;

  return matchesPersonWord(
    assignmentWords[assignmentWords.length - 1]!,
    selectedWords[selectedWords.length - 1]!,
  );
}

function isMentionedPerson(name: string, question: string): boolean {
  const personName = normalizeText(name);
  if (personName.length < 3) return false;
  const normalizedQuestion = normalizeText(question);
  if (normalizedQuestion.includes(personName)) return true;
  const personWords = words(personName);
  const questionWords = words(normalizedQuestion);
  return personWords.some(
    (personWord) =>
      personWord.length >= 3 &&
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
  const normalized = normalizeText(question);
  return (
    /\b(convocad\w*|asignad\w*|me toca|me tocan|mi turno|mis turnos|mi convocatoria|mis convocatorias|mi servicio|mis servicios|mis fechas)\b/.test(
      normalized,
    ) ||
    /\b(?:cuando|que dias?|que fechas?|en que fechas?)\s+(?:me\s+)?(?:toco|canto|participo|sirvo)\b/.test(
      normalized,
    )
  );
}

function isSongLookup(question: string): boolean {
  return /\b(cancion(?:es)?|temas|repertorio|que (?:tocamos|cantamos|toco|canto))\b/.test(
    normalizeText(question),
  );
}

function isMentionedDate(date: string, question: string): boolean {
  const normalized = normalizeText(question);
  const parsed = parseDate(date);
  const day = parsed.getDate();
  const month = parsed.getMonth() + 1;
  const monthName = normalizeText(MONTHS[parsed.getMonth()] ?? "");
  return (
    normalized.includes(date) ||
    normalized.includes(monthName) ||
    new RegExp(`\\b${day}\\s+de\\s+${monthName}\\b`).test(normalized) ||
    new RegExp(`\\b${day}[/-]${month}\\b`).test(normalized)
  );
}

const MUSIC_TOPIC_PATTERN =
  /\b(music\w*|musica\w*|cancion\w*|canto\w*|cantar|voz|voces|vocal\w*|acordes?|escalas?|notas?|intervalos?|quinta|cuarta|tercera|segunda|sexta|septima|octava|tonica|dominante|subdominante|tonalidad\w*|tono|tonos|semitono\w*|transpo\w*|capo|cejilla|mayor|menor|sostenid\w*|bemol\w*|armoni\w*|melodi\w*|ritmo\w*|compas\w*|tempo|bpm|metronomo|pentagrama|partitura\w*|solfeo|arpegio\w*|progresion\w*|cifrado|guitarra\w*|bajo|bateria|piano|teclado\w*|violin\w*|ukelele|saxo\w*|trompeta\w*|instrument\w*|alabanza\w*|adoracion|himno\w*|coro\w*|worship|letra\w*|chords?|scales?|key)\b/;
const MUSIC_NOTE_PATTERN =
  /(?:^|\s)(?:do|re|mi|fa|sol|la|si|[a-g])(?:#|b|m|maj|7|sus|dim)?(?=\s|$|[?.,!])/i;
const SITE_TOPIC_PATTERN =
  /\b(pagina|sitio|web|app|aplicacion|asistente|administra\w*|admin|iniciar sesion|contrasena|correo|cuenta|editar|agregar|eliminar|guardar|imprimir|zoom|buscar|filtro\w*|mes|meses|ano|sabados?|domingos?|ayuda|interfaz|pantalla|boton|como (?:uso|usar|funciona|se usa) (?:la )?(?:pagina|web|app|aplicacion|asistente))\b/;

function isMusicOrSiteQuestion(question: string): boolean {
  const normalized = normalizeText(question);
  if (MUSIC_TOPIC_PATTERN.test(normalized) || SITE_TOPIC_PATTERN.test(normalized)) return true;
  return (
    /\b(acorde|nota|tono|escala|grado)\b/.test(normalized) ||
    (MUSIC_NOTE_PATTERN.test(question) && /\b(de|en)\b/.test(normalized) && normalized.length < 80)
  );
}

function isWebsiteGuideQuestion(question: string): boolean {
  const normalized = normalizeText(question);
  return (
    /\b(como (?:puedo )?usar|como uso|como se usa|como funciona|navegar|guia)\b/.test(normalized) &&
    /\b(pagina|sitio|web|app|aplicacion|asistente)\b/.test(normalized)
  );
}

const WEBSITE_GUIDE_RESPONSE = [
  "**Guía rápida de CFA Música:**",
  "- **Calendario:** usa las flechas para cambiar de mes, **Hoy** para volver al mes actual y **Sábados/Domingos** para filtrar. Selecciona una fecha para abrir su lista.",
  "- **Año completo:** revisa todos los meses; usa las flechas para cambiar de año y selecciona una fecha para abrir su lista.",
  "- **Repertorio:** cambia entre **Canciones** y **Convocados**. En Canciones puedes buscar por nombre, artista o voz.",
  "- **Playback:** abre esa pestaña y sigue las opciones de acceso para administrador o músico.",
  "- **Imprimir una lista:** abre una fecha del calendario y usa la opción de impresión de esa vista para imprimirla o guardarla como PDF. Para crear o editar listas necesitas iniciar sesión como administrador desde **Administrar**.",
].join("\n\n");

function isPageRelatedQuestion(
  question: string,
  people: string[],
  rows: ServiceRow[],
  catalogSongs: LibrarySong[],
): boolean {
  const normalizedQuestion = normalizeText(question);
  if (isMusicOrSiteQuestion(question)) return true;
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
  const personRows = yearRows.filter((row) => {
    const people = [
      ...row.content.roles.flatMap((role) => splitPeople(role.person)),
      ...row.content.voces.flatMap((voice) => splitPeople(voice)),
      ...row.content.sections.flatMap((section) =>
        section.songs.flatMap((song) => splitPeople(song.lead)),
      ),
    ];
    return people.some((person) => isMentionedPerson(person, question));
  });
  const matchingRows = yearRows.filter(
    (row) => personRows.includes(row) || isMentionedDate(row.date, question),
  );
  const filterToMentionedPerson = personRows.length > 0;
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

  return `${header}\n\nCalendario${matchingRows.length ? `; servicios relacionados con la consulta (${matchingRows.length})` : ""}:\n${scheduleLines.join("\n")}${repertoireHeader}${repertoireText || "No hay canciones cargadas."}${omittedNote}${matchingNote}`;
}

function AssistantText({ content }: { content: string }) {
  return (
    <div className="music-assistant-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children, ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function recentHistory(messages: ChatMessage[]): string {
  const history = messages
    .slice(-RECENT_MESSAGE_COUNT)
    .map((item) => `${item.role === "user" ? "Usuario" : "Asistente"}: ${item.content}`)
    .join("\n");
  return history.length > MAX_HISTORY_LENGTH ? history.slice(-MAX_HISTORY_LENGTH) : history;
}

function buildPrompt(
  message: string,
  context: string,
  history: string,
  includeHistory = true,
): string {
  const instructions =
    "Eres el asistente de CFA Música. Responde en español a preguntas relacionadas con la música (teoría, instrumentos, canciones, ritmo, canto y alabanza) y con esta página web (calendario, convocatorias, fechas, roles, repertorio y cómo usarla). Para preguntas de música general, no uses el contexto del calendario. Para datos de la página, usa solo el contexto incluido y no inventes nombres, fechas ni canciones. Guía de navegación: en Calendario, las flechas cambian de mes, Hoy vuelve al mes actual, los filtros muestran sábados o domingos y al seleccionar una fecha se abre su lista. Año completo muestra todos los meses y sus fechas. Repertorio tiene las secciones Canciones y Convocados, además de búsqueda de canciones. Playback ofrece acceso a sus controles. Para imprimir una lista o guardarla como PDF, abre una fecha del calendario y usa la opción de impresión dentro de esa vista; Administrar abre el inicio de sesión para quienes tienen permisos. Si preguntan por temas ajenos a la música y a esta página, explica amablemente que solo puedes ayudar con esos dos temas. Si falta un dato indispensable, haz una pregunta breve. Usa Markdown sencillo.";
  return [
    instructions,
    includeHistory && history ? `Conversación reciente:\n${history}` : "",
    context,
    `Pregunta: ${message}`,
  ]
    .filter(Boolean)
    .join("\n\n");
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
        "¡Hola! Puedo ayudarte con preguntas de música y sobre esta página de CFA Música: convocatorias, roles, voces, canciones y notas del calendario.",
    },
  ]);
  const [error, setError] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const container = messagesRef.current;
    if (open && container) container.scrollTop = container.scrollHeight;
  }, [error, messages, open, sending]);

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
      const personSearchText = pendingConvocationQuestion
        ? message.replace(/^(?:hola[,!\s]*)?(?:me llamo|mi nombre es|soy)\s+/i, "").trim()
        : message;
      const assignedMatches = findPersonMatches(personSearchText, assignedPeople);
      const personMatches =
        assignedMatches.length > 0 ? assignedMatches : findPersonMatches(personSearchText, people);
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

    if (isWebsiteGuideQuestion(message)) {
      setQuestion("");
      setError("");
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        { role: "assistant", content: WEBSITE_GUIDE_RESPONSE },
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
            "Solo puedo ayudarte con temas de música y con esta página de CFA Música (calendario, convocatorias, canciones y cómo usarla).",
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
      const history = recentHistory(messages);
      let prompt = buildPrompt(message, context, history);
      if (prompt.length > MAX_MESSAGE_LENGTH && history) {
        prompt = buildPrompt(message, context, history, false);
      }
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
            <div className="music-assistant-identity">
              <span className="music-assistant-symbol" aria-hidden="true">
                <Music2 />
              </span>
              <div>
                <h2 id="music-assistant-title">Asistente CFA Música</h2>
                <p>Calendario {year} y ayuda musical</p>
              </div>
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
          <div className="music-assistant-messages" aria-live="polite" ref={messagesRef}>
            {messages.map((item, index) =>
              item.convocations ? (
                <article
                  key={`${item.role}-${index}`}
                  className="music-assistant-message assistant music-assistant-convocations"
                >
                  <div className="music-assistant-convocations-intro">
                    <AssistantText content={item.content} />
                  </div>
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
              ) : item.role === "assistant" ? (
                <div key={`${item.role}-${index}`} className="music-assistant-message assistant">
                  <AssistantText content={item.content} />
                </div>
              ) : (
                <p key={`${item.role}-${index}`} className="music-assistant-message user">
                  {item.content}
                </p>
              ),
            )}
            {messages.length === 1 && !sending && (
              <div className="music-assistant-suggestions" aria-label="Preguntas sugeridas">
                <button
                  type="button"
                  onClick={() => void sendQuestion("¿En qué fechas estoy convocado?")}
                >
                  <CalendarDays aria-hidden="true" />
                  Mis convocatorias
                </button>
                <button
                  type="button"
                  onClick={() => void sendQuestion("¿Qué canciones hay en el calendario?")}
                >
                  <Music2 aria-hidden="true" />
                  Canciones del calendario
                </button>
              </div>
            )}
            {sending && (
              <div
                className="music-assistant-message assistant music-assistant-thinking"
                role="status"
              >
                <span>Preparando respuesta</span>
                <span className="music-assistant-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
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
              ref={inputRef}
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder={
                pendingConvocationQuestion
                  ? "Escribe tu nombre tal como aparece en la lista…"
                  : "Pregunta sobre música, canciones o la página…"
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
            Responde sobre música y sobre esta página. Las convocatorias se consultan localmente; no
            se envían letras ni enlaces.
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
