// The time a frame has for what may as well be drawn a few frames later: ground
// a shell dug, damaged walls, plants laid out again. Each of these jobs keeps to
// a few milliseconds by itself, but after a barrage they all came in the same
// frame, often the one that also had the shell's damage to take in: 12 to 25 ms
// on top of a frame of 15, which is a missed picture on a 60 Hz screen
// (Verdun, 2026-12-28). So they share one allowance, and a frame that has
// already been busy leaves them for the next.

export const spareRules = {
  /** For all these jobs together, in ms. */
  frameMs: 4,
  /** What a frame does before it draws, on most frames. Anything over comes off the allowance. */
  usualMs: 3,
  /** Frames in a row a job may be passed over. Then it gets `leastMs`. */
  mostWait: 4,
  leastMs: 1,
};

export class SpareTime {
  /** Render reviews want every frame whole. */
  whole = false;
  private began?: number;
  private left = Infinity;
  private waited = new Map<string, number>();
  constructor(private now = () => performance.now()) {}
  /** A frame starts. */
  begin() {
    this.began = this.now();
  }
  /** The frame has taken in what happened and starts to draw. */
  open() {
    const before = this.began === undefined ? 0 : this.now() - this.began;
    this.left = this.whole ? Infinity : spareRules.frameMs - Math.max(0, before - spareRules.usualMs);
  }
  /** Nothing is left: what the frame had to do first, or these jobs, took it. */
  get busy() {
    return this.left <= 0;
  }
  /**
   * Gives a job at most `ms` of what is left. Ask only with work waiting:
   * undefined when the job has to wait.
   */
  give<T>(name: string, ms: number, job: (ms: number) => T): T | undefined {
    const waited = this.waited.get(name) ?? 0;
    if (this.left <= 0 && waited < spareRules.mostWait) {
      this.waited.set(name, waited + 1);
      return undefined;
    }
    this.waited.delete(name);
    const start = this.now(),
      result = job(Math.min(ms, Math.max(this.left, spareRules.leastMs)));
    this.left -= this.now() - start;
    return result;
  }
}
