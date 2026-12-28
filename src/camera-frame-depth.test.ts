import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { ResolvedDepthCameraFrame, ResolvedDepthFramePass } from "./camera-frame-depth";

// src/camera-frame-depth.ts overrides these engine hooks; an engine update
// that renames one would quietly bring the depth prepass back.
it("finds the CameraFrame hooks the resolved-depth pass overrides", () => {
  const proto = pc.FramePassCameraFrame.prototype as unknown as Record<string, unknown>;
  for (const hook of [
    "createRenderTarget",
    "setupScenePrepass",
    "setupScenePass",
    "setupSsaoPass",
    "sanitizeOptions",
    "setupTaaPass",
    "setupVolumetricFogPass",
    "setupBloomPass",
    "frameUpdate",
    "reset",
  ])
    expect(typeof proto[hook], hook).toBe("function");
  expect(typeof (pc.CameraFrame.prototype as unknown as Record<string, unknown>).createRenderPass).toBe("function");
});

it("draws the light shafts into the scene's colour alone, at the scene's size", () => {
  const device = new pc.NullGraphicsDevice(undefined as unknown as HTMLCanvasElement);
  const sceneTexture = new pc.Texture(device, { width: 4, height: 4 }),
    drawn: (pc.RenderTarget | null | undefined)[] = [];
  const proto = pc.FramePassCameraFrame.prototype as unknown as Record<string, () => void>;
  const { setupVolumetricFogPass, frameUpdate } = proto;
  proto.setupVolumetricFogPass = function (this: { rtSceneColor?: pc.RenderTarget }) {
    drawn.push(this.rtSceneColor);
  };
  proto.frameUpdate = () => {};
  try {
    const pass = Object.assign(Object.create(ResolvedDepthFramePass.prototype), {
      app: { graphicsDevice: device },
      sceneTexture,
      resolvedDepth: new pc.Texture(device, { format: pc.PIXELFORMAT_DEPTH }),
      scenePass: { options: { resizeSource: { width: 640, height: 360 } }, scaleX: 0.5, scaleY: 0.5 },
      cameraComponent: { camera: {} },
    });
    pass.setupVolumetricFogPass({ samples: 1 });
    pass.frameUpdate();
    expect(drawn[0]!.colorBuffer).toBe(sceneTexture);
    expect(drawn[0]!.depthBuffer).toBeFalsy();
    expect([drawn[0]!.width, drawn[0]!.height]).toEqual([320, 180]);
  } finally {
    Object.assign(proto, { setupVolumetricFogPass, frameUpdate });
  }
});

// The warm-up draws into a small target of its own. In another format than the
// battle's, every pipeline was built again on the battle's first frame.
it("says what format and samples the scene is drawn with, for the warm-up's target", () => {
  const device = new pc.NullGraphicsDevice(undefined as unknown as HTMLCanvasElement);
  const frame = Object.create(ResolvedDepthCameraFrame.prototype);
  expect(frame.sceneTarget).toBeFalsy();
  frame.renderPassCamera = { sceneTexture: new pc.Texture(device, { format: pc.PIXELFORMAT_111110F }), options: { samples: 4 } };
  expect(frame.sceneTarget).toEqual({ format: pc.PIXELFORMAT_111110F, samples: 4 });
});
