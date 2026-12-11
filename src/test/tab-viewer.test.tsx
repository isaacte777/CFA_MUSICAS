import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { TabViewer } from "@/components/tab/TabViewer";
import { parseSongsterr, parseSongsterrJson } from "@/lib/tab";
import { DEMO_SONGSTERR } from "@/lib/tab/demo";

beforeAll(() => {
  // jsdom no implementa scrollIntoView y el visor lo usa al navegar por compases.
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(cleanup);

function renderDemo() {
  return render(<TabViewer score={parseSongsterr(DEMO_SONGSTERR)} />);
}

function measure(name: string) {
  return screen.getByRole("article", { name });
}

describe("visor de tablatura", () => {
  it("muestra la cabecera de la canción y sus datos", () => {
    renderDemo();
    expect(
      screen.getByRole("heading", { level: 1, name: "Demo de tablatura" }),
    ).toBeInTheDocument();
    expect(screen.getByText("CFA Músicas")).toBeInTheDocument();
    expect(screen.getAllByText(/96 BPM/).length).toBeGreaterThan(0);
    expect(screen.getByText(/2 cambios/)).toBeInTheDocument();
    expect(screen.getAllByText(/B minor/).length).toBeGreaterThan(0);
  });

  it("lista las pistas y permite cambiar de pista", () => {
    renderDemo();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(
      expect.arrayContaining(["Guitarra principal", "Bajo", "Batería"]),
    );

    fireEvent.click(screen.getByRole("tab", { name: /Batería/ }));
    expect(screen.getByRole("tab", { name: /Batería/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Batería", { selector: ".tabv-track-title" })).toBeInTheDocument();
    const drumLabels = [...measure("Compás 1").querySelectorAll(".tabv-string-label--drum")].map(
      (node) => node.textContent,
    );
    expect(drumLabels).toEqual(expect.arrayContaining(["BD", "SD", "HH"]));
  });

  it("dibuja trastes, técnicas y cambios de compás", () => {
    renderDemo();
    const first = measure("Compás 1");
    expect(within(first).getByText("4/4")).toBeInTheDocument();
    expect(
      [...first.querySelectorAll(".tabv-fret")].map((node) => node.textContent).sort(),
    ).toEqual(["0", "0", "2", "4"]);

    const second = measure("Compás 2");
    expect(within(second).getAllByText("PM")).toHaveLength(2);
    expect(within(second).getByText("b1")).toBeInTheDocument();
    expect(within(second).getByText("~")).toBeInTheDocument();

    const third = measure("Compás 3");
    expect(within(third).getByText("3/4")).toBeInTheDocument();
    expect(within(third).getByText("104 BPM")).toBeInTheDocument();
    expect(within(third).getAllByText("↗")).toHaveLength(2);
    expect(within(third).getByText("×")).toBeInTheDocument();
    expect(within(measure("Compás 4")).getByText("2/4")).toBeInTheDocument();
  });

  it("resalta y navega entre compases", () => {
    renderDemo();
    const firstNumber = screen.getByRole("button", { name: "1" });
    expect(firstNumber).toHaveAttribute("aria-current", "true");

    fireEvent.click(within(measure("Compás 3")).getByRole("button", { name: "3" }));
    expect(screen.getByRole("button", { name: "3" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "1" })).not.toHaveAttribute("aria-current");

    fireEvent.click(screen.getByRole("button", { name: "Compás siguiente" }));
    expect(screen.getByRole("button", { name: "4" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Compás siguiente" })).toBeDisabled();

    fireEvent.change(screen.getByRole("combobox", { name: "Saltar a un compás" }), {
      target: { value: "2" },
    });
    expect(screen.getByRole("button", { name: "2" })).toHaveAttribute("aria-current", "true");
  });

  it("anuncia cuando el JSON solo trae metadatos", () => {
    const score = parseSongsterr({
      song: {
        songId: 1,
        revisionId: 2,
        title: "Solo metadatos",
        artist: "Artista",
        tempo: { tempo: { bpm: 90, type: 4, position: 0 } },
      },
      tracks: [{ partId: 0, name: "Guitarra", instrument: "Distortion Guitar", instrumentId: 30 }],
    });
    render(<TabViewer score={score} />);
    expect(
      screen.getByText(/solo contiene metadatos/i, { selector: ".tabv-notice" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/no tiene pistas con compases/i)).toBeInTheDocument();
    expect(screen.getByText("3 avisos del archivo")).toBeInTheDocument();
  });
});

const REAL_PATH = path.resolve(process.cwd(), "hossana_project/songsterr_585250_all_parts.json");

describe.skipIf(!existsSync(REAL_PATH))("visor de tablatura con Hossana", () => {
  it("dibuja los 200 compases de la pista principal", () => {
    const score = parseSongsterrJson(readFileSync(REAL_PATH, "utf8"));
    const { container } = render(<TabViewer score={score} />);

    expect(screen.getByRole("heading", { level: 1, name: "Hossana" })).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(200);
    expect(container.querySelectorAll(".tabv-fret").length).toBeGreaterThan(500);

    const first = measure("Compás 1");
    expect(within(first).getByText("1/8")).toBeInTheDocument();
    expect(within(measure("Compás 2")).getByText("4/4")).toBeInTheDocument();
  });
});
