// Pieces made in Blender that carry their colours on their corners (art/pieces.py),
// laid together into one mesh as src/painted-builder.ts makes them.
//
// A group's name says what to do with it: "van half" is one of two sides that
// are alike, turned half round, and "engine mirror" one of two that are each
// other's image; "paint" may be another company's colour; and "fine" is too
// small to cast a shadow of its own. That goes in a mesh apart, drawn without
// one: a yard full of bolts and boards would be drawn again for every shadow map.
import type { CampMesh } from "./painted-builder";
import type { PropPart } from "./prop-parts";

export type PaintedParts = ReadonlyMap<string, PropPart>;
/** What casts a shadow, and what is too fine to. */
export interface Painted {
  solid: CampMesh;
  fine: CampMesh;
}
export interface PartPlace {
  x?: number;
  y?: number;
  z?: number;
  /** Turned about the vertical, in radians, after `pitch`. */
  yaw?: number;
  /** Its +x end raised, in radians. */
  pitch?: number;
  /** Stretched along its own axes, before it is turned. */
  scale?: readonly [number, number, number];
  /** Another company's paint: what each of its colours is multiplied by. */
  dye?: readonly number[];
}

const emptyMesh = (): CampMesh => ({ positions: [], normals: [], colors: [], indices: [] });
export const emptyPainted = (): Painted => ({ solid: emptyMesh(), fine: emptyMesh() });

/** Two meshes as one draw. */
export function joined(a: CampMesh, b: CampMesh): CampMesh {
  const first = a.positions.length / 3;
  return {
    positions: a.positions.concat(b.positions),
    normals: a.normals.concat(b.normals),
    colors: a.colors.concat(b.colors),
    indices: a.indices.concat(b.indices.map((i) => i + first)),
  };
}

/** Which copies of a part make the whole: the file holds one of two sides that are alike. */
const sides = [
  { of: "", turns: [0], flips: [1] },
  { of: " half", turns: [0, Math.PI], flips: [1] },
  { of: " mirror", turns: [0], flips: [1, -1] },
];

/** Stands a piece somewhere, both what casts and what doesn't. */
export function stand(out: Painted, parts: PaintedParts, group: string, place: PartPlace) {
  for (const { of, turns, flips } of sides)
    for (const paint of ["", " paint"])
      for (const [name, mesh] of [
        [`${group}${of}${paint}`, out.solid],
        [`${group}${of}${paint} fine`, out.fine],
      ] as const) {
        const part = parts.get(name);
        for (const turn of part ? turns : [])
          for (const flip of flips) lay(mesh, part!, { ...place, dye: paint ? place.dye : undefined }, turn, flip);
      }
}
function lay(
  mesh: CampMesh,
  { positions: p, normals: n, colors, indices }: PropPart,
  { x = 0, y = 0, z = 0, yaw = 0, pitch = 0, scale: [sx, sy, sz] = [1, 1, 1], dye }: PartPlace,
  turn: number,
  flip: number,
) {
  // Its own half turn, then its stretch, its tilt and its heading.
  const own = Math.round(Math.cos(turn)),
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    first = mesh.positions.length / 3;
  for (let i = 0; i < p.length; i += 3) {
    const px = p[i] * flip * own * sx,
      py = p[i + 1] * sy,
      pz = p[i + 2] * own * sz,
      ax = px * cp - py * sp;
    mesh.positions.push(ax * c + pz * s + x, px * sp + py * cp + y, -ax * s + pz * c + z);
    let nx = (n[i] * flip * own) / sx,
      ny = n[i + 1] / sy,
      nz = (n[i + 2] * own) / sz;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const an = nx * cp - ny * sp;
    mesh.normals.push(an * c + nz * s, nx * sp + ny * cp, -an * s + nz * c);
    const k = (i / 3) * 4;
    for (let j = 0; j < 3; j++) mesh.colors.push(dye ? Math.min(1, colors[k + j] * dye[j]) : colors[k + j]);
    mesh.colors.push(1);
  }
  for (let i = 0; i < indices.length; i += 3)
    mesh.indices.push(first + indices[i], first + indices[i + (flip > 0 ? 1 : 2)], first + indices[i + (flip > 0 ? 2 : 1)]);
}
