import { cleanup, fireEvent, render, screen, within, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaybackWorkspace } from "@/components/PlaybackWorkspace";
import { MixConsole } from "@/components/MixConsole";
import { displayParameters, displayLevels, eqResponse } from "@/lib/dm3-display";
import { dbPosition, positionDb, rehearsal } from "@/lib/mixer";

import { mixerAddress, profileKey } from "@/lib/mixer-connection";

function touchPoint(point: HTMLElement) {
  Object.assign(point, { setPointerCapture: vi.fn() });
  vi.spyOn(point.parentElement!, "getBoundingClientRect").mockReturnValue({
    width: 490,
    height: 240,
  } as DOMRect);
  const pointer = (type: string, clientX: number, clientY: number) =>
    fireEvent(
      point,
      Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), {
        pointerId: 1,
        pointerType: "touch",
        isPrimary: true,
      }),
    );
  return pointer;
}

afterEach(() => {
  localStorage.removeItem("cfa.dm3.icons.v1.practice");
  localStorage.removeItem(profileKey(false));
  cleanup();
  vi.unstubAllGlobals();
});
describe("DM3", () => {
  it("distingue los instrumentos, sigue el nombre y recuerda el icono elegido por canal", () => {
    const view = render(<MixConsole active monitorOnly={false} />);
    const icon = (name: string) =>
      screen
        .getByLabelText("Ajustes de " + name, { selector: "button" })
        .querySelector(".mx-instrument");
    for (const [name, source] of Object.entries({
      Bombo: "Bombo",
      Caja: "Caja",
      "Hi-hat": "Hi-hat",
      Toms: "Toms",
      Bajo: "Bajo",
      Guitarra: "Guitarra",
      "Teclado L": "Teclado",
      "Voz 2": "Voces",
      "Pistas R": "Pistas",
      Click: "Click",
      Guía: "Guía",
      "Retorno 1": "Retorno",
    })) {
      expect(icon(name)).toHaveAttribute("title", source);
      expect(icon(name)?.querySelector("svg")).toBeInTheDocument();
    }
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    const rename = (value: string) =>
      fireEvent.change(screen.getByLabelText("Nombre del canal"), { target: { value } });
    rename("PLATILLOS R");
    expect(icon("PLATILLOS R")).toHaveAttribute("title", "Platillos");
    rename("Ana");
    expect(icon("Ana")).toHaveAttribute("title", "Audio");
    fireEvent.change(screen.getByLabelText("Icono de Ana"), { target: { value: "Voces" } });
    expect(icon("Ana")).toHaveAttribute("title", "Voces");
    expect(within(screen.getByLabelText("Ver canal Ana")).getByTitle("Voces")).toBeVisible();
    expect(icon("Guitarra")).toHaveAttribute("title", "Guitarra");
    view.unmount();
    render(<MixConsole active monitorOnly={false} />);
    expect(icon("Bajo")).toHaveAttribute("title", "Voces");
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    fireEvent.change(screen.getByLabelText("Icono de Bajo"), { target: { value: "" } });
    expect(icon("Bajo")).toHaveAttribute("title", "Bajo");
  });
  it("cierra una sola vez al terminar la animación y respeta la reducción de movimiento", () => {
    const motion = vi.fn(() => ({ matches: true }));
    vi.stubGlobal("matchMedia", motion);
    render(<MixConsole active monitorOnly={false} />);
    const animation = { onfinish: () => {} };
    const animate = vi.fn(() => animation);
    const open = () => {
      fireEvent.click(screen.getByText("Conectar"));
      const dialog = screen.getByRole("dialog");
      Object.assign(dialog, { animate });
      return dialog;
    };
    const dialog = open();
    fireEvent.click(screen.getByLabelText("Cerrar conexión"));
    fireEvent(dialog, new Event("cancel"));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(dialog).toBeInTheDocument();
    act(() => animation.onfinish());
    expect(dialog).not.toBeInTheDocument();

    motion.mockReturnValue({ matches: false });
    const reduced = open();
    fireEvent(reduced, new Event("cancel"));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(reduced).not.toBeInTheDocument();
  });
  it("selecciona el canal y actualiza la curva de EQ sin cambiar otras entradas", () => {
    render(<MixConsole active monitorOnly={false} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    expect(screen.getByRole("dialog", { name: "Ajustes de Bajo" })).toBeVisible();
    expect(screen.getByLabelText("Ver canal Bajo")).toHaveAttribute("aria-pressed", "true");
    const display = within(screen.getByLabelText("Pantalla Yamaha DM3"));
    const tap = (label: string) => fireEvent.click(display.getByLabelText(label));
    tap("Banco DM3 siguiente");
    expect(display.getByLabelText("Ver canal Voz 1")).toHaveAttribute("aria-pressed", "true");
    tap("Banco DM3 anterior");
    tap("Ver canal Caja");
    tap("Seleccionar banda 2");
    expect(display.getByText("450 Hz")).toBeVisible();
    expect(screen.getByLabelText("Banda 2")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText("Banda 1 · Ganancia")).toBeNull();
    tap("Editar ecualizador");
    const graph = display.getByRole("img", { name: /Respuesta estimada/ });
    const original = graph.querySelector("polyline")!.getAttribute("points");
    fireEvent.change(screen.getByLabelText("Banda 2 · Ganancia"), { target: { value: 6 } });
    expect(graph.querySelector("polyline")!.getAttribute("points")).not.toEqual(original);
    expect(display.getByText("+6.0 dB")).toBeVisible();
    tap("Ver canal Bombo");
    expect(
      display
        .getByRole("img", { name: /Respuesta estimada/ })
        .querySelector("polyline")!
        .getAttribute("points"),
    ).toEqual(original);
    tap("Editar compresor");
    expect(screen.getByLabelText("Ratio")).toBeVisible();
    tap("Ver canal Máster LR");
    expect(display.getByLabelText("Ver canal Máster LR")).toHaveAttribute("aria-pressed", "true");
    tap("Ver mezcla MIX 2");
    expect(screen.getByLabelText("Mezcla activa")).toHaveDisplayValue("MIX 2");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByLabelText("Pantalla Yamaha DM3")).toBeNull();
  });
  it("arrastra la banda con el dedo, limita los valores y permite el ajuste fino con flechas", () => {
    render(<MixConsole active monitorOnly={false} />);
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    const point = screen.getByLabelText("Seleccionar banda 1");
    const pointer = touchPoint(point);
    pointer("pointerdown", 0, 100);
    pointer("pointermove", 150, 58);
    pointer("pointerup", 150, 58);
    expect(screen.getByLabelText("Banda 1 · Frecuencia")).toHaveValue("1000");
    expect(screen.getByLabelText("Banda 1 · Ganancia")).toHaveValue("6");
    pointer("pointerdown", 0, 100);
    pointer("pointerup", 1000, -500);
    expect(screen.getByLabelText("Banda 1 · Frecuencia")).toHaveValue("20000");
    expect(screen.getByLabelText("Banda 1 · Ganancia")).toHaveValue("15");
    pointer("pointerdown", 0, 100);
    pointer("pointercancel", 0, 100);
    pointer("pointerup", 0, 200);
    expect(screen.getByLabelText("Banda 1 · Ganancia")).toHaveValue("15");
    fireEvent.keyDown(screen.getByLabelText("Ajustar Q"), { key: "ArrowUp" });
    expect(screen.getByLabelText("Banda 1 · Q")).toHaveValue("1.1");
    fireEvent.keyDown(screen.getByLabelText("Umbral de compresor"), { key: "ArrowRight" });
    expect(screen.getByLabelText("Umbral")).toHaveValue("-19");
    fireEvent.keyDown(screen.getByLabelText("Umbral de puerta"), { key: "ArrowDown" });
    expect(screen.getByLabelText("Umbral")).toHaveValue("-21");
    fireEvent.click(screen.getByLabelText("Silenciar Bajo"));
    expect(screen.getByLabelText("Silenciar Bajo")).toHaveAttribute("aria-pressed", "true");
  });
  it("vuelve a los faders sin perder la búsqueda, los ajustes o el modo de pantalla completa", () => {
    render(<PlaybackWorkspace />);
    const search = screen.getByLabelText("Buscar canal");
    fireEvent.change(search, { target: { value: "bajo" } });
    fireEvent.click(screen.getByRole("button", { name: "Solo Playback" }));
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    fireEvent.click(screen.getByLabelText("Banda 4"));
    fireEvent.change(screen.getByLabelText("Banda 4 · Ganancia"), { target: { value: -4 } });
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent(screen.getByRole("dialog"), new Event("cancel"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Salir" })).toBeVisible();
    expect(search).toHaveValue("bajo");
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    fireEvent.click(screen.getByLabelText("Banda 4"));
    expect(screen.getByLabelText("Banda 4 · Ganancia")).toHaveValue("-4");
    fireEvent.click(screen.getByLabelText("Ver nivel del canal"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("solo representa bandas completas y niveles recibidos en modo conectado", () => {
    const desk = rehearsal(true);
    const params = ["Frequency", "Gain", "Q"].map((field, i) => ({
      key: "ch.2.eq.band.0." + field,
      label: "EQ / Band 1 / " + field,
      type: "float",
      min: 0,
      max: 20000,
      unit: ["Hz", "dB", ""][i]!,
    }));
    const values = Object.fromEntries(params.map((p, i) => [p.key, [500, 5, 1][i]!]));
    const { bands } = displayParameters(2, false, params, values);
    expect(bands).toEqual([{ hz: 500, gain: 5, q: 1 }]);
    expect(eqResponse(500, bands)).toBeCloseTo(5);
    expect(displayParameters(2, false, params.slice(0, 2), values).bands).toHaveLength(0);
    expect(displayParameters(1, false, params, values).bands).toHaveLength(0);
    for (const gain of [{ unit: "%" }, { max: 1 }, { label: "EQ / Band 10 / Gain" }]) {
      const modified = params.map((p, i) => (i === 1 ? { ...p, ...gain } : p));
      expect(displayParameters(2, false, modified, values).bandControls).toHaveLength(0);
    }
    expect(displayParameters(2, false, [...params, params[1]!], values).bandControls).toHaveLength(
      0,
    );
    expect(displayLevels(desk, desk.channels[0]!, false)).toEqual([]);
    desk.meters[0] = [-12, -9];
    expect(displayLevels(desk, desk.channels[0]!, false)).toEqual([-12, -9]);
  });
  it("cambia mezcla y vista desde los selectores móviles sin perder los ajustes", () => {
    render(<PlaybackWorkspace />);
    const mix = screen.getByLabelText("Mezcla activa");
    const layer = screen.getByLabelText("Vista de canales");
    fireEvent.change(mix, { target: { value: "1" } });
    expect(mix).toHaveDisplayValue("MIX 2");
    fireEvent.click(screen.getByLabelText("Subir Bombo 1 dB"));
    fireEvent.click(screen.getByLabelText("Favorito Bombo"));
    fireEvent.change(layer, { target: { value: "Favoritos" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Solo Playback" }));
    expect(within(screen.getAllByRole("article")[0]!).getByText("-29.0 dB")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Salir" }));
    fireEvent.change(mix, { target: { value: "-1" } });
    expect(layer).toHaveDisplayValue("Entradas");
    expect(screen.getAllByRole("article")).toHaveLength(19);
  });
  it("mantiene Solo Playback al pasar a MIDI y permite salir con Escape", () => {
    render(<PlaybackWorkspace />);
    const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    press("Solo Playback");
    press("Playback MIDI");
    expect(screen.getByRole("button", { name: "Salir" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Solo Playback" })).toHaveFocus();
    press("Consola DM3");
    expect(screen.getByLabelText("Volumen Bajo")).toBeVisible();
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
    press("Cerrar canal");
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
    expect(screen.queryByLabelText("Pantalla Yamaha DM3")).toBeNull();
    expect(screen.queryByText("Principal LR")).toBeNull();
    expect(screen.queryByText("MIX 2")).toBeNull();
    fireEvent.click(screen.getByLabelText("Ajustes de Bajo"));
    expect(screen.getByLabelText("Nivel del envío")).toBeEnabled();
    expect(screen.queryByLabelText("Pantalla Yamaha DM3")).toBeNull();
    expect(screen.queryByLabelText("Editar ecualizador")).toBeNull();
    fireEvent.click(screen.getByLabelText("Cerrar ventana"));
    fireEvent.click(screen.getByText("Conectar"));
    expect(screen.getByLabelText("Código de monitor")).toBeVisible();
    expect(screen.getByText("Completo")).toBeDisabled();
    expect(screen.getByText("Personalizado")).toBeDisabled();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("guarda y recupera la vista personalizada sin el código ni abrir un socket", () => {
    const socket = vi.fn();
    vi.stubGlobal("WebSocket", socket);
    render(<MixConsole active monitorOnly={false} />);
    const press = (name: string) => fireEvent.click(screen.getByText(name));
    press("Conectar");
    const dialog = screen.getByRole("dialog", { name: "Conectar consola" });
    fireEvent.change(within(dialog).getByLabelText("Nombre"), { target: { value: "Auditorio" } });
    fireEvent.change(screen.getByLabelText("IP o nombre del puente"), {
      target: { value: "sonido.local" },
    });
    press("Personalizado");
    press("Sin conexión");
    expect(screen.getByRole("alert")).toHaveTextContent("Selecciona al menos una entrada");
    fireEvent.click(screen.getByLabelText("Entrada 2"));
    fireEvent.click(screen.getByLabelText("Entrada 5"));
    const secret = "x".repeat(48);
    fireEvent.change(screen.getByLabelText("Código de consola"), { target: { value: secret } });
    press("Guardar");
    const saved = localStorage.getItem(profileKey(false));
    expect(saved).toContain("sonido.local");
    expect(saved).not.toContain(secret);
    fireEvent.click(screen.getByLabelText("Cerrar conexión"));
    press("Conectar");
    press("Buscar");
    const search = screen.getByPlaceholderText("Buscar por nombre o IP");
    fireEvent.change(search, { target: { value: "otrasede" } });
    expect(screen.getByText("Sin coincidencias.")).toBeVisible();
    fireEvent.change(search, { target: { value: "SONIDO" } });
    press("Auditorio");
    expect(screen.getByLabelText("Código de consola")).toHaveValue("");
    expect(screen.getByLabelText("IP o nombre del puente")).toHaveValue("sonido.local");
    press("Sin conexión");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Auditorio" })).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByLabelText("Volumen Caja")).toBeVisible();
    expect(screen.getByLabelText("Volumen Bajo")).toBeVisible();
    press("Conectar");
    press("Buscar");
    fireEvent.click(screen.getByLabelText("Eliminar Auditorio"));
    expect(localStorage.getItem(profileKey(false))).toBe("[]");
    expect(socket).not.toHaveBeenCalled();
  });
  it("admite una IP o nombre con puerto opcional y descarta URLs con credenciales o rutas", () => {
    expect(mixerAddress("192.168.1.10")).toBe("wss://192.168.1.10:8787/");
    expect(mixerAddress("sonido.local:9443")).toBe("wss://sonido.local:9443/");
    expect(mixerAddress("wss://sonido.local")).toBe("wss://sonido.local/");
    for (const raw of [
      "",
      "wss://a:b@host",
      "http://equipo",
      "equipo/?clave=privada",
      "equipo/mixer",
    ])
      expect(mixerAddress(raw)).toBeNull();
  });
  it("mantiene separados los ajustes de ensayo al cambiar de modo", () => {
    render(<MixConsole active monitorOnly={false} />);
    const press = (name: string) => fireEvent.click(screen.getByText(name));
    const mute = () => screen.getByLabelText("Mute Bombo");
    fireEvent.click(mute());
    press("Conectar");
    press("Monitor personal");
    press("Sin conexión");
    expect(mute()).toHaveAttribute("aria-pressed", "false");
    press("Conectar");
    press("Completo");
    press("Sin conexión");
    expect(mute()).toHaveAttribute("aria-pressed", "true");
  });
  it("solicita monitor personal incluso desde la vista de administrador y rechaza acceso completo", () => {
    const send = vi.fn(),
      close = vi.fn();
    const sockets: Socket[] = [];
    class Socket {
      send = send;
      close = close;
      onopen?: () => void;
      onmessage?: (e: { data: string }) => void;
      constructor(public url: string) {
        sockets.push(this);
      }
    }
    vi.stubGlobal("WebSocket", Socket);
    render(<MixConsole active monitorOnly={false} />);
    fireEvent.click(screen.getByText("Conectar"));
    fireEvent.click(screen.getByText("Monitor personal"));
    fireEvent.change(screen.getByLabelText("IP o nombre del puente"), {
      target: { value: "sonido.local" },
    });
    const token = "m".repeat(48);
    fireEvent.change(screen.getByLabelText("Código de monitor"), { target: { value: token } });
    fireEvent.click(screen.getByText("Conectar a la mesa"));
    expect(sockets[0]!.url).toBe("wss://sonido.local:8787/");
    act(() => sockets[0]!.onopen?.());
    expect(JSON.parse(send.mock.calls[0]![0])).toEqual({
      type: "consoleAuth",
      token,
      monitorOnly: true,
    });
    act(() => sockets[0]!.onmessage?.({ data: JSON.stringify({ type: "layout", admin: true }) }));
    expect(close).toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Se requiere un código de monitor");
    fireEvent.click(screen.getByText("Volver al ensayo local"));
    expect(screen.queryByText("Principal LR")).toBeNull();
    expect(screen.queryByText("MIX 2")).toBeNull();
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
    fireEvent.click(screen.getByLabelText("Ajustes de Voz solista"));
    expect(send).toHaveBeenCalledTimes(2);
    expect(JSON.parse(send.mock.calls[1]![0])).toEqual({ type: "inspect", id: 0 });
    const source = screen.getByLabelText("Icono de Voz solista");
    expect(
      within(screen.getByLabelText("Ajustes de Voz solista", { selector: "button" })).getByTitle(
        "Voces",
      ),
    ).toBeVisible();
    fireEvent.change(source, { target: { value: "Micrófono" } });
    expect(send).toHaveBeenCalledTimes(2);
    fireEvent.change(source, { target: { value: "" } });
    const key = "ch.0.eq.band.1.";
    const publishBand = (band: number) => {
      for (const param of [
        { name: "Frequency", min: 20, max: 20000, unit: "Hz", delta: 1 },
        { name: "Gain", min: -15, max: 15, unit: "dB", delta: 0.5 },
        { name: "Q", min: 0.3, max: 10, unit: "", delta: 0.1 },
      ])
        push({
          type: "parameter",
          id: 0,
          param: {
            ...param,
            key: "ch.0.eq.band." + (band - 1) + "." + param.name,
            label: "EQ / Band " + band + " / " + param.name,
            type: "float",
          },
        });
    };
    publishBand(2);
    push({
      type: "update",
      mix,
      values: { [key + "Frequency"]: 125, [key + "Gain"]: 0, [key + "Q"]: 1 },
    });
    const display = within(screen.getByLabelText("Pantalla Yamaha DM3"));
    const point = display.getByLabelText("Seleccionar banda 2");
    fireEvent.click(point);
    publishBand(1);
    push({
      type: "update",
      mix,
      values: { "ch.0.eq.band.0.Frequency": 75, "ch.0.eq.band.0.Gain": 1, "ch.0.eq.band.0.Q": 2 },
    });
    expect(point).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(point, { key: "ArrowUp" });
    expect(send).toHaveBeenCalledTimes(2);
    fireEvent.click(display.getByLabelText("Habilitar cambios del panel"));
    expect(JSON.parse(send.mock.calls.at(-1)?.[0])).toEqual({ type: "arm", value: true });
    fireEvent.keyDown(point, { key: "ArrowUp" });
    expect(send).toHaveBeenCalledTimes(3);
    push({ type: "armed", armed: true });
    fireEvent.keyDown(point, { key: "ArrowUp" });
    expect(JSON.parse(send.mock.calls.at(-1)?.[0])).toEqual({
      type: "set",
      key: key + "Gain",
      value: 0.5,
    });
    expect(display.queryByText("+0.5 dB")).toBeNull();
    push({ type: "update", mix, values: { [key + "Gain"]: 0.5 } });
    expect(display.getByText("+0.5 dB")).toBeVisible();
    const pointer = touchPoint(point);
    pointer("pointerdown", 0, 100);
    pointer("pointerup", 150, 58);
    expect(send.mock.calls.slice(-2).map(([data]) => JSON.parse(data))).toEqual([
      { type: "set", key: key + "Frequency", value: 1250 },
      { type: "set", key: key + "Gain", value: 6.5 },
    ]);
    pointer("pointerdown", 0, 100);
    push({ type: "armed", armed: false });
    pointer("pointerup", 10, 80);
    fireEvent.keyDown(point, { key: "ArrowDown" });
    expect(send).toHaveBeenCalledTimes(6);
    fireEvent.click(screen.getByLabelText("Cerrar canal"));
    fireEvent.click(screen.getByText("Habilitar cambios"));
    push({ type: "armed", armed: true });
    fireEvent.click(up);
    expect(JSON.parse(send.mock.calls.at(-1)?.[0])).toEqual({
      type: "set",
      key: "ch.0.levelData.-1.lvl",
      value: -11,
    });
    expect(within(screen.getAllByRole("article")[0]!).getByText("-12.0 dB")).toBeInTheDocument();
    push({ type: "update", mix, values: { "ch.0.levelData.-1.lvl": -11 } });
    expect(within(screen.getAllByRole("article")[0]!).getByText("-11.0 dB")).toBeInTheDocument();
    view.rerender(<MixConsole active={false} monitorOnly={false} />);
    expect(JSON.parse(send.mock.calls.at(-1)?.[0])).toEqual({ type: "arm", value: false });
    view.unmount();
    expect(close).toHaveBeenCalled();
  });
});
