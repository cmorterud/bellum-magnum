import * as pc from "playcanvas";
import { eyeAdaptationEnabled, EyePass, eyePassSupported } from "./engine/render/eye-adaptation";
import { shortenFogMarch } from "./engine/render/fog-march";
import { type BloomPass, shortenBloom } from "./engine/render/short-bloom";
import { fadeSsaoPass } from "./engine/render/ssao-fade";
import { type TaaPass, tuneTaaPass } from "./engine/render/temporal-aa";
import { onUnlessOff } from "./visual-switches";

// Ambient occlusion reads the scene's depth. With multisampling on (Medium
// and High), PlayCanvas's CameraFrame cannot write that depth alongside the
// colour, so it draws every opaque mesh a second time first: a depth prepass.
// On Spring Offensive at 64 a side that second pass cost about 13% of the main
// thread on Cody's M3 (2026-12-05 profile), on top of its GPU time.
//
// This frame pass skips the prepass. The scene pass gives its multisampled
// depth buffer a single-sample depth texture to resolve into (one blit,
// WebGL2's blitFramebuffer), and the occlusion pass samples that texture as
// ordinary hardware depth. The colour target, the multisampling and the
// occlusion settings are unchanged; only where the depth comes from differs.
//
// Without multisampling (temporal anti-aliasing on, src/engine/render/temporal-aa.ts) the
// engine would instead write linear depth into a second colour target from
// every material. Here the scene target simply gets a depth texture as its
// depth buffer, which costs nothing extra: no resolve, no second target.
//
// `?depthPrepass` keeps the engine's own prepass, for before/after profiles.
// Anything this does not cover (no multisampling, stencil, an engine
// without the expected hooks) also falls back to the engine's own path.

type FrameOptions = { samples: number; stencil: boolean; prepassEnabled: boolean; sceneTextureDepth: boolean; ssaoType: string };
type Hooks = {
  options: FrameOptions;
  scenePass?: pc.RenderPass & { after(): void };
  createRenderTarget(name: string, depth: boolean, stencil: boolean, samples: number, sceneTextures?: pc.Texture[]): pc.RenderTarget;
  setupScenePrepass(options: FrameOptions): void;
  setupSsaoPass(options: FrameOptions): void;
  collectPasses(): (pc.RenderPass | null | undefined)[];
  sceneTexture: pc.Texture;
  composePass: pc.RenderPass;
  sanitizeOptions(options: FrameOptions): FrameOptions;
  setupTaaPass(options: FrameOptions): pc.Texture;
  setupVolumetricFogPass(options: FrameOptions): void;
  rtSceneColor?: pc.RenderTarget | null;
  taaPass?: TaaPass | null;
  ssaoPass?: { shader: pc.Shader } | null;
  setupBloomPass(options: FrameOptions, half: pc.Texture): void;
  bloomPass?: BloomPass | null;
  setupScenePass(options: FrameOptions): unknown;
  frameUpdate(): void;
  reset(): void;
};

const enginePrepass = typeof location !== "undefined" && new URLSearchParams(location.search).has("depthPrepass");

export function resolvedDepthSupported(device: pc.GraphicsDevice) {
  const proto = pc.FramePassCameraFrame?.prototype as unknown as Partial<Hooks> | undefined;
  return (
    !enginePrepass &&
    device.isWebGL2 &&
    !!proto &&
    ["createRenderTarget", "setupScenePrepass", "setupScenePass", "setupSsaoPass", "sanitizeOptions", "frameUpdate", "reset"].every(
      (k) => typeof proto[k as keyof Hooks] === "function",
    )
  );
}

export class ResolvedDepthFramePass extends pc.FramePassCameraFrame {
  // The texture the scene pass resolves its depth into; set while in use.
  // Declared without an initializer: the engine's constructor already builds
  // the passes, and a field initializer would run after it and clear this.
  declare resolvedDepth: pc.Texture | null | undefined;
  // Eye adaptation (src/engine/render/eye-adaptation.ts).
  declare eyePass: EyePass | null | undefined;
  private get hooks() {
    return this as unknown as Hooks;
  }
  private wantsResolvedDepth() {
    const o = this.hooks.options;
    return !!o && o.prepassEnabled && !o.stencil && o.ssaoType !== pc.SSAOTYPE_LIGHTING;
  }
  // Without multisampling the engine picks a linear-depth colour target over
  // a prepass. Route that case through the depth texture too.
  sanitizeOptions(options: FrameOptions) {
    const o = super.sanitizeOptions(options) as FrameOptions;
    if (o.sceneTextureDepth && o.samples === 1 && !o.stencil && o.ssaoType !== pc.SSAOTYPE_LIGHTING) {
      o.sceneTextureDepth = false;
      o.prepassEnabled = true;
    }
    return o;
  }
  createRenderTarget(name: string, depth: boolean, stencil: boolean, samples: number, sceneTextures?: pc.Texture[]) {
    if (name !== "SceneColor" || !depth || !this.wantsResolvedDepth())
      return super.createRenderTarget(name, depth, stencil, samples, sceneTextures);
    const device = this.app.graphicsDevice as pc.GraphicsDevice;
    const color = super.createRenderTarget(name, false, false, samples, sceneTextures);
    const colorBuffers = [...(color as unknown as { _colorBuffers: pc.Texture[] })._colorBuffers];
    color.destroy();
    // Depth textures are not filterable in WebGL2: nearest, or it samples 0.
    this.resolvedDepth = new pc.Texture(device, {
      name: "SceneResolvedDepth",
      width: 4,
      height: 4,
      format: pc.PIXELFORMAT_DEPTH,
      mipmaps: false,
      minFilter: pc.FILTER_NEAREST,
      magFilter: pc.FILTER_NEAREST,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    return new pc.RenderTarget({ name, colorBuffers, depthBuffer: this.resolvedDepth, samples });
  }
  setupScenePrepass(options: FrameOptions) {
    if (!this.resolvedDepth) return super.setupScenePrepass(options);
    // The occlusion shader is built next, from these flags: plain hardware depth.
    const params = this.cameraComponent.shaderParams;
    params.sceneDepthMapLinear = false;
    params.sceneDepthMapPacked = false;
    params.sceneDepthMapReciprocal = false;
  }
  setupScenePass(options: FrameOptions) {
    const result = super.setupScenePass(options);
    const pass = this.hooks.scenePass;
    if (this.resolvedDepth && pass) {
      pass.depthStencilOps.storeDepth = true;
      pass.depthStencilOps.resolveDepth = true;
    }
    return result;
  }
  // Occlusion fades out with distance (src/engine/render/ssao-fade.ts).
  setupSsaoPass(options: FrameOptions) {
    super.setupSsaoPass(options);
    fadeSsaoPass(this.hooks.ssaoPass, this.app.graphicsDevice as pc.GraphicsDevice, this.cameraComponent);
  }
  // The glow in fewer passes (src/engine/render/short-bloom.ts).
  setupBloomPass(options: FrameOptions, half: pc.Texture) {
    super.setupBloomPass(options, half);
    if (onUnlessOff("shortbloom")) shortenBloom(this.hooks.bloomPass, this.app.graphicsDevice as pc.GraphicsDevice);
  }
  // The light shafts are laid over the scene from its depth. Without
  // multisampling that depth is the scene target's own, which no pass may draw
  // over and read at once (WebGL dropped the draw, so Verdun had lost its
  // shafts since temporal anti-aliasing became the default). They go through
  // the engine's colour-only target instead. The engine destroys it, but only
  // resizes it for its own linear depth, so frameUpdate does that here.
  setupVolumetricFogPass(options: FrameOptions) {
    if (this.resolvedDepth && options.samples === 1)
      this.hooks.rtSceneColor ??= new pc.RenderTarget({ name: "SceneColorOnly", colorBuffers: [this.hooks.sceneTexture!], depth: false });
    super.setupVolumetricFogPass(options);
    // Fewer steps where the view ends close by (src/engine/render/fog-march.ts).
    if (onUnlessOff("shaftsteps")) shortenFogMarch(this.app.graphicsDevice as pc.GraphicsDevice);
  }
  // Temporal anti-aliasing with the game's own resolve (src/engine/render/temporal-aa.ts).
  setupTaaPass(options: FrameOptions) {
    const texture = super.setupTaaPass(options) as pc.Texture,
      pass = this.hooks.taaPass;
    tuneTaaPass(pass, this.app.graphicsDevice as pc.GraphicsDevice, this.cameraComponent);
    return pass?.historyTexture ?? texture;
  }
  frameUpdate() {
    super.frameUpdate();
    this.eyePass?.turn();
    if (!this.resolvedDepth) return;
    const pass = this.hooks.scenePass as unknown as { options: { resizeSource?: pc.RenderTarget }; scaleX: number; scaleY: number };
    const source = pass.options.resizeSource ?? this.app.graphicsDevice.backBuffer;
    this.hooks.rtSceneColor?.resize(Math.floor(source.width * pass.scaleX), Math.floor(source.height * pass.scaleY));
    const device = this.app.graphicsDevice as pc.GraphicsDevice;
    device.scope.resolve("uSceneDepthMap").setValue(this.resolvedDepth);
    (this.cameraComponent.camera as unknown as { publishSceneDepthMap?(t: pc.Texture, v: number): void }).publishSceneDepthMap?.(
      this.resolvedDepth,
      (device as unknown as { renderVersion: number }).renderVersion,
    );
  }
  // The eye pass runs just before compose, on the HDR scene.
  collectPasses() {
    const passes = super.collectPasses();
    const hooks = this.hooks;
    const device = this.app.graphicsDevice as pc.GraphicsDevice;
    if (!eyeAdaptationEnabled() || !eyePassSupported(device) || !hooks.sceneTexture) return passes;
    this.eyePass ??= new EyePass(device, hooks.sceneTexture);
    const at = passes.indexOf(hooks.composePass);
    passes.splice(at < 0 ? passes.length : at, 0, this.eyePass);
    return passes;
  }
  reset() {
    this.eyePass?.destroy();
    this.eyePass = null;
    // The scene target owns the depth texture and destroys it with itself.
    this.resolvedDepth = null;
    super.reset();
  }
}

// CameraFrame that uses ResolvedDepthFramePass where the device supports it.
export class ResolvedDepthCameraFrame extends pc.CameraFrame {
  createRenderPass() {
    const self = this as unknown as { app: pc.AppBase; cameraComponent: pc.CameraComponent; options: object };
    if (!resolvedDepthSupported(self.app.graphicsDevice)) return super.createRenderPass();
    return new ResolvedDepthFramePass(self.app, this, self.cameraComponent, self.options);
  }
  // Eye adaptation's pass, where the frame has one.
  get eyePass() {
    const pass = (this as unknown as { renderPassCamera: unknown }).renderPassCamera;
    return pass instanceof ResolvedDepthFramePass ? (pass.eyePass ?? undefined) : undefined;
  }
  // What the scene is drawn into. A driver builds a pipeline for a program and
  // the target it draws to, so the warm-up's target has to match.
  get sceneTarget() {
    const pass = (this as unknown as { renderPassCamera: Partial<Hooks> | null }).renderPassCamera;
    return pass?.sceneTexture && { format: pass.sceneTexture.format, samples: pass.options?.samples ?? 1 };
  }
  // True while the scene's depth comes from the resolve rather than a prepass.
  get resolvedDepth() {
    const pass = (this as unknown as { renderPassCamera: unknown }).renderPassCamera;
    return pass instanceof ResolvedDepthFramePass && !!pass.resolvedDepth && !pass.prePass;
  }
}
