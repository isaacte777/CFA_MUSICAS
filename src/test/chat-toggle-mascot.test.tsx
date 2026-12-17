import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { ChatToggle } from "@/components/ChatToggle";

function Demo() {
  const [open, setOpen] = useState(false);
  return <ChatToggle open={open} onToggle={() => setOpen((value) => !value)} />;
}

function size(button: HTMLButtonElement) {
  Object.defineProperty(button, "clientWidth", { configurable: true, value: 56 });
  vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
    top: 600,
    left: 270,
    right: 326,
    bottom: 656,
    width: 56,
    height: 56,
    x: 270,
    y: 600,
    toJSON: () => ({}),
  });
}

function pointer(x: number, y: number) {
  const event = new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y });
  Object.defineProperty(event, "pointerType", { value: "mouse" });
  fireEvent(window, event);
  act(() => vi.advanceTimersByTime(32));
}

describe("CFA chat mascot", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows a caption with a brief speaking gesture and clears it when the chat opens", () => {
    const { unmount } = render(<Demo />);
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "Abrir asistente de música",
    });
    size(button);
    const icon = button.querySelector("svg")!;
    act(() => vi.advanceTimersByTime(17_999));
    expect(screen.queryByText("Jesús te ama")).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText("Jesús te ama").closest(".chat-mascot-caption")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(icon).toHaveAttribute("data-cfa-speaking");
    act(() => vi.advanceTimersByTime(655));
    expect(icon).not.toHaveAttribute("data-cfa-speaking");
    expect(screen.getByText("Jesús te ama")).toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Cerrar asistente de música" })).toBeInTheDocument();
    expect(screen.queryByText("Jesús te ama")).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(90_000));
    expect(screen.queryByText("El amor de Dios no falla")).not.toBeInTheDocument();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("only tracks a nearby pointer and resumes the same idle phase after returning", () => {
    const { unmount } = render(<Demo />);
    const button = screen.getByRole<HTMLButtonElement>("button", {
      name: "Abrir asistente de música",
    });
    size(button);
    const icon = button.querySelector("svg")!;
    pointer(100, 100);
    expect(icon).not.toHaveAttribute("data-cfa-track");
    pointer(350, 628);
    expect(parseFloat(icon.style.getPropertyValue("--look-x"))).toBeLessThan(2.8);
    act(() => vi.advanceTimersByTime(150));
    expect(parseFloat(icon.style.getPropertyValue("--look-x"))).toBeCloseTo(2.8);
    const straight = icon.style
      .getPropertyValue("--chat-lean")
      .match(/[^,()]+/g)
      ?.slice(1);
    expect(Number(straight?.[4])).toBeCloseTo(1.05);
    expect(Number(straight?.[1])).toBeCloseTo(Math.sin((5.5 * Math.PI) / 180));
    pointer(252, 628);
    expect(parseFloat(icon.style.getPropertyValue("--look-x"))).toBeCloseTo(-2.8);
    pointer(350, 628);
    expect(parseFloat(icon.style.getPropertyValue("--look-x"))).toBeCloseTo(2.8);
    pointer(340, 609);
    expect(icon).toHaveAttribute("data-cfa-track");
    expect(parseFloat(icon.style.getPropertyValue("--look-x"))).toBeGreaterThan(0);
    expect(parseFloat(icon.style.getPropertyValue("--look-y"))).toBeLessThan(0);
    expect(icon.style.getPropertyValue("--chat-lean")).toMatch(/^matrix\(/);
    expect(icon.style.getPropertyValue("--chat-lean")).not.toBe("matrix(1, 0, 0, 1, 0, 0)");
    pointer(100, 100);
    expect(icon).toHaveAttribute("data-cfa-track");
    expect(icon.style.getPropertyValue("--look-x")).toBe("0px");
    expect(icon.style.getPropertyValue("--chat-lean")).toBe("matrix(1, 0, 0, 1, 0, 0)");
    act(() => vi.advanceTimersByTime(400));
    expect(icon).not.toHaveAttribute("data-cfa-track");
    unmount();
  });
});
