import type * as pc from "playcanvas";

// Hands the graphics driver a frame in parts. ANGLE's Metal backend otherwise
// keeps a whole frame (up to 16 passes) as one command buffer until the page
// is done with it, and Chrome on a Mac then waits for Metal to schedule all of
// it before the picture can go out: 4 to 6 ms of every frame on an M3 with
// next to no processor time in it, in a graphics process that needs 15 to
// 19 ms a frame in all (2026-12-22 trace). Flushed after the passes that draw
// a lot, Metal has the shadows and the scene in hand while the page still
// records what follows.

export const earlySubmitRules = {
  // Draws since the last flush that are worth one of their own.
  draws: 120,
};

type Device = {
  gl?: { flush(): void };
  _drawCallsPerFrame: number;
  endRenderPass(pass: unknown): void;
};

// WebGL only. A flush falls between passes, never inside one: a tile-based
// GPU would have to store and load the target again.
export function installEarlySubmit(graphics: pc.GraphicsDevice, rules = earlySubmitRules) {
  const device = graphics as unknown as Device,
    gl = device.gl;
  if (!gl) return;
  const end = device.endRenderPass.bind(device);
  let flushedAt = 0;
  device.endRenderPass = (pass) => {
    end(pass);
    // The engine counts draws from zero again each frame.
    if (device._drawCallsPerFrame < flushedAt) flushedAt = 0;
    if (device._drawCallsPerFrame - flushedAt < rules.draws) return;
    flushedAt = device._drawCallsPerFrame;
    gl.flush();
  };
}
