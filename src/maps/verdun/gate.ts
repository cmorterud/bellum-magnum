import type { Box } from "../../map";

/**
 * Where the gate of Fort Souville stands (src/monuments.ts): in the line of the French wire, behind the
 * last flag, its walls closing the end of the field.
 */
export const souvilleGate = { x: -152, z: -34 };

// The solid front of the gate, along z from its middle: [from, to, height, how far it stands out in front
// of the wall]. The low stretch is the breach in the north wing.
const front: [number, number, number, number][] = [
  [-31, -24, 8.4, 2.2],
  [-24, -8, 6.4, 0],
  [-8, 8, 9.6, 0.4],
  [8, 15.2, 6, 0],
  [15.2, 19.2, 1.8, 0],
  [19.2, 24, 6, 0],
  [24, 31, 7, 2.2],
  // The masonry thrown down under the breach.
  [14.2, 20.4, 0.7, 1.9],
];

/** Where it stands on this map: Verdun, or a piece cut out of it (src/map-cut.ts). */
export const gateOn = (map: { cutAt?: number }) => ({ x: souvilleGate.x - (map.cutAt ?? 0), z: souvilleGate.z });

/** The ground the wall and its ditch take up, kept clear of trees. */
export const gateGround = { x: souvilleGate.x + 7, z: souvilleGate.z, w: 14, d: 64 };

/** The gate's colliders, which no shell brings down; what is drawn is the monument. */
export const gateBoxes = (ground: (x: number, z: number) => number): Box[] =>
  front.map(([z0, z1, h, out], i): Box => {
    const x0 = souvilleGate.x + 0.2,
      x1 = souvilleGate.x + 1.6 + out,
      z = souvilleGate.z + (z0 + z1) / 2,
      foot = Math.min(...[z0, (z0 + z1) / 2, z1].map((dz) => ground(x1, souvilleGate.z + dz)));
    return { id: `souville-gate-${i}`, kind: "barrier", x: (x0 + x1) / 2, z, w: x1 - x0, d: z1 - z0, h: h + 0.5, baseY: foot - 0.5 };
  });
