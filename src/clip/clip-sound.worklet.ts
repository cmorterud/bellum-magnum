// Copies what the player hears for his clip, half a second at a time. It runs
// beside the sound itself, so it only copies: encoding waits for a save.
import type { HeardSound } from "./clip-messages";

declare const sampleRate: number;
declare const registerProcessor: (name: string, what: unknown) => void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

class ClipSound extends AudioWorkletProcessor {
  private on = false;
  private out?: MessagePort;
  /** Half a second of both ears. */
  private readonly room = sampleRate & ~1;
  private samples = new Int16Array(this.room);
  private filled = 0;
  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<{ on?: boolean; out?: MessagePort }>) => {
      if (data.out) this.out = data.out;
      if (data.on !== undefined) {
        this.on = data.on;
        // A pause begins afresh: what was half filled is let go, a quarter second on average.
        this.filled = 0;
      }
    };
  }
  process([input]: Float32Array[][]) {
    if (!this.on || !this.out) return true;
    const left = input[0],
      right = input[1] ?? left,
      length = left?.length ?? 128;
    for (let i = 0; i < length; i++) {
      this.samples[this.filled++] = left ? Math.max(-1, Math.min(1, left[i])) * 32767 : 0;
      this.samples[this.filled++] = right ? Math.max(-1, Math.min(1, right[i])) * 32767 : 0;
      if (this.filled < this.room) continue;
      const message: HeardSound = { samples: this.samples };
      this.out.postMessage(message, [this.samples.buffer]);
      // Handed over, the old one is empty.
      this.samples = new Int16Array(this.room);
      this.filled = 0;
    }
    return true;
  }
}
registerProcessor("clip-sound", ClipSound);
