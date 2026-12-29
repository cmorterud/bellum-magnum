import type * as pc from "playcanvas";

// How long the graphics chip takes over one of the game's own pictures. Asked
// for now and then, a few pictures at a time: on Apple's Metal every timer
// query sends the chip its work in one batch more. Only whole pictures are
// timed, as the times of small work there are far off (gpu-yardstick.ts).

export const frameCostRules = {
  // Pictures timed for an answer, and the most waited for before giving up.
  pictures: 16,
  patience: 240,
};

type Timer = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
type Device = {
  gl?: WebGL2RenderingContext;
  /** Profiler builds only: it has the one timer query there may be at a time. */
  gpuProfiler?: { enabled: boolean; frameTime?: number };
};

export class FrameCost {
  private times: number[] = [];
  private waiting: WebGLQuery[] = [];
  private asked = false;
  private open = false;
  private seen = 0;
  // A few pictures timed for `glance`, whoever else asks and rests meanwhile.
  private glances = 0;
  private glanced: number[] = [];
  constructor(
    private device: Device,
    private timer: Timer | null,
  ) {}
  /** Middle time in ms of the pictures since it was first asked: undefined
   * while they are being timed, null where that can't be told. */
  ask(): number | null | undefined {
    if (!this.timer) return null;
    this.asked = true;
    if (this.times.length >= frameCostRules.pictures) return [...this.times].sort((a, b) => a - b)[this.times.length >> 1];
    return this.seen > frameCostRules.patience ? null : undefined;
  }
  /** Time no more, and forget. */
  rest() {
    this.asked = false;
    this.times = [];
    this.seen = 0;
  }
  /** Middle time in ms of the pictures timed since the last glance, undefined if there were none; and has the next few timed. */
  glance() {
    const seen = this.glanced.sort((a, b) => a - b),
      middle = seen[seen.length >> 1];
    this.glanced = [];
    this.glances = this.timer ? frameCostRules.pictures : 0;
    return middle;
  }
  private get wanted() {
    return this.asked && this.times.length + this.waiting.length < frameCostRules.pictures;
  }
  private keep(ms: number) {
    if (this.asked) this.times.push(ms);
    if (this.glanced.length < frameCostRules.pictures) this.glanced.push(ms);
  }
  begin() {
    const { gl, gpuProfiler } = this.device;
    if (!gl || !this.timer || gpuProfiler?.enabled) return;
    this.collect(gl, this.timer);
    if (!this.wanted && !this.glances) return;
    const query = gl.createQuery();
    if (!query) return;
    if (this.glances) this.glances--;
    gl.beginQuery(this.timer.TIME_ELAPSED_EXT, query);
    this.waiting.push(query);
    this.open = true;
  }
  end() {
    if (this.asked) this.seen++;
    const { gl, gpuProfiler } = this.device;
    if (gpuProfiler?.enabled) {
      if (this.asked && gpuProfiler.frameTime) this.times.push(gpuProfiler.frameTime);
    } else if (this.open) gl!.endQuery(this.timer!.TIME_ELAPSED_EXT);
    this.open = false;
  }
  private collect(gl: WebGL2RenderingContext, timer: Timer) {
    if (!this.waiting.length) return;
    // The chip changed speed or slept in between: those times mean nothing.
    const broken = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (this.waiting.length && (broken || gl.getQueryParameter(this.waiting[0], gl.QUERY_RESULT_AVAILABLE))) {
      const query = this.waiting.shift()!;
      if (!broken) this.keep(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
    }
  }
}

const costs = new WeakMap<pc.AppBase, FrameCost>();
export function frameCost(app: pc.AppBase) {
  let cost = costs.get(app);
  if (!cost) {
    const device = app.graphicsDevice as Device;
    cost = new FrameCost(device, (device.gl?.getExtension("EXT_disjoint_timer_query_webgl2") as Timer | null | undefined) ?? null);
    app.on("prerender", cost.begin, cost);
    app.on("postrender", cost.end, cost);
    costs.set(app, cost);
  }
  return cost;
}
