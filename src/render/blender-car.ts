// The patrol car made in Blender (art/patrol_car.py), a trial: only with
// `?blender`. Its parts turn where those made in code do (src/car-geometry.ts).
import { carPalette } from "../car-geometry";
import type { GlbPart } from "../glb-read";
import { askForModel, blenderShown, modelHere } from "../model-files";
import { hexRgb } from "../tank-geometry";

/** Undefined until it has come: `came` is called then. */
export function blenderCar(came: () => void) {
  if (!blenderShown("vehicles")) return undefined;
  const parts = modelHere("patrol_car");
  if (!parts) {
    void askForModel("patrol_car").then((made) => made && came());
    return undefined;
  }
  const part = (group: string) => parts.find((p) => p.group === group)!;
  return {
    /** The painted plates are dyed for the side, and the rest is as it is. */
    body: (team: "blue" | "red") => inPaint(part("body"), part("painted"), team),
    steering: part("steering"),
    gun: part("gun"),
    pan: part("pan"),
    handle: part("handle"),
    /** Its hub cap faces out on either side. */
    wheel: (side: -1 | 1) => (side > 0 ? part("wheel") : mirrored(part("wheel"))),
  };
}

/** Burnt out where it stood. Asked for with the car, long before it is needed. */
export function blenderCarWreck(): GlbPart | undefined {
  if (!blenderShown("vehicles")) return undefined;
  const parts = modelHere("patrol_car_wreck");
  if (!parts) void askForModel("patrol_car_wreck");
  return parts?.[0];
}

// The model is painted for blue; red's cars are as much browner as those made in code.
const linear = (hex: string) => hexRgb(hex).map((c) => c ** 2.2),
  dye = linear(carPalette.paint.red).map((c, i) => c / linear(carPalette.paint.blue)[i]);
const dyed = (part: GlbPart): GlbPart => ({ ...part, colors: part.colors.map((v, i) => (i % 4 < 3 ? Math.min(1, v * dye[i % 4]) : v)) });

/** A part and its painted plates, in one mesh and a side's colour. */
export const inPaint = (part: GlbPart, painted: GlbPart, team: "blue" | "red") => merged(part, team === "blue" ? painted : dyed(painted));

/** Two parts of one material in one mesh. */
function merged(a: GlbPart, b: GlbPart): GlbPart {
  const join = (x: Float32Array, y: Float32Array) => {
    const out = new Float32Array(x.length + y.length);
    out.set(x);
    out.set(y, x.length);
    return out;
  };
  const indices = new Uint16Array(a.indices.length + b.indices.length),
    first = a.positions.length / 3;
  indices.set(a.indices);
  for (const [i, v] of b.indices.entries()) indices[a.indices.length + i] = first + v;
  return {
    ...a,
    positions: join(a.positions, b.positions),
    normals: join(a.normals, b.normals),
    uvs: join(a.uvs, b.uvs),
    colors: join(a.colors, b.colors),
    indices,
  };
}

/** The same part for the car's other side. */
export function mirrored(part: GlbPart): GlbPart {
  const flip = (a: Float32Array) => a.map((v, i) => (i % 3 ? v : -v)),
    indices = part.indices.slice();
  for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
  return { ...part, positions: flip(part.positions), normals: flip(part.normals), indices };
}
