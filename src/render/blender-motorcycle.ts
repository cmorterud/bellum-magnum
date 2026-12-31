// The motorcycle made in Blender (art/motorcycle.py), a trial: only with
// `?blender`. Its fork and wheels turn where those made in code do
// (src/motorcycle-geometry.ts).
import type { GlbPart } from "../glb-read";
import { askForModel, blenderShown, modelHere } from "../model-files";
import { inPaint } from "./blender-car";

type Team = "blue" | "red";

/** Undefined until it has come: `came` is called then. */
export function blenderMotorcycle(came: () => void) {
  if (!blenderShown("vehicles")) return undefined;
  const parts = modelHere("motorcycle");
  if (!parts) {
    void askForModel("motorcycle").then((made) => made && came());
    return undefined;
  }
  const part = (group: string) => parts.find((p) => p.group === group)!;
  return {
    body: (team: Team) => inPaint(part("body"), part("painted"), team),
    fork: (team: Team) => inPaint(part("bars"), part("bars painted"), team),
    wheel: part("wheel"),
  };
}

/** Over on its side and burnt. Asked for with the machine, long before it is needed. */
export function blenderMotorcycleWreck(): GlbPart | undefined {
  if (!blenderShown("vehicles")) return undefined;
  const parts = modelHere("motorcycle_wreck");
  if (!parts) void askForModel("motorcycle_wreck");
  return parts?.[0];
}
