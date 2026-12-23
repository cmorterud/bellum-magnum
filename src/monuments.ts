// Great buildings standing at a battlefield's edge and drawn in full: they give
// an attack somewhere it is plainly going. Presentation only: where soldiers
// can walk up to one, its map lays the colliders (src/maps/verdun/gate.ts).
import type { ArchitectureMesh } from "./architecture-geometry";
import { backdropHeight } from "./backdrop";
import { scatterHash } from "./ground-scatter";
import type { MapDefinition } from "./map";
import { Shape, type Band } from "./shape-builder";

export type MonumentKind = "fort-gate";
export interface Monument {
  kind: MonumentKind;
  x: number;
  z: number;
}

const limestone = "#d6cbb0",
  dressedStone = "#ece2c8",
  shadowed = "#8f866f",
  steel = "#5d6260",
  earth = "#4d4c33";

const ragged = (u: number, step: number, salt: number) => {
  const i = Math.floor(u / step),
    t = u / step - i;
  return scatterHash(i, salt, 7, 0) * (1 - t) + scatterHash(i + 1, salt, 7, 0) * t;
};

// The gate of Fort Souville, facing east down the glacis: a pale gatehouse
// with one great round arch, open to the sky where the vault behind it has
// come down, between long loopholed walls with the fort's earth heaped over
// them. A big shell has taken the corner off one wing.
function fortGate(stone: Shape, soil: Shape) {
  const arch = { half: 2.5, spring: 4.4 };
  const opening = (z: number): Band => {
    const a = Math.abs(z);
    return a < arch.half ? [0, arch.spring + Math.sqrt(arch.half ** 2 - a * a)] : [0, 0];
  };
  // The gatehouse, stepping up to its pediment.
  stone.slab(
    "fort-stone",
    limestone,
    [-8, 8],
    64,
    3,
    (z) => {
      const a = Math.abs(z),
        top = z > 4.6 ? 10.4 - ragged(z, 0.8, 3) * 3.4 : a < 3.6 ? 13.2 - a * 0.42 : 10.8;
      return [[opening(z)[1], top]];
    },
    { alongZ: true },
  );
  // Voussoirs round the arch, proud of the wall.
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i / 12),
      r = arch.half + 0.42,
      tangent = [-Math.sin(a), Math.cos(a)] as const,
      half = ((r * Math.PI) / 12) * 0.43,
      y = arch.spring + Math.sin(a) * r,
      z = Math.cos(a) * r,
      w = i === 6 ? 1.25 : 0.85;
    stone.beam(
      "fort-stone",
      i % 2 ? dressedStone : "#c9bda0",
      [1.62, y - tangent[1] * half, z - tangent[0] * half],
      [1.62, y + tangent[1] * half, z + tangent[0] * half],
      0.34,
      w,
    );
  }
  // Four pilasters, the cornice across them and the name tablet over the arch.
  for (const z of [-7.2, -4.1, 4.1, 7.2]) {
    const h = z > 7 ? 7.4 : 9.4;
    stone.block("fort-stone", dressedStone, [1.75, 0, z], [0.7, h, 1.15]);
    stone.block("fort-stone", "#b9ae93", [1.85, 0, z], [1, 0.9, 1.5]);
  }
  stone.slab("fort-stone", dressedStone, [-8.3, 5.4], 1, 0.9, () => [[9.4, 10.2]], { alongZ: true, off: 1.75 });
  stone.block("fort-stone", "#f4ecd6", [1.6, 7.75, 0], [0.3, 1.25, 5.6]);
  // The gate itself, shut: two leaves of riveted plate.
  stone.slab("iron", "#3d403c", [-arch.half, arch.half], 24, 0.3, (z) => [[0, Math.max(0, opening(z)[1] - 0.05)]], { alongZ: true });
  for (const z of [-2.3, -0.16, 0.16, 2.3]) stone.block("iron", steel, [0.2, 0, z], [0.12, 4.4, 0.2]);
  for (const y of [0.5, 2.3, 4.1]) stone.block("iron", steel, [0.2, y, 0], [0.12, 0.2, 4.8]);
  // The passage behind it, its vault fallen in.
  for (const side of [-1, 1])
    stone.slab("fort-concrete", shadowed, [-9.5, -1.5], 10, 1, (x) => [[0, 5.6 - ragged(x, 1.6, side + 9) * 3.2]], { off: side * 3.2 });
  // The wings: loopholes between buttresses, a pale coping, and the breach.
  for (const side of [-1, 1]) {
    const at = (z: number) => Math.abs(z);
    const top = (z: number) => {
      const a = at(z);
      let h = a < 22 ? 6.6 : 7.6;
      // One great bite out of the north wing, down to the footings.
      if (side > 0) h = Math.min(h, 1.1 + Math.max(0, Math.abs(a - 17.2) - 1.3) * 2.5 + ragged(z, 0.7, 21) * 1.1);
      return h - ragged(z, 1.3, 23) * 0.35;
    };
    const ends: [number, number] = side > 0 ? [8, 27] : [-27, -8];
    stone.slab(
      "fort-stone",
      "#c6bba0",
      ends,
      76,
      2,
      (z) => {
        const c = (Math.floor(at(z) / 3.4) + 0.5) * 3.4,
          slit = Math.abs(at(z) - c) < 0.35 && at(z) < 22;
        const t = top(z);
        return [
          [0, Math.min(t, slit ? 2.7 : 4.3)],
          [Math.min(t, 4.3), t],
        ];
      },
      { alongZ: true },
    );
    stone.slab("fort-stone", dressedStone, ends, 38, 2.5, (z) => (top(z) > 6 ? [[top(z) - 0.1, top(z) + 0.4]] : [[0, 0]]), {
      alongZ: true,
    });
    for (let k = 0; k < 5; k++) {
      const z = side * (8.9 + k * 3.4 + 1.6);
      if (side > 0 && Math.abs(Math.abs(z) - 17.2) < 2.4) continue;
      stone.posed([1.1, 0, z], 0, () => stone.slab("fort-stone", limestone, [0, 1.3], 1, 0.9, (x) => [[0, x < 0.5 ? 5.4 : 1.2]]));
    }
    // The flanking casemate at the end of each wing.
    stone.slab(
      "fort-concrete",
      "#cfc8b6",
      side > 0 ? [24, 31] : [-31, -24],
      14,
      6,
      (z) => [[0, 8.6 - (side > 0 ? ragged(z, 1.2, 31) * 2 : 0)]],
      {
        alongZ: true,
        off: 1.2,
      },
    );
    stone.slab("fort-concrete", "#26251f", side > 0 ? [26, 29] : [-29, -26], 1, 0.12, () => [[3, 4.1]], { alongZ: true, off: 4.24 });
    // Masonry thrown down under the breach.
    for (let k = 0; k < (side > 0 ? 14 : 0); k++) {
      const z = 14.6 + (k % 7) * 0.85,
        r = scatterHash(k, side + 4, 5, 0),
        up = k < 7 ? 0 : 0.35;
      stone.block(
        "fort-stone",
        k % 3 ? limestone : "#b3a98f",
        [1.7 + r * 1.5 - up * 2, up - 0.3, z],
        [0.6 + r * 0.9, 0.5 + r * 0.6, 0.6 + r * 0.7],
      );
    }
  }
  // The earth over the barracks, higher behind, and the steel standing in it.
  for (const side of [-1, 1])
    soil.slab(
      "stone",
      earth,
      side > 0 ? [5, 40] : [-40, -5],
      46,
      13,
      (z) => {
        const a = Math.abs(z),
          rise = Math.min(1, (a - 4) / 7) * Math.min(1, Math.max(0, (41 - a) / 13));
        return [[-1, Math.max(-0.9, rise * (10.2 - ragged(z, 2.6, 37) * 1.8))]];
      },
      { alongZ: true, off: -8.6 },
    );
  const dome = (z: number, r: number, h: number) =>
    stone.posed([-7, 9, z], 0, () =>
      stone.lathe(
        "iron",
        steel,
        [
          [0, r * 1.35, 2, 0.7],
          [0.7, r * 1.3, 2, 0.8],
          [0.7, r],
          [h * 0.6, r],
          [h * 0.86, r * 0.78],
          [h, r * 0.25],
        ],
        20,
      ),
    );
  dome(-17, 2.9, 3.4);
  dome(-25, 0.9, 2.6);
  dome(25, 0.9, 2.6);
}

/** A monument in the world's own coordinates: `stone` takes the building textures, `soil` flat colour. */
export function monumentMeshes(map: MapDefinition, m: Monument): { stone: ArchitectureMesh[]; soil: ArchitectureMesh[] } {
  const stone = new Shape(),
    soil = new Shape(),
    at: [number, number, number] = [m.x, backdropHeight(map, m.x, m.z) - 0.15, m.z];
  stone.posed(at, 0, () => soil.posed(at, 0, () => fortGate(stone, soil)));
  return { stone: stone.meshes(), soil: soil.meshes() };
}

/** Whether a place is on ground a monument needs clear of trees. */
export const monumentClear = (m: Pick<Monument, "x" | "z">, x: number, z: number) => Math.abs(z - m.z) < 44 && Math.abs(x - m.x) < 19;
