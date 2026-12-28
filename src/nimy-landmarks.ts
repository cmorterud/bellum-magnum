import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Canal } from "./canal-water";
import type { Vec } from "./engine/vec";
import type { MomentPlan } from "./moment-plan";

// The shapes that name each canal crossing from across the water (Cody's rule:
// every objective gets a landmark); the town's are in src/mons-city.ts.
type Add = (id: string, x: number, z: number, w: number, d: number, h: number, kind?: Box["kind"], extra?: Partial<Box>) => Box;
export interface NimyPlaces {
  railCrossing: Vec & { w: number; d: number };
  lockCrossing: Vec & { w: number; d: number };
  canalWidth: number;
  bed: number;
  water: number;
}
// Where each landmark stands, for the tests and the match intro.
export const nimyLandmarkSpots = {
  dease: { x: 81.5, z: -59 },
  cabin: { x: 78.6, z: -10.5 },
};

// The great moment of Mons (src/moments.ts): the Royal Engineers' charge under the
// railway bridge. The two halves of its deck drop from the quays and meet in the
// water, so the way over on the level is gone and what is left is a low one, knee
// deep in the middle with a bank on either hand, and plate girders to hide behind
// on its north side only: the swing bridge looks along the other.
export function bridgeFalls(canal: Canal, bank: number): MomentPlan {
  const c = canal.crossings.find((q) => q.id === "railway-bridge")!,
    half = (canal.width + 4) / 2;
  const plate = (n: number, dx: number, w: number, baseY: number, h: number): Box => ({
    id: `village-fallen-plate-${n}`,
    x: c.x + dx,
    z: c.z - c.d / 2 + 0.85,
    w,
    d: 0.34,
    h,
    baseY,
    kind: "masonry",
    landmark: c.id,
    maxHp: 2400,
    architecture: { building: `fallen-plate-${n}`, part: "wall", level: 0, style: "iron-girder" },
  });
  return {
    id: c.id,
    by: "defender",
    charge: { x: c.x - half + 0.7, z: c.z + 4.8 },
    opens: 45,
    light: 4,
    cut: 3,
    fuse: 14,
    pieces: "village-railway-bridge-",
    drop: 2.4,
    fall: { kind: "bridge" },
    leaves: [plate(0, -6.6, 3.4, 1.3, 1.75), plate(1, -2.6, 2.6, 0.7, 1.75), plate(2, 3.4, 2.8, 0.8, 1.8), plate(3, 7.2, 2.4, 1.4, 1.8)],
    ground: { kind: "sag", x: c.x, z: c.z, half, path: c.wreck!, side: 0.9, low: 1.36, bed: canal.bed },
    danger: { a: { x: c.x - half + 1, z: c.z }, b: { x: c.x + half - 1, z: c.z }, r: 4.5, when: "bang" },
    middle: { x: c.x, y: bank, z: c.z },
    words: {
      name: "THE RAILWAY BRIDGE",
      light: "BLOW THE BRIDGE",
      under: "ON THE BRIDGE",
      done: "THE RAILWAY BRIDGE IS DOWN",
      weapon: "Bridge charge",
    },
  };
}

export function addNimyLandmarks(map: MapDefinition, add: Add, at: NimyPlaces) {
  const bank = map.terrain?.bankHeight ?? 0,
    S = nimyLandmarkSpots;
  // Stacked pieces stand on the ground where the lowest one does, which rolls
  // below the bank's level here and there: measured from the bank instead, a
  // kiln's shoulder hung in the air over its base.
  const foot = (p: Vec) => groundHeight(p.x, p.z, map);
  const iron = (building: string) => ({ building: "rail-" + building, part: "wall" as const, level: 0, style: "iron-girder" });

  // A: the railway bridge, in the two halves it breaks into when it is blown
  // (bridgeFalls): a deck, a riveted plate girder down each edge of it, and on
  // that a tall iron truss, tied across over the line. It stands well over the
  // quays, so the whole town can see it, and see it go. Then Lieutenant Dease's
  // machine-gun post in the embankment at the Nimy end, a sandbagged horseshoe.
  {
    const lm = { landmark: "railway-bridge" },
      c = at.railCrossing,
      half = (at.canalWidth + 4) / 2,
      bays = 4,
      rail = bank + 1.1,
      tall = 4.6;
    for (const [end, e] of [
      ["w", -1],
      ["e", 1],
    ] as const) {
      const x = c.x + (e * half) / 2;
      add(`railway-bridge-deck-${end}`, x, c.z, half, c.d, 0.12, "concrete", { walkable: true, maxHp: 2400, baseY: bank - 0.02 });
      for (const [side, s] of [
        ["n", -1],
        ["s", 1],
      ] as const) {
        const z = c.z + s * (c.d / 2 - 0.25),
          plate = `railway-bridge-plate-${end}${side}`,
          posts: string[] = [];
        add(plate, x, z, half, 0.5, rail - at.water, "masonry", { ...lm, baseY: at.water, maxHp: 2400, architecture: iron(plate) });
        for (let k = 0; k <= bays; k++) {
          const id = `railway-bridge-post-${end}${side}-${k}`;
          posts.push("village-" + id);
          add(id, c.x + e * (0.35 + (k * (half - 0.5)) / bays), z, k === bays ? 0.42 : 0.24, 0.3, tall, "masonry", {
            ...lm,
            baseY: rail,
            maxHp: 600,
            supports: ["village-" + plate],
            architecture: iron(id),
          });
        }
        add(`railway-bridge-chord-${end}${side}`, x, z, half + (e > 0 ? 0.2 : 0), 0.4, 0.45, "masonry", {
          ...lm,
          baseY: rail + tall,
          maxHp: 600,
          supports: posts,
          architecture: iron("chord"),
        });
      }
    }
    for (const [k, dx] of [-half + 0.3, -half / 2, half / 2, half - 0.3].entries()) {
      const end = dx < 0 ? "w" : "e";
      add(`railway-bridge-tie-${k}`, c.x + dx, c.z, 0.3, c.d - 0.9, 0.35, "masonry", {
        ...lm,
        baseY: rail + tall + 0.45,
        maxHp: 600,
        supports: [`village-railway-bridge-chord-${end}n`],
        architecture: iron("tie"),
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
