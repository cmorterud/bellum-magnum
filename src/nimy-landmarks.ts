import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";

// One shape per objective that names it from across the field (Cody's rule:
// every objective gets a landmark), for Nimy on 23 August 1914.
type Add = (id: string, x: number, z: number, w: number, d: number, h: number, kind?: Box["kind"], extra?: Partial<Box>) => Box;
export interface NimyPlaces {
  railwayBridge: Vec;
  swingBridge: Vec;
  lock: Vec;
  pottery: Vec;
  church: Vec;
  square: Vec;
  station: Vec;
  slagHeap: Vec;
  brewery: Vec;
  railCrossing: Vec & { w: number; d: number };
  lockCrossing: Vec & { w: number; d: number };
  canalWidth: number;
  bed: number;
}
// Where each landmark stands, for the tests and the match intro.
export const nimyLandmarkSpots = {
  dease: { x: 90.5, z: -54 },
  cabin: { x: 102.5, z: -10 },
  kilns: [
    { x: 6, z: -60 },
    { x: 14, z: -60 },
  ],
  potteryChimney: { x: 6, z: -46 },
  church: { x: 30, z: 26 },
  flag: { x: 28, z: 54 },
  clockTower: { x: -59, z: -44 },
  headframe: { x: -62, z: 40 },
  brewChimney: { x: -35, z: -7 },
};

export function addNimyLandmarks(map: MapDefinition, add: Add, at: NimyPlaces) {
  const bank = map.terrain?.bankHeight ?? 0,
    S = nimyLandmarkSpots;
  // Stacked pieces stand on the ground where the lowest one does, which rolls
  // below the bank's level here and there: measured from the bank instead, a
  // kiln's shoulder hung in the air over its base.
  const foot = (p: Vec) => groundHeight(p.x, p.z, map);
  const iron = (building: string) => ({ building: "rail-" + building, part: "wall" as const, level: 0, style: "iron-girder" });
  const brick = (building: string) => ({ building, part: "wall" as const, level: 0, style: "hainaut-brick-dark" });
  // Whatever garden wall stands where a landmark goes gives way to it.
  const clear = (x: number, z: number, w: number, d: number) => {
    for (let i = map.boxes.length - 1; i >= 0; i--) {
      const b = map.boxes[i];
      if (!/^village-(garden|boundary|outdoor)/.test(b.id ?? "")) continue;
      if (Math.abs(b.x - x) < (b.w + w) / 2 + 0.5 && Math.abs(b.z - z) < (b.d + d) / 2 + 0.5) map.boxes.splice(i, 1);
    }
  };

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
      for (const end of [-1, 1])
        add(
          `lock-beam-${side < 0 ? "n" : "s"}-${end < 0 ? "w" : "e"}`,
          c.x + end * (at.canalWidth / 2 + 2.4),
          z + side * 0.6,
          4.8,
          0.32,
          0.32,
          "wood",
          { ...lm, baseY: bank + 0.85 },
        );
    }
  }
  // D: the pottery's two brick bottle kilns and its square works chimney.
  {
    const lm = { landmark: "pottery" };
    S.kilns.forEach(({ x, z }, k) => {
      const y0 = foot({ x, z });
      clear(x, z, 5, 5);
      add(`kiln-${k}-base`, x, z, 4.6, 4.6, 3.6, "masonry", { ...lm, architecture: brick(`kiln-${k}`) });
      add(`kiln-${k}-shoulder`, x, z, 3.4, 3.4, 2.6, "masonry", {
        ...lm,
        baseY: y0 + 3.6,
        supports: [`village-kiln-${k}-base`],
        architecture: brick(`kiln-${k}-s`),
      });
      add(`kiln-${k}-neck`, x, z, 1.8, 1.8, 2.8, "masonry", {
        ...lm,
        baseY: y0 + 6.2,
        supports: [`village-kiln-${k}-shoulder`],
        architecture: brick(`kiln-${k}-n`),
      });
    });
    clear(S.potteryChimney.x, S.potteryChimney.z, 2, 2);
    add("pottery-chimney", S.potteryChimney.x, S.potteryChimney.z, 1.8, 1.8, 18, "masonry", {
      ...lm,
      architecture: brick("pottery-chimney"),
    });
  }
  // E: Nimy church, nave and west tower (the contributed church model).
  {
    const { x, z } = S.church,
      lm = { landmark: "church" };
    add("church-nave", x, z + 1.9, 8.6, 14.2, 8, "building", { ...lm, model: { name: "church", yaw: 90, x, z } });
    add("church-tower", x, z - 7.15, 3.8, 3.9, 14.5, "building", lm);
  }
  // F: the Belgian tricolour over the square, on a pole before the maison communale.
  {
    const { x, z } = S.flag,
      y0 = foot(S.flag),
      lm = { landmark: "square" };
    add("square-flagpole", x, z, 0.2, 0.2, 9, "wood", lm);
    add("square-tricolour", x, z + 1.3, 0.06, 2.4, 1.6, "wood", {
      ...lm,
      baseY: y0 + 7.2,
      supports: ["village-square-flagpole"],
      architecture: { building: "square-flag", part: "detail", level: 0, feature: "tricolour" },
    });
  }
  // G: the station's clock tower, square brick under a slate cap.
  {
    const { x, z } = S.clockTower,
      y0 = foot(S.clockTower),
      lm = { landmark: "station" },
      arch = { building: "station-tower", level: 0, style: "hainaut-brick" };
    clear(x, z, 4, 4);
    add("station-tower", x, z, 3.6, 3.6, 10, "masonry", { ...lm, architecture: { ...arch, part: "wall", exterior: 1, wallRow: 0 } });
    add("station-tower-clock", x, z, 3.8, 3.8, 3, "masonry", {
      ...lm,
      baseY: y0 + 10,
      supports: ["village-station-tower"],
      architecture: { ...arch, part: "wall", level: 1, feature: "clock" },
    });
    add("station-tower-cap", x, z, 4.2, 4.2, 0.6, "wood", { ...lm, baseY: y0 + 13, supports: ["village-station-tower-clock"] });
    add("station-tower-spike", x, z, 1.4, 1.4, 2.4, "wood", { ...lm, baseY: y0 + 13.6, supports: ["village-station-tower-cap"] });
  }
  // The brewery yard (a domination flag): the brewhouse chimney and a stack
  // of beer barrels by the gate.
  {
    const { x, z } = S.brewChimney,
      lm = { landmark: "brewery" };
    clear(x, z, 1.6, 1.6);
    add("brewery-chimney", x, z, 1.5, 1.5, 14, "masonry", { ...lm, architecture: brick("brewery-chimney") });
    add("brewery-barrels", at.brewery.x + 5, at.brewery.z + 4, 1.8, 0.9, 0.9, "wood", { ...lm, farmProp: "barrels" });
  }
  // H: the colliery headframe by the slag heap: four timber legs, a deck at
  // 11 m and the sheave wheel above it, and the brick winding house.
  {
    const { x, z } = S.headframe,
      lm = { landmark: "slag-heap" },
      y0 = groundHeight(x, z, map),
      legs: string[] = [];
    for (const [i, [dx, dz]] of (
      [
        [-1.4, -1.4],
        [1.4, -1.4],
        [-1.4, 1.4],
        [1.4, 1.4],
      ] as const
    ).entries()) {
      legs.push(`village-headframe-leg-${i}`);
      add(`headframe-leg-${i}`, x + dx, z + dz, 0.4, 0.4, 11 + y0 - groundHeight(x + dx, z + dz, map), "wood", {
        ...lm,
        baseY: groundHeight(x + dx, z + dz, map),
      });
    }
    add("headframe-deck", x, z, 3.4, 3.4, 0.4, "wood", { ...lm, baseY: y0 + 11, supports: legs });
    for (const side of [-1, 1])
      add(`headframe-post-${side < 0 ? "n" : "s"}`, x, z + side * 1.4, 0.28, 0.28, 3.4, "wood", {
        ...lm,
        baseY: y0 + 11.4,
        supports: ["village-headframe-deck"],
      });
    add("headframe-wheel", x, z, 0.3, 2.6, 2.6, "wood", {
      ...lm,
      baseY: y0 + 11.7,
      supports: ["village-headframe-post-n", "village-headframe-post-s"],
    });
    add("winding-house", x + 7, z, 5, 4, 4, "masonry", {
      ...lm,
      baseY: groundHeight(x + 7, z, map),
      architecture: { ...brick("winding-house"), exterior: 1, facade: { stories: 1, bays: 2, door: 0 } },
    });
  }
}
