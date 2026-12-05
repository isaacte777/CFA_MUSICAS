import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MusicAssistant } from "@/components/MusicAssistant";
import type { Service } from "@/lib/cfa-data";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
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
  it("sends the question and public calendar repertoire without lyrics or musician names", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ reply: "La lista incluye Canto de prueba." }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const service: Service = {
      roles: [{ name: "Bajo", person: "Nombre privado" }],
      voces: [],
      sections: [
        {
          title: "ADORACIÓN",
          songs: [
            {
              name: "Canto de prueba",
              source: "CFA Music",
              lead: "Nombre privado",
              note: "",
              lyrics: "Letra no enviada",
            },
          ],
        },
      ],
    };

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MusicAssistant rows={[{ date: "2026-12-06", content: service }]} year={2026} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir asistente de música" }));
    const input = await screen.findByLabelText("Pregunta para el asistente");
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, {
      target: { value: "¿Qué canción se canta el 6 de diciembre?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pregunta" }));

    expect(await screen.findByText("La lista incluye Canto de prueba.")).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(request.body)) as { message: string };
    expect(body.message).toContain("Pregunta: ¿Qué canción se canta el 6 de diciembre?");
    expect(body.message).toContain("2026-12-06");
    expect(body.message).toContain("Canto de prueba (CFA Music)");
    expect(body.message).toContain("Canción del catálogo (Grupo Global)");
    expect(body.message).not.toContain("Nombre privado");
    expect(body.message).not.toContain("Nombre de catálogo");
    expect(body.message).not.toContain("Letra no enviada");
    expect(body.message).not.toContain("Letra del catálogo");
    expect(request.body).not.toContain('"context"');
    expect(new TextEncoder().encode(String(request.body)).byteLength).toBeLessThan(6_000);
  });
});
