// The motorcycle made in Blender (art/motorcycle.py, src/render/vehicle-models.ts).
// Its fork and wheels turn where those made in code do (src/motorcycle-geometry.ts).
import { inPaint } from "./blender-car";
import { vehicleModel } from "./vehicle-models";

type Team = "blue" | "red";

/** Undefined for the one made in code. */
export function blenderMotorcycle() {
  const own = vehicleModel("motorcycle")?.whole;
  if (!own) return undefined;
  const part = (group: string) => own.get(group)!;
  return {
    body: (team: Team) => inPaint(part("body"), part("painted"), team),
    fork: (team: Team) => inPaint(part("bars"), part("bars painted"), team),
    wheel: part("wheel"),
  };
}
