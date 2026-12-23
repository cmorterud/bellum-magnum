import type * as pc from "playcanvas";

// How many samples a pixel the canvas itself is drawn with. The engine sets it
// once, for the life of the page. Low draws the battle straight to the canvas
// and needs four to smooth its edges. With post-processing the canvas gets one
// finished picture as a flat quad: four samples then hold the same colour four
// times over, with a depth no one reads, all of it written to memory and read
// back to be averaged. `?canvasmsaa=1` keeps the four.
export interface ScreenDevice {
  samples: number;
  readonly maxSamples: number;
  // The engine makes the canvas target again at the next frame once this is set.
  _defaultFramebufferChanged: boolean;
}

export function setScreenSamples(device: ScreenDevice, wanted: number) {
  const samples = Math.max(1, Math.min(wanted, device.maxSamples));
  if (device.samples === samples) return;
  device.samples = samples;
  device._defaultFramebufferChanged = true;
}

export const screenDevice = (app: pc.AppBase) => app.graphicsDevice as unknown as ScreenDevice;
