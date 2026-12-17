import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MusicAssistant } from "@/components/MusicAssistant";
import type { Service } from "@/lib/cfa-data";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/library-data", () => ({
  useLibraryPeople: () => ["Isaac", "Isaac Ortega", "A confirmar"],
}));
vi.mock("@/lib/tenant.functions", () => ({
  listGlobalSongs: vi.fn(async () => [
    {
      id: "catalog-song",
      name: "Canción del catálogo",
      source: "Grupo Global",
      lead: "Nombre de catálogo",
      note: "",
      link: "",
      lyrics: "Letra del catálogo",
      updatedAt: 0,
    },
  ]),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mockReplies(...replies: string[]) {
  const fetchMock = vi.fn();
  for (const reply of replies)
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ reply }) });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("MusicAssistant", () => {
  it("remembers the selected song across follow-ups and reloads without saving the lyrics", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json([
          {
            id: 123,
            trackName: "Libre Soy",
            artistName: "Barak",
            albumName: "Generación Radical",
            plainLyrics: "Texto privado de prueba",
          },
        ]),
      )
      .mockResolvedValueOnce(Response.json({ reply: "Encontré la versión de Barak." }))
      .mockResolvedValueOnce(Response.json({ reply: "Probemos una versión sencilla." }))
      .mockResolvedValueOnce(Response.json({ reply: "Para teclado, empieza así." }))
      .mockResolvedValueOnce(Response.json({ reply: "¿Qué canción quieres tocar?" }));
    vi.stubGlobal("fetch", fetchMock);
    const mount = () =>
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MusicAssistant rows={[]} year={2026} memoryKey="chat-test" />
        </QueryClientProvider>,
      );
    const open = async () => {
      fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
      await waitFor(() =>
        expect(screen.getByLabelText("Pregunta para el asistente")).toBeEnabled(),
      );
    };
    const send = (value: string) => {
      fireEvent.change(screen.getByLabelText("Pregunta para el asistente"), { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    };
    const view = mount();
    await open();
    send("puedes darme la letra de la cancion de libre soy de barak?");
    await screen.findByText("Encontré la versión de Barak.");
    const prompt = (index: number) => JSON.parse(fetchMock.mock.calls[index]?.[1].body).message;
    expect(prompt(1)).toContain("Libre Soy — Barak");
    expect(prompt(1)).toContain("Resultados disponibles: 1");
    expect(prompt(1)).toContain("Generación Radical");
    send("lestras conacordes");
    await screen.findByText("Probemos una versión sencilla.");
    expect(prompt(2)).toContain("Libre Soy — Barak");
    expect(prompt(2)).toContain("Pregunta: letra con acordes");
    expect(prompt(2)).toContain("sin acordes verificados");
    expect(sessionStorage.getItem("chat-test")).not.toContain("Texto privado");
    view.unmount();
    mount();
    await open();
    send("¿Y para teclado?");
    await screen.findByText("Para teclado, empieza así.");
    expect(prompt(3)).toContain("Libre Soy — Barak");
    expect(prompt(3)).toContain("Probemos una versión sencilla.");
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain("Texto privado");
    fireEvent.click(screen.getByRole("button", { name: "Nueva conversación" }));
    expect(sessionStorage.getItem("chat-test")).toBeNull();
    send("¿Qué acordes uso?");
    await screen.findByText("¿Qué canción quieres tocar?");
    expect(prompt(4)).not.toContain("Barak");
  });

  it("keeps the sourced lyrics available if the model returns no text", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json([
          {
            id: 123,
            trackName: "Libre Soy",
            artistName: "Barak",
            albumName: "En vivo",
            plainLyrics: "Verso de prueba",
          },
        ]),
      )
      .mockResolvedValueOnce(
        Response.json(
          { error: "El proveedor no devolvió una respuesta de texto" },
          { status: 502 },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MusicAssistant rows={[]} year={2026} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, {
      target: { value: "puedes darme la letras de la musica de libre soy de barak" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    fireEvent.click(await screen.findByText(/Libre Soy — Barak — En vivo/));
    expect(screen.getByText("Verso de prueba")).toBeVisible();
    expect(screen.getByRole("link", { name: "Ver registro en LRCLIB" })).toHaveAttribute(
      "href",
      "https://lrclib.net/api/get/123",
    );
    expect(fetchMock.mock.calls[1]?.[1].body).not.toContain("Verso de prueba");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("recognizes a misspelled roster name without inventing a convocation", async () => {
    const fetchMock = mockReplies(
      "¿Cuál es tu nombre en la lista?",
      "Todavía no hay fechas para esta persona.",
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            {
              date: "2026-12-06",
              content: { roles: [], voces: [], sections: [] },
            },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "en que fecha estoy convocado??" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    await screen.findByText(/¿Cuál es tu nombre/);
    fireEvent.change(input, { target: { value: "isac" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(await screen.findByText("Todavía no hay fechas para esta persona.")).toBeInTheDocument();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(
      /Isaac|isac|Canto de prueba|\bBajo\b|2026-12-06/i,
    );
  });

  it("asks for a name and answers a misspelled name from calendar data", async () => {
    const fetchMock = mockReplies(
      "¿Cuál es tu nombre, tal como aparece en la convocatoria?",
      "Revisa estas fechas.",
    );
    const service: Service = {
      roles: [
        { name: "Bajo", person: "Isaac Ortega" },
        { name: "Cajón Peruano", person: "Geremias Ortega" },
      ],
      voces: ["María López"],
      sections: [],
    };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            { date: "2026-12-06", content: service },
            {
              date: "2026-12-13",
              content: { roles: [], voces: ["Isaac Ortega"], sections: [] },
            },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "en que fecha estoy convocado??" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(
      await screen.findByText(/¿Cuál es tu nombre, tal como aparece en la convocatoria/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Isaac Ortega" })).not.toBeInTheDocument();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(
      /Isaac|isac|Canto de prueba|\bBajo\b|2026-12-06/i,
    );
    fireEvent.change(input, { target: { value: "isac" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    await screen.findByText("Revisa estas fechas.");
    expect(
      screen.getByRole("heading", { name: "Domingo 6 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Domingo 13 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Bajo")).toBeInTheDocument();
    expect(screen.getByText("Vocalista")).toBeInTheDocument();
    expect(screen.queryByText("Cajón Peruano")).not.toBeInTheDocument();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(
      /Isaac|isac|Canto de prueba|\bBajo\b|2026-12-06/i,
    );
  });

  it("resolves a partial name in the original convocation question locally", async () => {
    const fetchMock = mockReplies("Este es tu servicio.", "Tu repertorio aparece aquí.");
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            {
              date: "2026-12-06",
              content: {
                roles: [{ name: "Bajo", person: "Isaac Ortega" }],
                voces: [],
                sections: [
                  {
                    title: "ADORACIÓN",
                    songs: [
                      {
                        name: "Canto de prueba",
                        source: "",
                        lead: "",
                        note: "Tono Sol",
                        lyrics: "No mostrar letra",
                      },
                    ],
                  },
                ],
              },
            },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, {
      target: { value: "¿Para qué fecha estoy convocado? Me llamo isaac" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    await screen.findByText("Este es tu servicio.");
    expect(
      screen.getByRole("heading", { name: "Domingo 6 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Convocado específicamente como:")).toBeInTheDocument();
    expect(screen.getByText("Bajo")).toBeInTheDocument();
    expect(screen.getByText("Canto de prueba — Nota: Tono Sol")).toBeInTheDocument();
    expect(screen.queryByText("No mostrar letra")).not.toBeInTheDocument();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(
      /Isaac|isac|Canto de prueba|\bBajo\b|2026-12-06/i,
    );

    fireEvent.change(input, { target: { value: "cuales son las canciones" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(await screen.findByText("Tu repertorio aparece aquí.")).toBeInTheDocument();
    expect(screen.getAllByText("Canto de prueba — Nota: Tono Sol")).toHaveLength(2);
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(
      /Isaac|isac|Canto de prueba|\bBajo\b|2026-12-06/i,
    );
  });

  it.each(["hola", "¡Hola! ¿Cómo estás?", "Buenos días 👋", "Buenas tardes"])(
    "displays the model greeting and redirection for %s",
    async (greeting) => {
      const fetchMock = mockReplies(
        "¡Qué gusto verte por aquí!",
        "¿Te interesa practicar algún instrumento?",
      );
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MusicAssistant rows={[]} year={2026} />
        </QueryClientProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
      const input = await screen.findByLabelText("Pregunta para el asistente");
      const send = (value: string) => {
        fireEvent.change(input, { target: { value } });
        fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
      };
      send(greeting);
      expect(await screen.findByText("¡Qué gusto verte por aquí!")).toBeInTheDocument();
      send(greeting + " ¿Cómo cocinar arroz?");
      expect(
        await screen.findByText("¿Te interesa practicar algún instrumento?"),
      ).toBeInTheDocument();
      expect(fetchMock.mock.calls[0]?.[1].body).toContain(greeting);
      expect(fetchMock.mock.calls[1]?.[1].body).not.toContain("arroz");
    },
  );

  it.each([false, true])(
    "recovers a missing greeting without duplicating the turn (manual retry: %s)",
    async (manual) => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { error: "El proveedor no devolvió una respuesta de texto" },
            { status: 502 },
          ),
        );
      if (manual) fetchMock.mockResolvedValueOnce(Response.json({ reply: "  " }));
      fetchMock.mockResolvedValueOnce(Response.json({ reply: "¡Hola! ¿Qué vas a ensayar hoy?" }));
      vi.stubGlobal("fetch", fetchMock);
      render(
        <QueryClientProvider client={new QueryClient()}>
          <MusicAssistant rows={[]} year={2026} />
        </QueryClientProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
      const input = await screen.findByLabelText("Pregunta para el asistente");
      await waitFor(() => expect(input).toBeEnabled());
      fireEvent.change(input, { target: { value: "hola" } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
      if (manual) {
        const retry = await screen.findByRole("button", { name: "Reintentar" });
        expect(fetchMock).toHaveBeenCalledTimes(2);
        fireEvent.change(input, { target: { value: "Mi borrador" } });
        fireEvent.click(retry);
        expect(input).toHaveValue("Mi borrador");
      }
      expect(await screen.findByText("¡Hola! ¿Qué vas a ensayar hoy?")).toBeVisible();
      expect(screen.getAllByText("hola")).toHaveLength(1);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(manual ? 3 : 2);
      for (const [, request] of fetchMock.mock.calls) {
        expect(request.body).toContain("Saludo: hola");
        expect(request.body).not.toContain("Guía de navegación");
      }
    },
  );

  it("opens and closes without a handoff when motion is reduced", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MusicAssistant rows={[]} year={2026} />
      </QueryClientProvider>,
    );
    const toggle = screen.getByRole("button", { name: "Abrir asistente de música" });
    fireEvent.click(toggle);
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(document.querySelector(".cfa-chat-courier")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar asistente", exact: true }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("moves the same mascot to each new reply without leaving old avatars", async () => {
    mockReplies("Probá una progresión en Sol.", "En el bajo podés empezar con la raíz.");
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MusicAssistant rows={[]} year={2026} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = screen.getByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    const actor = container.querySelector(".music-assistant-traveling-mascot");
    expect(actor).toHaveAttribute("data-destination", "greeting");
    const submit = (question: string) => {
      fireEvent.change(input, { target: { value: question } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
      expect(actor).toHaveAttribute("data-destination", "thinking");
    };
    submit("¿Qué acordes toco?");
    await screen.findByText("Probá una progresión en Sol.");
    expect(actor).toHaveAttribute("data-destination", "answer-1");
    submit("¿Y con el bajo?");
    await screen.findByText("En el bajo podés empezar con la raíz.");
    expect(actor).toHaveAttribute("data-destination", "answer-3");
    expect(container.querySelectorAll(".chat-panel-mascot")).toHaveLength(1);
    expect(container.querySelector(".music-assistant-traveling-mascot")).toBe(actor);
    expect(container.querySelectorAll(".music-assistant-character-line[data-current-mascot-line]")).toHaveLength(1);
  });

  it("shows a service failure instead of a fallback greeting", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Servicio sin conexión")));
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MusicAssistant rows={[]} year={2026} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "hola" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Servicio sin conexión");
    const bubbles = container.querySelectorAll(".music-assistant-message.assistant");
    expect(bubbles).toHaveLength(1);
    expect(bubbles[0]).toHaveTextContent("¡Hola! Puedo ayudarte");
    expect(container.querySelector('.chat-panel-mascot[data-pose="speaking"]')).toBeNull();
  });

  it("keeps rejected turns and calendar details out of musical follow-ups and filters unrelated replies", async () => {
    const fetchMock = mockReplies(
      "Solo puedo ayudarte con música.",
      "Una quinta justa abarca siete semitonos.",
      "La capital de Francia es París.",
      "Solo puedo ayudarte con música o el calendario.",
      "FUERA_DE_TEMA",
      "Solo puedo ayudarte con consultas musicales.",
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            { date: "2026-12-06", content: { roles: [], voces: ["Isaac Ortega"], sections: [] } },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    const send = (value: string) => {
      fireEvent.change(input, { target: { value } });
      fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    };
    send("¿Cuál es la capital de Francia?");
    await screen.findByText(/Solo puedo ayudarte/);
    expect(fetchMock.mock.calls[0]?.[1].body).not.toContain("Francia");
    send("¿Qué es una quinta justa?");
    await screen.findByText(/siete semitonos/);
    send("¿Y en Fa?");
    await waitFor(() => expect(screen.getAllByText(/Solo puedo ayudarte/)).toHaveLength(2));
    expect(screen.queryByText(/París/)).toBeNull();
    expect(fetchMock.mock.calls[2]?.[1].body).toContain("siete semitonos");
    send("Explícame los acordes");
    await waitFor(() => expect(screen.getAllByText(/Solo puedo ayudarte/)).toHaveLength(3));
    expect(screen.queryByText(/FUERA_DE_TEMA/)).toBeNull();
    for (const [, request] of fetchMock.mock.calls) {
      expect(request.body).not.toMatch(/Isaac|Newton|París|2026-12-06/);
    }
  });

  it("answers music questions and gives a concrete guide to the page", async () => {
    const fetchMock = mockReplies(
      "La quinta justa de B es **F#**.",
      "Comienza por abrir una fecha del calendario.",
    );
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant rows={[]} year={2026} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "¿Cuál es la quinta justa de B?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(await screen.findByText("F#")).toBeInTheDocument();
    expect(container.querySelector(".music-assistant-markdown strong")?.textContent).toBe("F#");
    expect(fetchMock).toHaveBeenCalledOnce();

    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(request.body)) as { message: string };
    expect(body.message).toContain("Guía de navegación");

    fireEvent.change(input, { target: { value: "¿Cómo se usa esta página?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    expect(
      await screen.findByText("Comienza por abrir una fecha del calendario."),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls[1]?.[1].body).toContain("¿Cómo se usa esta página?");
  });

  it("prioritizes services matching a person's name and includes assignments and song notes without lyrics", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: "La lista incluye Canto de prueba." }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const service: Service = {
      roles: [{ name: "Bajo", person: "Isaac Ortega - Carlos Acuña" }],
      voces: ["María López"],
      sections: [
        {
          title: "ADORACIÓN",
          songs: [
            {
              name: "Canto de prueba",
              source: "CFA Music",
              lead: "Isaac Ortega - Rubén",
              note: "Tono Sol",
              lyrics: "Letra no enviada",
            },
          ],
        },
      ],
    };

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const question = "¿Qué canciones canta Isaac?";
    const rows = [
      { date: "2026-12-06", content: service },
      ...Array.from({ length: 60 }, (_, index) => ({
        date: `2026-${String((index % 12) + 1).padStart(2, "0")}-01`,
        content: {
          ...service,
          roles: [{ name: "Guitarra", person: `Otra persona ${index}` }],
          sections: [
            {
              ...service.sections[0]!,
              songs: [
                {
                  ...service.sections[0]!.songs[0]!,
                  name: `Canto adicional ${index} ${"repertorio ".repeat(4)}`,
                  lead: "Rubén",
                },
              ],
            },
          ],
        },
      })),
    ];
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant rows={rows} year={2026} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: question } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(await screen.findByText("La lista incluye Canto de prueba.")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(request.body)) as { message: string };
    expect(body.message).toContain(`Pregunta: ${question}`);
    expect(body.message).toContain("2026-12-06");
    expect(body.message).toContain("Bajo: Isaac Ortega");
    expect(body.message).not.toContain("Vocalistas: María López");
    expect(body.message).toContain(
      "Canto de prueba (CFA Music; responsable: Isaac Ortega; nota: Tono Sol)",
    );
    expect(body.message).not.toContain("Carlos Acuña");
    expect(body.message).not.toContain("Rubén");
    expect(body.message).not.toContain("Canción del catálogo (Grupo Global)");
    expect(body.message).not.toContain("Otra persona");
    expect(body.message).not.toContain("Nombre de catálogo");
    expect(body.message).not.toContain("Letra no enviada");
    expect(body.message).not.toContain("Letra del catálogo");
    expect(body.message.length).toBeLessThan(3_000);
    expect(request.body).not.toContain('"context"');
    expect(new TextEncoder().encode(String(request.body)).byteLength).toBeLessThan(6_000);
  });

  it("understands another natural way to ask for personal dates", async () => {
    const fetchMock = mockReplies("¿Cuál es tu nombre en la lista?", "Este es tu servicio.");
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            {
              date: "2026-12-06",
              content: {
                roles: [],
                voces: ["Isaac Ortega"],
                sections: [],
              },
            },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "¿Qué días canto?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    expect(await screen.findByText(/¿Cuál es tu nombre/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "Me llamo Isaac" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    expect(await screen.findByText("Este es tu servicio.")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Domingo 6 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Vocalista")).toBeInTheDocument();
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(
      /Isaac|isac|Canto de prueba|\bBajo\b|2026-12-06/i,
    );
  });

  it("prioritizes an explicitly requested date in the calendar context", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: "El servicio tiene **Canto especial**." }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const emptyService: Service = { roles: [], voces: [], sections: [] };
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            ...Array.from({ length: 20 }, (_, index) => ({
              date: `2026-01-${String(index + 1).padStart(2, "0")}`,
              content: emptyService,
            })),
            {
              date: "2026-12-06",
              content: {
                roles: [],
                voces: [],
                sections: [
                  {
                    title: "INICIO",
                    songs: [{ name: "Canto especial", source: "CFA", lead: "", note: "" }],
                  },
                ],
              },
            },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "¿Qué canciones hay el 6 de diciembre?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(request.body)) as { message: string };
    expect(body.message).toContain("2026-12-06");
    expect(body.message).toContain("Canto especial");
    expect(body.message).not.toContain("2026-01-01");
    expect(await screen.findByText("Canto especial")).toBeInTheDocument();
    expect(screen.getByText("Canto especial").closest("strong")).toBeInTheDocument();
  });

  it("keeps a long calendar question within the assistant request limits", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: "Encontré canciones en el calendario." }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const rows = Array.from({ length: 40 }, (_, index) => ({
      date: "2026-01-01",
      content: {
        roles: [],
        voces: [],
        sections: [
          {
            title: "ADORACIÓN",
            songs: [
              {
                name: `Canto ${index} ${"repertorio ".repeat(8)}`,
                source: "",
                lead: "",
                note: "",
                lyrics: "",
              },
            ],
          },
        ],
      },
    }));
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant rows={rows} year={2026} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "¿Qué canciones hay en el calendario?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(await screen.findByText("Encontré canciones en el calendario.")).toBeInTheDocument();
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(request.body)) as { message: string };
    expect(body.message.length).toBeLessThan(2_900);
    expect(new TextEncoder().encode(String(request.body)).byteLength).toBeLessThan(5_700);
  });
});
