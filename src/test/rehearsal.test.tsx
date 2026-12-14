import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { demo, pack, unpack, checkTracks } from "@/lib/rehearsal-library";
import { position, gains } from "@/lib/rehearsal-audio";
import { PlaybackWorkspace } from "@/components/PlaybackWorkspace";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
describe("Paquetes de ensayo", () => {
  beforeEach(() => vi.stubGlobal("Blob", NodeBlob));
  const example = () => ({
    ...demo,
    id: "private",
    date: "2026-12-13",
    tracks: ["Bajo", "Guía"].map((name) => ({ name, audio: new Blob([name]) })),
  });
  it("comparte pistas, calendario y secciones sin copiar el identificador ni la mezcla", async () => {
    const song = example();
    const copy = await unpack(pack(song));
    expect(copy.id).not.toBe(song.id);
    expect(copy.date).toEqual(song.date);
    expect(copy.title).toEqual(song.title);
    expect(copy.markers).toEqual(song.markers);
    expect(await Promise.all(copy.tracks.map((track) => track.audio.text()))).toEqual([
      "Bajo",
      "Guía",
    ]);
  });
  it("rechaza archivos truncados, sobrantes y parámetros fuera de rango", async () => {
    const file = pack(example());
    for (const bad of [
      file.slice(0, 5),
      file.slice(0, -1),
      new Blob([file, "x"]),
      pack({ ...example(), bpm: 0 }),
      pack({ ...example(), markers: [{ name: "X", at: -4 }] }),
    ]) {
      await expect(unpack(bad)).rejects.toThrow();
    }
    expect(() => checkTracks([])).toThrow();
    expect(() => checkTracks(Array(25).fill(example().tracks[0]))).toThrow();
  });
});

describe("Ensayo independiente", () => {
  it("calcula la posición de la canción y conserva el sobrante al repetir A–B", () => {
    const region = { a: 10, b: 18, loop: true };
    expect(position(14, 8, 0.5, region)).toBe(10);
    expect(position(10, 35, 1, region)).toBe(13);
    expect(position(10, 10, 1.25, { ...region, loop: false })).toBe(22.5);
  });
  it("combina los solos sin perder niveles ni reproducir pistas silenciadas", () => {
    const level = { volume: 65, solo: false, mute: false };
    expect(gains([level, { ...level, mute: true }])).toEqual([0.65, 0]);
    expect(gains([level, { ...level, solo: true }, { ...level, solo: true, volume: 30 }])).toEqual([
      0, 0.65, 0.3,
    ]);
  });
  it("permite ensayar al músico sin abrir el puente ni exponer los controles MIDI", async () => {
    const socket = vi.fn();
    vi.stubGlobal("WebSocket", socket);
    vi.stubGlobal(
      "AudioBuffer",
      class {
        duration = 32;
        length = 100;
        data = new Float32Array(100);
        getChannelData() {
          return this.data;
        }
      },
    );
    render(<PlaybackWorkspace musician />);
    fireEvent.click(screen.getByText("Secuencias"));
    await waitFor(() => expect(screen.getByLabelText("Reproducir ensayo")).toBeEnabled());
    fireEvent.click(screen.getByText("Coro"));
    expect(screen.getByLabelText("Posición del ensayo")).toHaveValue("16");
    fireEvent.click(screen.getByText("Bucle"));
    expect(screen.getByText("Bucle")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByLabelText("Solo Bajo"));
    expect(screen.getByLabelText("Solo Bajo")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Playback MIDI")).toBeNull();
    expect(socket).not.toHaveBeenCalled();
  });
});
