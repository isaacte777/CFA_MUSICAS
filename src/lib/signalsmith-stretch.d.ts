declare module "signalsmith-stretch" {
  export interface StretchNode extends AudioWorkletNode {
    schedule(settings: { active: boolean; semitones?: number }): Promise<unknown>;
  }
  export default function stretch(context: AudioContext): Promise<StretchNode>;
}
