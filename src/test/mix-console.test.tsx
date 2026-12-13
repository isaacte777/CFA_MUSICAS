import { cleanup, fireEvent, render, screen, within, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MixConsole } from "@/components/MixConsole";
import { dbPosition, positionDb, rehearsal } from "@/lib/mixer";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("DM3", () => {
  it("cambia mezcla y vista desde los selectores móviles sin perder los ajustes", () => {
    render(<MixConsole monitorOnly={false} active />);
    const mix = screen.getByLabelText("Mezcla activa");
    const layer = screen.getByLabelText("Vista de canales");
    fireEvent.change(mix, { target: { value: "1" } });
    expect(mix).toHaveDisplayValue("MIX 2");
    fireEvent.click(screen.getByLabelText("Subir Bombo 1 dB"));
    fireEvent.click(screen.getByLabelText("Favorito Bombo"));
    fireEvent.change(layer, { target: { value: "Favoritos" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Pantalla completa"));
    expect(screen.getByText("-29.0 dB")).toBeVisible();
    fireEvent.click(screen.getByLabelText("Salir de pantalla completa"));
    fireEvent.change(mix, { target: { value: "-1" } });
    expect(layer).toHaveDisplayValue("Entradas");
    expect(screen.getAllByRole("article")).toHaveLength(19);
  });
  it("ignora el movimiento lateral táctil sobre un fader", () => {
    render(<MixConsole monitorOnly={false} active />);
    const slider = screen.getByLabelText("Volumen Bombo");
    const touch = (type: string, clientX = 110, clientY = 130) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY });
      fireEvent(slider, Object.assign(event, { pointerType: "touch", pointerId: 2 }));
    };
    Object.defineProperties(slider, {
      clientHeight: { value: 228 },
      setPointerCapture: { value: vi.fn() },
    });
    touch("pointerdown");
    touch("pointermove", 50, 120);
    touch("pointerup");
    const strip = within(screen.getAllByRole("article")[0]!);
    expect(strip.getByText("-6.0 dB")).toBeVisible();
    touch("pointerdown");
    touch("pointermove", 110, 150);
    touch("pointerup");
    expect(strip.getByText("-10.7 dB")).toBeVisible();
  });
  it("conserva el nivel en toda la escala", () => {
    for (const level of [-90, -76, -60, -55, -31, -20, -7, 0, 6, 10])
      expect(positionDb(dbPosition(level))).toBe(level);
  });
  it("separa los ensayos, envíos, escenas y procesamiento sin abrir conexiones", () => {
    const socket = vi.fn();
    vi.stubGlobal("WebSocket", socket);
    render(<MixConsole monitorOnly={false} active />);
    const button = (name: string) => screen.getByRole("button", { name });
    const press = (name: string) => fireEvent.click(button(name));
    const first = () => within(screen.getAllByRole("article")[0]!);
    expect(screen.getAllByRole("article")).toHaveLength(19);
    press("Mute Bombo");
    expect(button("Mute Bombo")).toHaveAttribute("aria-pressed", "true");
    press("MIX 2");
    expect(button("Mute Bombo")).toHaveAttribute("aria-pressed", "false");
    press("Subir Bombo 1 dB");
    expect(first().getByText("-29.0 dB")).toBeInTheDocument();
    press("Favorito Bombo");
    press("Favoritos");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    press("Ajustes de Bombo");
    fireEvent.change(screen.getByLabelText("Banda 1 · Ganancia"), { target: { value: 3 } });
    expect(screen.getByText("3 dB")).toBeInTheDocument();
    fireEvent.click(screen.getByText(/Escenas de ensayo/));
    fireEvent.change(screen.getByLabelText("Nombre de escena"), { target: { value: "Prueba" } });
    press("Guardar escena");
    press("Reiniciar mezcla");
    press("Recuperar");
    expect(button("Mute Bombo")).toHaveAttribute("aria-pressed", "true");
    press("Salidas");
    expect(button("Mute Máster LR")).toBeInTheDocument();
    expect(socket).not.toHaveBeenCalled();
  });
  it("permite al músico usar solo el monitor", () => {
    render(<MixConsole active monitorOnly />);
    expect(screen.queryByText("Principal LR")).toBeNull();
    expect(screen.queryByText("MIX 2")).toBeNull();
    fireEvent.click(screen.getByText("Conectar"));
    expect(screen.getByLabelText("Código de monitor")).toBeVisible();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("espera confirmación, no traslada el ensayo y se desconecta al desmontar", () => {
    const send = vi.fn(),
      close = vi.fn();
    const sockets: Socket[] = [];
    class Socket {
      static OPEN = 1;
      readyState = 1;
      send = send;
      close = close;
      onopen?: () => void;
      onmessage?: (e: { data: string }) => void;
      constructor() {
        sockets.push(this);
      }
    }
    const push = (data: object) =>
      act(() => sockets[0]!.onmessage?.({ data: JSON.stringify(data) }));
    vi.stubGlobal("WebSocket", Socket);
    const view = render(<MixConsole active monitorOnly={false} />);
    fireEvent.click(screen.getByText("Conectar"));
    fireEvent.change(screen.getByLabelText("Código de consola"), {
      target: { value: "x".repeat(48) },
    });
    fireEvent.click(screen.getByText("Conectar a la mesa"));
    act(() => sockets[0]!.onopen?.());
    const { channels, mix, mixes } = rehearsal(true);
    push({ type: "layout", admin: true, channels: channels.slice(0, 1), mix, mixes });
    push({
      type: "update",
      mix,
      values: { "ch.0.cfg.name": "Voz solista", "ch.0.levelData.-1.lvl": -12 },
    });
    const up = screen.getByLabelText("Subir Voz solista 1 dB");
    expect(up).toBeDisabled();
    expect(send).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Habilitar cambios"));
    push({ type: "armed", armed: true });
    fireEvent.click(up);
    expect(JSON.parse(send.mock.calls.at(-1)?.[0])).toEqual({
      type: "set",
      key: "ch.0.levelData.-1.lvl",
      value: -11,
    });
    expect(screen.getByText("-12.0 dB")).toBeInTheDocument();
    push({ type: "update", mix, values: { "ch.0.levelData.-1.lvl": -11 } });
    expect(screen.getByText("-11.0 dB")).toBeInTheDocument();
    view.rerender(<MixConsole active={false} monitorOnly={false} />);
    expect(JSON.parse(send.mock.calls.at(-1)?.[0])).toEqual({ type: "arm", value: false });
    view.unmount();
    expect(close).toHaveBeenCalled();
  });
});
