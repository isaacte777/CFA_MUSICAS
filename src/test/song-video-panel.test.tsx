import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SongVideoPanel } from "@/components/SongVideoPanel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Video presentation", () => {
  it("opens expanded and visible without requiring user action", () => {
    render(<SongVideoPanel video="test-video" name="Fue por amor" />);
    expect(screen.getByRole("button", { name: "Ocultar video" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("button", { name: "Achicar video" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Ampliar video" })).toBeNull();
  });

  it("preserves the player and its source through manual compact, hidden and restored states", () => {
    render(<SongVideoPanel video="test-video" name="Fue por amor" />);
    const player = screen.getByTitle("Video de Fue por amor");
    fireEvent.click(screen.getByRole("button", { name: "Achicar video" }));
    expect(screen.getByRole("button", { name: "Ampliar video" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar video" }));
    expect(screen.getByRole("button", { name: "Mostrar video" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByTitle("Video de Fue por amor")).toBe(player);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar video" }));
    fireEvent.click(screen.getByRole("button", { name: "Ampliar video" }));
    expect(screen.getByTitle("Video de Fue por amor")).toBe(player);
    expect(player).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/test-video?rel=0&enablejsapi=1",
    );
    expect(screen.getByRole("button", { name: "Achicar video" })).toBeEnabled();
  });

  it("replaces restricted embed errors with a clean link to YouTube", async () => {
    let reportError: ((event: { data: number }) => void) | undefined;
    vi.stubGlobal("YT", {
      Player: vi.fn(function (
        _iframe: HTMLIFrameElement,
        options: { events: { onError: (event: { data: number }) => void } },
      ) {
        reportError = options.events.onError;
        return { destroy: vi.fn() };
      }),
    });

    render(<SongVideoPanel video="test-video" name="Fue por amor" />);
    await vi.waitFor(() => expect(reportError).toBeTypeOf("function"));
    reportError?.({ data: 150 });

    expect(await screen.findByText("Este video no se puede reproducir aquí")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir en YouTube" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=test-video",
    );
    expect(screen.queryByTitle("Video de Fue por amor")).not.toBeInTheDocument();
  });
});
