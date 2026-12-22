// ?profile: a per-frame recorder for `npm run profile` (tools/profile.mjs).
// It reads PlayCanvas's own frame statistics (draw calls, triangles, shadow
// and cull time, shader compiles, GPU memory) and the GPU frame time from
// timer queries when the browser offers EXT_disjoint_timer_query_webgl2.
// The profile build (SECTOR_PROFILE_BUILD=1) links PlayCanvas's profiler
// build, which fills the detailed counters; a normal build leaves them 0.
// Normal play never installs this.
import type * as pc from "playcanvas";

// One row per animation frame. The PlayCanvas counters describe the frame
// drawn just before this callback; the GPU time lags a few frames behind.
export const frameColumns = [
  "t",
  "intervalMs",
  "tick",
  "gpuMs",
  "drawCalls",
  "forwardDraws",
  "shadowDraws",
  "skinnedDraws",
  "culled",
  "triangles",
  "shaderSwitches",
  "materialSwitches",
  "cameras",
  "shadowMapMs",
  "cullMs",
  "sortMs",
  "skinMs",
  "forwardMs",
  "updateMs",
  "renderMs",
  "shadersLinked",
  "shaderCompileMs",
  "vramMB",
  "heapMB",
  // The 3D scene's share of the canvas, in percent (automatic resolution, src/engine/render/dynamic-resolution.ts).
  "renderScalePct",
] as const;

type Device = pc.GraphicsDevice & {
  shaders?: { name?: string }[];
  gpuProfiler?: { enabled: boolean; frameTime?: number; passTimings?: Map<string, number> };
  extDisjointTimerQuery?: unknown;
  gl?: WebGL2RenderingContext;
};
type Stats = {
  frame: Record<string, number>;
  drawCalls: Record<string, number>;
  shaders: { linked: number; compileTime: number };
  vram: { tex: number; vb: number; ib: number; ub: number; sb: number };
};

export class FrameProfile {
  private rows: number[][] = [];
  // GPU ms per render pass (shadows, scene, SSAO, compose...), one entry per
  // row; null when the timer queries had nothing new for that frame.
  private passes: (Record<string, number> | null)[] = [];
  private recording = false;
  private marks: { t: number; label: string }[] = [];
  // Shaders first created while recording: what the briefing warm-up missed.
  private newShaders: { t: number; name: string }[] = [];
  private shadersSeen = 0;
  constructor(
    private app: pc.AppBase,
    private tick: () => number,
    private renderScale: () => number = () => 1,
  ) {
    const device = app.graphicsDevice as Device;
    if (device.gpuProfiler) device.gpuProfiler.enabled = true;
    timeEachPass(device);
    app.on("frameupdate", (ms: number) => {
      if (this.recording) this.sample(ms);
    });
  }
  private sample(ms: number) {
    const stats = this.app.stats as unknown as Stats,
      f = stats.frame,
      d = stats.drawCalls,
      v = stats.vram;
    const device = this.app.graphicsDevice as Device;
    const shaders = device.shaders ?? [];
    for (; this.shadersSeen < shaders.length; this.shadersSeen++)
      this.newShaders.push({ t: performance.now(), name: shaders[this.shadersSeen].name ?? "?" });
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
    const timings = device.gpuProfiler?.passTimings,
      frameTime = device.gpuProfiler?.frameTime;
    this.passes.push(
      timings?.size && frameTime !== undefined
        ? Object.fromEntries([...timings].map(([name, ms]) => [name, Math.round(ms * 1000) / 1000]))
        : null,
    );
    this.rows.push([
      performance.now(),
      ms,
      this.tick(),
      device.gpuProfiler?.frameTime ?? -1,
      d.total ?? 0,
      d.forward ?? 0,
      d.shadow ?? 0,
      d.skinned ?? 0,
      d.culled ?? 0,
      f.primitives ?? 0,
      f.shaders ?? 0,
      f.materials ?? 0,
      f.cameras ?? 0,
      f.shadowMapTime ?? 0,
      f.cullTime ?? 0,
      f.sortTime ?? 0,
      f.skinTime ?? 0,
      f.forwardTime ?? 0,
      f.updateTime ?? 0,
      f.renderTime ?? 0,
      stats.shaders.linked,
      stats.shaders.compileTime,
      (v.tex + v.vb + v.ib + v.ub + v.sb) / 1048576,
      heap / 1048576,
      Math.round(this.renderScale() * 100),
    ]);
  }
  start() {
    this.rows = [];
    this.passes = [];
    this.marks = [];
    this.newShaders = [];
    this.shadersSeen = (this.app.graphicsDevice as Device).shaders?.length ?? 0;
    this.recording = true;
  }
  mark(label: string) {
    this.marks.push({ t: performance.now(), label });
  }
  stop() {
    this.recording = false;
    return { columns: frameColumns, rows: this.rows, passes: this.passes, marks: this.marks, shaders: this.newShaders };
  }
  info() {
    const device = this.app.graphicsDevice as Device,
      gl = device.gl;
    const debug = gl?.getExtension("WEBGL_debug_renderer_info");
    // WebGPU names its adapter instead; the log then shows which API really drew.
    const adapter = (device as unknown as { gpuAdapter?: { info?: { vendor?: string; architecture?: string } } }).gpuAdapter?.info;
    if (device.isWebGPU)
      return {
        renderer: `WebGPU (${[adapter?.vendor, adapter?.architecture].filter(Boolean).join(" ") || "unnamed adapter"})`,
        gpuTimerQueries: false,
        canvas: [device.width, device.height],
        devicePixelRatio: window.devicePixelRatio,
        maxPixelRatio: device.maxPixelRatio,
      };
    return {
      vendor: debug ? gl!.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl?.getParameter(gl.VENDOR),
      renderer: debug ? gl!.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER),
      version: gl?.getParameter(gl.VERSION),
      gpuTimerQueries: !!device.extDisjointTimerQuery,
      parallelShaderCompile: !!gl?.getExtension("KHR_parallel_shader_compile"),
      canvas: [device.width, device.height],
      devicePixelRatio: window.devicePixelRatio,
      maxPixelRatio: device.maxPixelRatio,
    };
  }
}

// WebGL timer queries cannot nest, and the engine's WebGL profiler times only
// the whole frame ("GpuFrame"). Timing each render pass instead (shadow
// cascades, scene, SSAO, compose...) says which pass the GPU spends its frame
// on; the frame time is then their sum. Profiler builds only (the engine's
// gpuProfiler exists there); the shipped game never calls this.
type PassProfiler = {
  _enabled: boolean;
  processEnableRequest(): void;
  frameStart(): void;
  frameEnd(): void;
  start(name: string): number | undefined;
  end(slot: number | undefined): void;
};
type PassDevice = {
  gpuProfiler?: unknown;
  extDisjointTimerQuery?: unknown;
  startRenderPass?: (pass: { name?: string }) => void;
  endRenderPass?: (pass: { name?: string }) => void;
};
export function timeEachPass(device: PassDevice) {
  const prof = device.gpuProfiler as PassProfiler | undefined;
  if (!prof || !device.extDisjointTimerQuery || !device.startRenderPass || !device.endRenderPass || typeof prof.start !== "function")
    return false;
  prof.frameStart = () => prof.processEnableRequest();
  prof.frameEnd = () => {};
  const start = device.startRenderPass.bind(device),
    end = device.endRenderPass.bind(device);
  // One query at a time: a pass whose start or end the engine skips (shadow
  // cascades drawn into one target share a start and an end) is timed with
  // its neighbours, and a new pass closes any query still open.
  let open: number | undefined,
    active = false;
  const close = () => {
    if (active) prof.end(open);
    active = false;
  };
  device.startRenderPass = (pass) => {
    start(pass);
    close();
    if (prof._enabled) {
      open = prof.start(pass.name || pass.constructor?.name || "pass");
      active = open !== undefined;
    }
  };
  device.endRenderPass = (pass) => {
    close();
    end(pass);
  };
  return true;
}
