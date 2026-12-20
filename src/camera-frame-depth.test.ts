import { expect, it } from "vitest";
import * as pc from "playcanvas";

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
    "frameUpdate",
    "reset",
  ])
    expect(typeof proto[hook], hook).toBe("function");
  expect(typeof (pc.CameraFrame.prototype as unknown as Record<string, unknown>).createRenderPass).toBe("function");
});
