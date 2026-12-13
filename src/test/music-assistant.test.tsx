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

describe("MusicAssistant", () => {
  it("recognizes a misspelled roster name without inventing a convocation", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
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

    expect(
      await screen.findByText(
        "Reconozco a Isaac Ortega, pero no aparece convocado en los servicios cargados de 2026.",
      ),
    ).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks for a name and answers a misspelled name from calendar data", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: "Isaac está convocado el 6 de diciembre como Bajo." }),
    });
    vi.stubGlobal("fetch", fetchMock);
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
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "isac" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    await screen.findByText("Encontré a Isaac Ortega en 2 servicios:");
    expect(
      screen.getByRole("heading", { name: "Domingo 6 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Domingo 13 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Bajo")).toBeInTheDocument();
    expect(screen.getByText("Vocalista")).toBeInTheDocument();
    expect(screen.queryByText("Cajón Peruano")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("resolves a partial name in the original convocation question locally", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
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

    await screen.findByText("Encontré a Isaac Ortega en 1 servicio:");
    expect(
      screen.getByRole("heading", { name: "Domingo 6 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Convocado específicamente como:")).toBeInTheDocument();
    expect(screen.getByText("Bajo")).toBeInTheDocument();
    expect(screen.getByText("Canto de prueba — Nota: Tono Sol")).toBeInTheDocument();
    expect(screen.queryByText("No mostrar letra")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: "cuales son las canciones" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(
      await screen.findByText("Estas son las canciones de tus servicios convocados:"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Canto de prueba — Nota: Tono Sol")).toHaveLength(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("declines questions unrelated to the CFA Música page without calling the AI", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant
          rows={[
            {
              date: "2026-12-06",
              content: { roles: [], voces: ["C"], sections: [] },
            },
          ]}
          year={2026}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "¿Cómo preparar un arroz con pollo?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(
      await screen.findByText(
        "Solo puedo ayudarte con temas de música y con esta página de CFA Música (calendario, convocatorias, canciones y cómo usarla).",
      ),
    ).toBeInTheDocument();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps rejected turns and calendar details out of musical follow-ups and filters unrelated replies", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ reply: "Una quinta justa abarca siete semitonos." }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ reply: "La capital de Francia es París." }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ reply: "FUERA_DE_TEMA" }) });
    vi.stubGlobal("fetch", fetchMock);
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
    send("¿Dónde nació Isaac Newton?");
    await screen.findByText(/Solo puedo ayudarte/);
    expect(fetchMock).not.toHaveBeenCalled();
    send("¿Qué es una quinta justa?");
    await screen.findByText(/siete semitonos/);
    send("¿Y en Fa?");
    await waitFor(() => expect(screen.getAllByText(/Solo puedo ayudarte/)).toHaveLength(2));
    expect(screen.queryByText(/París/)).toBeNull();
    expect(fetchMock.mock.calls[1]?.[1].body).toContain("siete semitonos");
    send("Explícame los acordes");
    await waitFor(() => expect(screen.getAllByText(/Solo puedo ayudarte/)).toHaveLength(3));
    expect(screen.queryByText(/FUERA_DE_TEMA/)).toBeNull();
    for (const [, request] of fetchMock.mock.calls) {
      expect(request.body).not.toMatch(/Isaac|Newton|París|2026-12-06/);
    }
  });

  it("answers music questions and gives a concrete guide to the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: "La quinta justa de B es **F#**." }),
    });
    vi.stubGlobal("fetch", fetchMock);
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
    expect(await screen.findByText("Guía rápida de CFA Música:")).toBeInTheDocument();
    expect(screen.getByText(/las flechas para cambiar de mes/)).toBeInTheDocument();
    expect(screen.getByText("Año completo:")).toBeInTheDocument();
    expect(screen.getByText("Playback:")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledOnce();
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
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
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
    expect(await screen.findByText("Encontré a Isaac Ortega en 1 servicio:")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Domingo 6 de Diciembre 2026" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Vocalista")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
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
