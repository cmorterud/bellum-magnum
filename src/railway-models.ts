// Railhead's goods yard put together from its models made in Blender
// (art/railway.py): what rolls, and what stands round the sidings, each piece
// where the shapes made in code stand (src/railhead-trains.ts, src/railhead-yard.ts)
// and inside the box the rules know. Those shapes show when no model came.
//
// Whatever is too small to cast a shadow of its own goes in a mesh apart, drawn
// without one: a yard full of bolts and boards would be drawn again for every
// shadow map.
import type { MapDefinition } from "./map";
import type { CampMesh } from "./painted-builder";
import type { PropPart } from "./prop-parts";
import { railheadRules, railheadWagonPlacements } from "./railhead-map";

export const railwayModel = "railway";
type Parts = ReadonlyMap<string, PropPart>;
/** What casts a shadow, and what is too fine to. */
export interface Painted {
  solid: CampMesh;
  fine: CampMesh;
}
interface Place {
  x?: number;
  y?: number;
  z?: number;
  /** Turned about the vertical, in radians. */
  yaw?: number;
  /** Stretched along its own z. */
  long?: number;
  /** Another company's paint: what each of its colours is multiplied by. */
  dye?: readonly number[];
}

const floor = railheadRules.ground,
  half = railheadRules.yard / 2;
export const emptyPainted = (): Painted => ({
  solid: { positions: [], normals: [], colors: [], indices: [] },
  fine: { positions: [], normals: [], colors: [], indices: [] },
});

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

/** Stands a piece in the yard, both what casts and what doesn't. */
function stand(out: Painted, parts: Parts, group: string, place: Place) {
  for (const { of, turns, flips } of sides)
    for (const paint of ["", " paint"])
      for (const [name, mesh] of [
        [`${group}${of}${paint}`, out.solid],
        [`${group}${of}${paint} fine`, out.fine],
      ] as const) {
        const part = parts.get(name);
        for (const turn of part ? turns : [])
          for (const flip of flips) lay(mesh, part!, { ...place, yaw: (place.yaw ?? 0) + turn, dye: paint ? place.dye : undefined }, flip);
      }
}
function lay(
  mesh: CampMesh,
  { positions: p, normals: n, colors, indices }: PropPart,
  { x = 0, y = 0, z = 0, yaw = 0, long = 1, dye }: Place,
  flip: number,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    first = mesh.positions.length / 3;
  for (let i = 0; i < p.length; i += 3) {
    const px = p[i] * flip,
      pz = p[i + 2] * long,
      nx = n[i] * flip;
    mesh.positions.push(px * c + pz * s + x, p[i + 1] + y + floor, -px * s + pz * c + z);
    mesh.normals.push(nx * c + n[i + 2] * s, n[i + 1], -nx * s + n[i + 2] * c);
    const k = (i / 3) * 4;
    for (let j = 0; j < 3; j++) mesh.colors.push(dye ? Math.min(1, colors[k + j] * dye[j]) : colors[k + j]);
    mesh.colors.push(1);
  }
  for (let i = 0; i < indices.length; i += 3)
    mesh.indices.push(first + indices[i], first + indices[i + (flip > 0 ? 1 : 2)], first + indices[i + (flip > 0 ? 2 : 1)]);
}

// The War Department's wagons are grey where the French Nord's are oxide brown.
const grey = [0.6, 2.1, 3.3] as const;
/** An engine's buffer beams. */
const red = [1.25, 0.6, 0.6] as const;
const wagonAxle = 1.15,
  engineChimney = { ahead: 2.74, up: 3.36 };

/** The yard's two rakes and the trolley, each standing where the map has it. */
export function modelledTrains(parts: Parts): { id: string; mesh: Painted; chimney?: { x: number; y: number; z: number } }[] {
  const placed = railheadWagonPlacements(),
    rakes = [false, true].map((turned) => {
      const mesh = emptyPainted(),
        way = turned ? -1 : 1,
        yaw = turned ? Math.PI : 0;
      let chimney = { x: 0, y: 0, z: 0 };
      for (const { x, z, type, length, turned: other } of placed) {
        if (other !== turned) continue;
        // The brown and the grey take turns, and the other rake has them the other way about.
        const dye = (type === "van") !== turned ? undefined : grey,
          engine = type === "engine";
        stand(mesh, parts, type, { x, z, yaw, dye });
        for (const end of [0, Math.PI]) {
          const at = end ? -1 : 1;
          stand(mesh, parts, "end", { x, z: z + at * (length / 2 - 0.03), yaw: end, dye: engine ? red : dye });
          if (!engine) stand(mesh, parts, "axle", { x, z: z + at * (length / 2 - wagonAxle), yaw: end });
        }
        if (engine) chimney = { x, y: floor + engineChimney.up, z: z - way * engineChimney.ahead };
      }
      return { id: turned ? "east" : "west", mesh, chimney };
    }),
    trolley = emptyPainted();
  stand(trolley, parts, "trolley", {});
  return [...rakes, { id: "trolley", mesh: trolley }];
}

/** What stands still inside the walls, and the walls. */
export function modelledYard(parts: Parts, map: Pick<MapDefinition, "boxes">): Painted {
  const out = emptyPainted(),
    { sidings, bridge } = railheadRules;
  const sleepers = Math.floor((half * 2) / 0.68);
  for (const x of sidings) {
    // Every other sleeper lies the other way round, so that no two alike lie together.
    for (let i = 0; i < sleepers; i++) stand(out, parts, "track", { x, z: -half + 0.34 + i * 0.68, yaw: (i * 7) % 3 ? Math.PI : 0 });
    for (const side of [-1, 1]) stand(out, parts, "rail", { x: x + side * 0.72, y: 0.08, long: half * 2 });
  }
  stand(out, parts, "bridge", {});
  for (const side of [1, -1]) stand(out, parts, "flight", { x: side * bridge.reach, yaw: side > 0 ? 0 : Math.PI });
  for (const { id, x, z } of map.boxes) {
    if (id?.startsWith("railhead-store")) stand(out, parts, "store", { x, z, yaw: x < 0 ? 0 : Math.PI });
    if (id?.startsWith("railhead-water-crane")) stand(out, parts, "crane", { x, z, yaw: z > 0 ? 0 : Math.PI });
  }
  for (const side of [-1, 1]) {
    // The sheds stand behind each side's start, the fences across the line.
    const inward = side * -(Math.PI / 2),
      bay = 4.4;
    for (let k = 0; k < 10; k++)
      stand(out, parts, k % 4 === 2 ? "shed_1" : "shed_0", { x: side * half, z: -half + bay / 2 + k * bay, yaw: inward });
    const facing = side > 0 ? Math.PI : 0,
      wide = 2.75;
    for (let k = 0; k < 16; k++)
      stand(out, parts, `fence_${(k * 5) % 7 < 2 ? 1 : 0}`, { x: -Math.cos(facing) * (half - k * wide), z: side * half, yaw: facing });
    for (const x of sidings) stand(out, parts, "gate", { x, z: side * half, yaw: facing });
    for (const other of [-1, 1]) stand(out, parts, "corner", { x: side * (half + 0.5), z: other * (half + 0.5) });
  }
  return out;
}
