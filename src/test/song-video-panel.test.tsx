import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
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

  it("keeps the new video mounted when YouTube destroys the previous iframe", async () => {
    const players: HTMLIFrameElement[] = [];
    vi.stubGlobal("YT", {
      Player: class {
        constructor(private iframe: HTMLIFrameElement) {
          players.push(iframe);
        }
        destroy() {
          this.iframe.remove();
        }
      },
    });
    const { rerender } = render(<SongVideoPanel video="first" name="Primera" />);
    await vi.waitFor(() => expect(players).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Achicar video" }));
    rerender(<SongVideoPanel video="second" name="Segunda" />);
    await vi.waitFor(() => expect(players).toHaveLength(2));
    expect(players[0]).not.toBeInTheDocument();
    expect(screen.getByTitle("Video de Segunda")).toBe(players[1]);
    expect(players[1]?.src).toContain("/embed/second?");
    expect(screen.getByRole("button", { name: "Ampliar video" })).toBeEnabled();

    rerender(<SongVideoPanel video="first" name="Primera" />);
    await vi.waitFor(() => expect(players).toHaveLength(3));
    expect(players[1]).not.toBeInTheDocument();
    expect(screen.getByTitle("Video de Primera")).toBe(players[2]);
    expect(players[2]?.src).toContain("/embed/first?");
  });

  it("marks only the current iframe ready and keeps its poster separate", () => {
    const first = "aqz-KE-bpKQ", second = "z_n5cKj1Ltw";
    const { rerender } = render(<SongVideoPanel video={first} name="Primera" />);
    const firstFrame = screen.getByTitle("Video de Primera");
    expect(firstFrame.parentElement).toHaveAttribute("data-embed-ready", "false");
    expect(firstFrame.parentElement?.style.getPropertyValue("--lyrics-motion-poster")).toContain(first);
    fireEvent.load(firstFrame);
    expect(firstFrame.parentElement).toHaveAttribute("data-embed-ready", "true");
    rerender(<SongVideoPanel video={second} name="Segunda" />);
    expect(screen.getByTitle("Video de Segunda").parentElement).toHaveAttribute("data-embed-ready", "false");
    rerender(<SongVideoPanel video={first} name="Primera" />);
    expect(screen.getByTitle("Video de Primera")).not.toBe(firstFrame);
    expect(screen.getByTitle("Video de Primera").parentElement).toHaveAttribute("data-embed-ready", "false");
  });

  it("limits restricted embed errors to the video that reported them", async () => {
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

    const { rerender } = render(<SongVideoPanel video="test-video" name="Fue por amor" />);
    await vi.waitFor(() => expect(reportError).toBeTypeOf("function"));
    const previousError = reportError;
    act(() => previousError?.({ data: 150 }));

    expect(await screen.findByText("Este video no se puede reproducir aquí")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir en YouTube" })).toHaveAttribute(
      "href",
      "https://www.youtube.com/watch?v=test-video",
    );
    expect(screen.queryByTitle("Video de Fue por amor")).not.toBeInTheDocument();
    rerender(<SongVideoPanel video="next-video" name="Otra canción" />);
    await vi.waitFor(() => expect(reportError).not.toBe(previousError));
    act(() => previousError?.({ data: 101 }));
    expect(screen.getByTitle("Video de Otra canción")).toBeInTheDocument();
  });
});
