import type { StretchNode } from "signalsmith-stretch";
import { checkTracks, type Level, type SongSession } from "./rehearsal-library";

export type Region = { a: number; b: number; loop: boolean };
export function position(start: number, elapsed: number, rate: number, region: Region) {
  const now = start + elapsed * rate;
  return region.loop && now >= region.b
    ? region.a + ((now - region.a) % (region.b - region.a))
    : now;
}

export function gains(mix: Level[]) {
  const solo = mix.some((l) => l.solo);
  return mix.map((l) => (l.mute || (solo && !l.solo) ? 0 : l.volume / 100));
}

// Original four-part exercise. All tracks share the same downbeat.
function demoAudio() {
  const hz = 24000;
  const tracks = Array.from(
    { length: 4 },
    () => new AudioBuffer({ sampleRate: hz, length: hz * 32, numberOfChannels: 1 }),
  );
  const tone = (
    track: number,
    time: number,
    duration: number,
    freq: number,
    volume: number,
    noise = false,
  ) => {
    const samples = tracks[track]!.getChannelData(0);
    for (let i = 0; i < duration * hz; i++) {
      const t = i / hz,
        j = Math.round(time * hz) + i;
      const phase = 2 * Math.PI * (t * freq + (track === 0 ? 3 * (1 - Math.exp(-42 * t)) : 0));
      const wave = noise ? Math.random() * 2 - 1 : Math.sin(phase) + 0.19 * Math.sin(phase * 2);
      samples[j] =
        (samples[j] ?? 0) + volume * wave * Math.min(1, t * 250) * Math.exp((-5 * t) / duration);
    }
  };
  for (let bar = 0; bar < 16; bar++) {
    const root = [65.41, 49, 55, 43.65][bar % 4]!;
    const chord = [1, bar % 4 === 2 ? 1.189 : 1.26, 1.498];
    for (const n of chord) tone(2, bar * 2, 2, root * 4 * n, 0.12);
    for (let i = 0; i < 8; i++) {
      const t = bar * 2 + i / 4;
      if (bar >= 4) tone(0, t, 0.08, 0, 0.07, true);
      if (i % 4 === 0) tone(0, t, 0.38, 52, 0.43);
      if (bar >= 4 && i % 4 === 2) tone(0, t, 0.21, 0, 0.24, true);
      if (i % 2 === 0) tone(1, t, 0.5, root * (i === 6 ? 1.498 : 1), 0.23);
      if (bar < 12 && (bar >= 8 || i % 2 === 1)) tone(3, t, 0.25, 8 * root * chord[i % 3]!, 0.11);
    }
  }
  return tracks;
}

export async function decode(
  song: SongSession,
  progress: (name: string) => void,
  signal: AbortSignal,
) {
  if (song.id === "demo") return demoAudio();
  checkTracks(song.tracks);
  const rate = 24000;
  const decoder = new OfflineAudioContext(2, 1, rate);
  const buffers: AudioBuffer[] = [];
  let length = 0,
    channels = 0;
  for (const track of song.tracks) {
    signal.throwIfAborted();
    progress(track.name);
    let buffer: AudioBuffer;
    try {
      buffer = await decoder.decodeAudioData(await track.audio.arrayBuffer());
    } catch {
      throw Error("No se pudo abrir " + track.name + ". Prueba con WAV o MP3.");
    }
    length = Math.max(length, buffer.length);
    channels += buffer.numberOfChannels;
    if (buffer.numberOfChannels > 2 || length * (channels + 1) * 4 > 512 * 1024 * 1024)
      throw Error("El ensayo es demasiado grande. Usa menos pistas o exporta en mono.");
    buffers.push(buffer);
  }
  signal.throwIfAborted();
  // A shorter stem must loop with the song, never with its own end.
  return buffers.map((b) => {
    if (b.length === length) return b;
    const padded = new AudioBuffer({
      sampleRate: rate,
      length,
      numberOfChannels: b.numberOfChannels,
    });
    for (let i = 0; i < b.numberOfChannels; i++) padded.getChannelData(i).set(b.getChannelData(i));
    return padded;
  });
}

export function peaks(buffers: AudioBuffer[]) {
  const bars = new Array<number>(210).fill(0);
  for (const b of buffers) {
    const channel = b.getChannelData(0);
    for (let i = 0; i < b.length; i += Math.max(1, Math.floor(b.length / 60000))) {
      const j = Math.floor((i * bars.length) / b.length);
      bars[j] = Math.max(bars[j]!, Math.abs(channel[i]!));
    }
  }
  const max = Math.max(0.001, ...bars);
  return bars.map((x) => Math.max(2, 96 * Math.sqrt(x / max)));
}

function clickTrack(duration: number, bpm: number, offset: number) {
  const rate = 8000;
  const buffer = new AudioBuffer({
    sampleRate: rate,
    length: Math.ceil(duration * rate),
    numberOfChannels: 1,
  });
  const out = buffer.getChannelData(0);
  for (let beat = 0; beat < (duration * bpm) / 60; beat++) {
    const start = Math.round((offset + (beat * 60) / bpm) * rate);
    for (let i = 0; i < 360 && start + i < out.length; i++)
      out[start + i] =
        0.6 * Math.sin((2 * Math.PI * (beat % 4 ? 950 : 1450) * i) / rate) * Math.exp(-i / 74);
  }
  return buffer;
}

export class RehearsalAudio {
  private context = new AudioContext();
  private output = this.context.createGain();
  private bus = this.context.createGain();
  private stretch?: Promise<StretchNode>;
  private processor: StretchNode | null = null;
  private click?: { key: string; buffer: AudioBuffer };
  private nodes: { src: AudioBufferSourceNode; gain: GainNode }[] = [];
  private generation = 0;
  private clock = () => 0;
  constructor() {
    const limiter = this.context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.ratio.value = 16;
    this.output.connect(limiter).connect(this.context.destination);
  }
  time() {
    return this.clock();
  }
  stop() {
    this.generation++;
    for (const { src, gain } of this.nodes) {
      src.stop();
      src.disconnect();
      gain.disconnect();
    }
    this.nodes = [];
    this.bus.disconnect();
    this.processor?.disconnect();
    this.processor = null;
  }
  close() {
    this.stop();
    void this.context.close();
  }
  mix(levels: Level[], master: number) {
    this.output.gain.setTargetAtTime(master / 100, this.context.currentTime, 0.01);
    gains(levels).forEach((value, i) =>
      this.nodes[i]?.gain.gain.setTargetAtTime(value, this.context.currentTime, 0.01),
    );
  }
  async start(
    buffers: AudioBuffer[],
    song: SongSession,
    from: number,
    region: Region,
    rate: number,
    shift: number,
  ) {
    this.stop();
    this.clock = () => from;
    const generation = this.generation,
      ctx = this.context;
    await ctx.resume();
    if (generation !== this.generation) return false;
    // Correct the pitch change introduced by resampling, once on the stereo sum.
    const semitones = shift - 12 * Math.log2(rate);
    if (Math.abs(semitones) > 0.0001) {
      this.stretch ??= import("signalsmith-stretch").then((m) => m.default(ctx));
      const node = await this.stretch;
      if (generation !== this.generation) return false;
      await node.schedule({ active: true, semitones });
      if (generation !== this.generation) return false;
      this.bus.connect(node);
      this.processor = node;
      node.connect(this.output);
    } else this.bus.connect(this.output);
    const duration = buffers[0]!.duration;
    const key = [duration, song.bpm, song.offset].join("/");
    if (this.click?.key !== key)
      this.click = { key, buffer: clickTrack(duration, song.bpm, song.offset) };
    const when = ctx.currentTime + 0.04;
    this.clock = () => position(from, Math.max(0, ctx.currentTime - when), rate, region);
    for (const buffer of [...buffers, this.click.buffer]) {
      const src = ctx.createBufferSource(),
        gain = ctx.createGain();
      gain.gain.value = 0;
      src.buffer = buffer;
      src.playbackRate.value = rate;
      src.loop = region.loop;
      src.loopStart = region.a;
      src.loopEnd = region.b;
      src.connect(gain).connect(this.bus);
      this.nodes.push({ src, gain });
      src.start(when, from);
    }
    return true;
  }
}
