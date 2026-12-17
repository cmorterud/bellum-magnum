// The battle's weapon sounds, rendered once into AudioBuffers (recipes in
// src/gun-synth.ts, groups in src/sound-bank-render.ts). Rendering runs in a
// worker so the page never waits on it; where no worker can start, one take
// is rendered per idle slice instead. Until a sound is in the bank the caller
// falls back to its kind's general voice, or to live synthesis.
import { coreGroups, groupJobs } from "./sound-bank-render";
import type { Rendered } from "./gun-synth";

type Done = { group: string; sounds: { key: string; take: number; rate: number; channels: Float32Array[] }[] };

export class SoundBank {
  private sounds = new Map<string, AudioBuffer[]>();
  private asked = new Set<string>();
  private pending = new Set<string>();
  private queue: string[] = [];
  private worker?: Worker;
  private idle = false;
  private waiters: (() => void)[] = [];
  stats = { groups: 0, takes: 0, bytes: 0, workerless: false };
  constructor(
    private context: BaseAudioContext,
    useWorker = typeof Worker !== "undefined",
  ) {
    if (useWorker) {
      try {
        this.worker = new Worker(new URL("./sound-bank.worker.ts", import.meta.url), { type: "module" });
        this.worker.onmessage = (e: MessageEvent<Done>) => this.receive(e.data);
        this.worker.onerror = () => this.dropWorker();
      } catch {
        this.worker = undefined;
      }
    }
    this.stats.workerless = !this.worker;
  }
  // Ask for groups to be built, most wanted first; already asked ones are skipped.
  want(...groups: string[]) {
    for (const group of groups) {
      if (this.asked.has(group)) continue;
      this.asked.add(group);
      this.pending.add(group);
      if (this.worker) this.worker.postMessage(group);
      else this.queue.push(group);
    }
    if (!this.worker) this.pump();
  }
  core() {
    this.want(...coreGroups);
  }
  has(key: string) {
    return this.sounds.has(key);
  }
  // One take of a sound, chosen by seed, or undefined until it is built.
  take(key: string, seed: number) {
    const takes = this.sounds.get(key);
    if (!takes?.length) return undefined;
    return takes[Math.abs(Math.floor(seed * 7.13 + seed * seed * 0.017)) % takes.length];
  }
  // Resolves once everything asked for so far is in the bank.
  ready() {
    return this.pending.size ? new Promise<void>((resolve) => this.waiters.push(resolve)) : Promise.resolve();
  }
  private dropWorker() {
    this.worker?.terminate();
    this.worker = undefined;
    this.stats.workerless = true;
    this.queue.push(...this.pending);
    this.pump();
  }
  private store(key: string, take: number, rate: number, channels: Float32Array[]) {
    const buffer = this.context.createBuffer(channels.length, channels[0].length, rate);
    channels.forEach((data, c) => buffer.getChannelData(c).set(data));
    const takes = this.sounds.get(key) ?? [];
    takes[take] = buffer;
    this.sounds.set(key, takes.filter(Boolean));
    this.stats.takes++;
    this.stats.bytes += channels.length * channels[0].length * 4;
  }
  private receive(done: Done) {
    for (const s of done.sounds) this.store(s.key, s.take, s.rate, s.channels);
    this.finish(done.group);
  }
  private finish(group: string) {
    this.pending.delete(group);
    this.stats.groups++;
    if (!this.pending.size) for (const resolve of this.waiters.splice(0)) resolve();
  }
  // Workerless: one take per slice, yielding to the page between them.
  private jobs: { group: string; left: ReturnType<typeof groupJobs> }[] = [];
  private pump() {
    if (this.idle) return;
    this.idle = true;
    const slice = () => {
      const started = performance.now();
      while (performance.now() - started < 4) {
        if (!this.jobs.length) {
          const group = this.queue.shift();
          if (!group) {
            this.idle = false;
            return;
          }
          this.jobs.push({ group, left: groupJobs(group) });
        }
        const head = this.jobs[0],
          job = head.left.shift();
        if (job) {
          const r: Rendered = job.render();
          this.store(job.key, job.take, r.rate, r.channels ?? [r.data]);
        }
        if (!head.left.length) {
          this.jobs.shift();
          this.finish(head.group);
        }
      }
      later(slice);
    };
    later(slice);
  }
}
const later = (f: () => void) => {
  const idle = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (idle) idle(f, { timeout: 200 });
  else setTimeout(f, 16);
};
