import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// The shapes that name each canal crossing from across the water (Cody's rule:
// every objective gets a landmark); the town's are in src/mons-city.ts.
type Add = (id: string, x: number, z: number, w: number, d: number, h: number, kind?: Box["kind"], extra?: Partial<Box>) => Box;
export interface NimyPlaces {
  railCrossing: Vec & { w: number; d: number };
  lockCrossing: Vec & { w: number; d: number };
  canalWidth: number;
  bed: number;
}
// Where each landmark stands, for the tests and the match intro.
export const nimyLandmarkSpots = {
  dease: { x: 81.5, z: -59 },
  cabin: { x: 78.6, z: -10.5 },
};

export function addNimyLandmarks(map: MapDefinition, add: Add, at: NimyPlaces) {
  const bank = map.terrain?.bankHeight ?? 0,
    S = nimyLandmarkSpots;
  // Stacked pieces stand on the ground where the lowest one does, which rolls
  // below the bank's level here and there: measured from the bank instead, a
  // kiln's shoulder hung in the air over its base.
  const foot = (p: Vec) => groundHeight(p.x, p.z, map);
  const iron = (building: string) => ({ building: "rail-" + building, part: "wall" as const, level: 0, style: "iron-girder" });

  // A: the railway bridge's iron girders, a lattice of uprights under the top
  // chord on both sides of the line, and Lieutenant Dease's machine-gun post
  // dug into the embankment at the Nimy end, a sandbagged horseshoe.
  {
    const lm = { landmark: "railway-bridge" },
      c = at.railCrossing,
      span = at.canalWidth + 4;
    for (const side of [-1, 1]) {
      const z = c.z + side * (c.d / 2 - 0.25),
        n = side < 0 ? "n" : "s",
        uprights: string[] = [];
      for (let k = 0; k <= 9; k++) {
        const id = `rail-girder-${n}-post-${k}`;
        uprights.push("village-" + id);
        add(id, c.x - span / 2 + k * (span / 9), z, 0.22, 0.3, 2.3, "masonry", {
          ...lm,
          baseY: bank + 1.1,
          maxHp: 600,
          // They stand on the plate girder along the deck's edge and fall with it.
          supports: [`village-railway-bridge-parapet-${side}`],
          architecture: iron(id),
        });
      }
      add(`rail-girder-${n}-chord`, c.x, z, span + 0.4, 0.4, 0.4, "masonry", {
        ...lm,
        baseY: bank + 3.4,
        maxHp: 600,
        supports: uprights,
        architecture: iron("chord"),
      });
    }
    const d = S.dease;
    for (const [k, [dx, dz, w, dd]] of [
      [-1.7, 0, 0.75, 3.2],
      [1.7, 0, 0.75, 3.2],
      [0, 1.6, 4.2, 0.75],
    ].entries())
      add(`dease-post-${k}`, d.x + dx, d.z + dz, w, dd, 0.95, "sandbag", lm);
  }
  // B: the swing bridge's brick control cabin on the Nimy quay.
  {
    const lm = { landmark: "swing-bridge" },
      { x, z } = S.cabin;
    add("swing-cabin", x, z, 2.6, 2.2, 2.6, "masonry", {
      ...lm,
      architecture: {
        building: "swing-cabin",
        part: "wall",
        level: 0,
        style: "hainaut-brick",
        exterior: 1,
        facade: { stories: 1, bays: 1, door: 0 },
      },
    });
    add("swing-cabin-roof", x, z, 3, 2.6, 0.22, "wood", { ...lm, baseY: foot(S.cabin) + 2.6, supports: ["village-swing-cabin"] });
  }
  // C: the lock's timber gates across the cut at each end of the walkway,
  // and their long balance beams lying out over the quays.
  {
    const lm = { landmark: "lock" },
      c = at.lockCrossing;
    for (const side of [-1, 1]) {
      const z = c.z + side * (c.d / 2 + 0.35);
      add(`lock-gate-${side < 0 ? "n" : "s"}`, c.x, z, at.canalWidth + 0.6, 0.5, bank - at.bed - 0.25, "wood", { ...lm, baseY: at.bed });
      for (const end of [-1, 1]) {
        const name = `${side < 0 ? "n" : "s"}-${end < 0 ? "w" : "e"}`,
          heel = { x: c.x + end * (at.canalWidth / 2 + 0.2), z: z + side * 0.4 };
        // The gate's heel post, standing up out of the quay to carry the beam.
        add(`lock-heel-${name}`, heel.x, heel.z, 0.34, 0.34, 1.15, "wood", { ...lm, baseY: bank - 0.3 });
        add(`lock-beam-${name}`, c.x + end * (at.canalWidth / 2 + 2.4), heel.z, 4.8, 0.32, 0.32, "wood", {
          ...lm,
          baseY: bank + 0.85,
          supports: [`village-lock-heel-${name}`],
        });
      }
    }
  }
}
