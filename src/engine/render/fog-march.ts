import type * as pc from "playcanvas";
import { deviceChunks } from "./shader-chunks";

// Fewer steps for the light shafts where the view ends close by.
//
// The engine walks every pixel's line of sight in the same number of steps,
// reading the sun's shadow map at each. So the ground 10 m ahead was sampled
// every half metre and the sky every 6 m, though there is hardly any mist in
// 10 m to light. Here the steps grow with the square root of the distance: the
// sky and the far field keep them all, and nearer the steps are still finer
// than theirs. `?shaftsteps=0` gives every pixel the full count.
export const fogMarch = { least: 4 };

export function marchSteps(length: number, longest: number, steps: number, least = fogMarch.least) {
  return Math.max(Math.min(least, steps), Math.ceil(steps * Math.sqrt(length / longest)));
}

const target = "float stepCount = uFogScatterParams.y;";

// The engine's shader with the steps of marchSteps, or undefined when it no
// longer has the line this hooks onto.
export function marchSource(source: string, least = fogMarch.least) {
  if (!source.includes(target) || !source.includes("float rayLength = min(")) return undefined;
  return source.replace(
    target,
    `float stepCount = max(min(${least.toFixed(1)}, uFogScatterParams.y), ceil(uFogScatterParams.y * sqrt(rayLength / uFogParams.w)));`,
  );
}

// The engine puts its own shader in the device's table when it makes the pass
// and compiles it on the first frame, so this must run between the two.
export function shortenFogMarch(device: pc.GraphicsDevice) {
  const chunks = deviceChunks(device),
    source = chunks?.get("volumetricFogPS"),
    changed = source && marchSource(source);
  if (!chunks || !changed) return false;
  chunks.set("volumetricFogPS", changed);
  return true;
}
