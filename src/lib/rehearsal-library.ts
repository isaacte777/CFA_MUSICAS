export type Marker = { name: string; at: number };
export type Track = { name: string; audio: Blob };
export type SongSession = {
  id: string;
  title: string;
  date: string;
  bpm: number;
  offset: number;
  markers: Marker[];
  tracks: Track[];
};
export type Level = { volume: number; mute: boolean; solo: boolean };

export const demo: SongSession = {
  id: "demo",
  title: "Luz de mañana",
  date: "",
  bpm: 120,
  offset: 0,
  markers: ["Intro", "Verso", "Coro", "Puente"].map((name, i) => ({ name, at: i * 8 })),
  tracks: ["Batería", "Bajo", "Teclado", "Guitarra"].map((name) => ({ name, audio: new Blob() })),
};

export function initialMix(song: SongSession): Level[] {
  const levels = Array.from({ length: song.tracks.length + 1 }, (_, i) => ({
    volume: i === song.tracks.length ? 45 : 75,
    mute: i === song.tracks.length,
    solo: false,
  }));
  try {
    const saved = JSON.parse(localStorage.getItem("cfa.mix." + song.id) || "null");
    if (
      Array.isArray(saved) &&
      saved.length === levels.length &&
      saved.every(
        (l) =>
          l &&
          typeof l.volume === "number" &&
          l.volume >= 0 &&
          l.volume <= 100 &&
          typeof l.mute === "boolean" &&
          typeof l.solo === "boolean",
      )
    )
      return saved;
  } catch {
    /* Start with a fresh mix. */
  }
  return levels;
}

export function checkTracks(tracks: Track[]) {
  if (
    !tracks.length ||
    tracks.length > 24 ||
    tracks.some((t) => !t.audio.size) ||
    tracks.reduce((n, t) => n + t.audio.size, 0) > 600 * 1024 * 1024
  )
    throw Error("Elige entre 1 y 24 pistas con audio, hasta 600 MB en total.");
}

// Keep the original audio bytes in Blob slices. No base64 expansion or re-encoding.
export function pack(song: SongSession) {
  checkTracks(song.tracks);
  const { title, bpm, offset, date, markers, tracks } = song;
  const header = new TextEncoder().encode(
    JSON.stringify({
      title,
      bpm,
      offset,
      date,
      markers,
      tracks: tracks.map(({ name, audio }) => ({ name, size: audio.size })),
    }),
  );
  const prefix = new Uint8Array([67, 70, 65, 1, 0, 0, 0, 0]);
  new DataView(prefix.buffer).setUint32(4, header.length);
  return new Blob([prefix, header, ...tracks.map((t) => t.audio)], {
    type: "application/octet-stream",
  });
}

export async function unpack(file: Blob): Promise<SongSession> {
  const invalid = Error("Paquete .cfa incompleto o incompatible.");
  const data = new DataView(await file.slice(0, 8).arrayBuffer());
  if (data.byteLength !== 8 || data.getUint32(0) !== 0x43464101) throw invalid;
  let position = 8 + data.getUint32(4);
  if (position > 65536 || position > file.size) throw invalid;
  const meta = JSON.parse(await file.slice(8, position).text()) as Omit<SongSession, "tracks"> & {
    tracks: { name: string; size: number }[];
  };
  const text = (value: unknown) => typeof value === "string" && value.trim() && value.length <= 100;
  const { title, bpm, offset, date, markers } = meta;
  if (
    !text(title) ||
    typeof date !== "string" ||
    (date && !/^\d{4}-\d\d-\d\d$/.test(date)) ||
    !Number.isInteger(bpm) ||
    bpm < 30 ||
    bpm > 300 ||
    !Number.isFinite(offset) ||
    offset < 0 ||
    offset > 60 ||
    !Array.isArray(markers) ||
    markers.length > 64 ||
    markers.some((m) => !m || !text(m.name) || !Number.isFinite(m.at) || m.at < 0) ||
    !Array.isArray(meta.tracks) ||
    meta.tracks.length > 24
  )
    throw invalid;
  const tracks = meta.tracks.map((t) => {
    if (
      !t ||
      !text(t.name) ||
      !Number.isSafeInteger(t.size) ||
      t.size <= 0 ||
      position + t.size > file.size
    )
      throw invalid;
    const audio = file.slice(position, position + t.size);
    position += t.size;
    return { name: t.name, audio };
  });
  if (position !== file.size) throw invalid;
  checkTracks(tracks);
  return { id: crypto.randomUUID(), title, bpm, offset, date, markers, tracks };
}

export async function library(
  scope: string,
  change?: SongSession | string,
): Promise<SongSession[]> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("cfa.ensayo.v1." + scope, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("songs", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    return await new Promise<SongSession[]>((resolve, reject) => {
      const tx = db.transaction("songs", change ? "readwrite" : "readonly");
      const store = tx.objectStore("songs");
      if (typeof change === "string") store.delete(change);
      else if (change) store.put(change);
      const list = store.getAll();
      tx.oncomplete = () => resolve(list.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
