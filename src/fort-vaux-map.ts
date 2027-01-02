// Fort Vaux, June 1916: a fort fought through from the top down.
//
// Three levels lie one above another. The roof is open ground in daylight,
// torn by shell holes (src/fort-roof.ts). Under it run the galleries, by
// lamplight, and under those the Cistern, in the dark. Eight stairs lead down
// from the roof (inside each entry, through the holes blown into the two
// stores, from the service gallery and up the south wall of the yard), and two
// from the galleries to the Cistern.
//
// x runs from the French entry (-x) to the breach the Germans came in by (+x);
// y is up from the Cistern's floor.
import type { Box, MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { fortLamps, type FortLamp } from "./fort-lamps";
import { roofBoxes, roofFurniture, roofHeight, roofHoles, roofPoints } from "./fort-roof";
import { box, fortLevels, fortStep, slabsOver, wallsFor, type FortRect, type FortStair } from "./fort-plan";
import { breachable, breachHoles, breachPoints, turretMoment, turretsMoment } from "./fort-breach";
import { barricadeSpots, type BarricadeSpot } from "./barricades";

export interface FortRoom extends FortRect {
  id: string;
  name: string;
  /** Its floor. */
  y: number;
  vault?: true;
}
export interface FortLayout {
  levels: typeof fortLevels;
  /** Rooms and passages of the galleries, then those of the Cistern's level. */
  rooms: FortRoom[];
  passages: FortRect[];
  lowRooms: FortRoom[];
  lowPassages: FortRect[];
  stairs: FortStair[];
  yard: FortRect;
  yardPassage: { z: number; width: number };
  // The short way from the central casemate's south wall into the yard, along z.
  yardLink: { x: number; width: number };
  water: FortRect;
  waterHeight: number;
  ceilings: Box[];
  /** In the roof. */
  shellHoles: (Vec & { radius: number })[];
  /** The holes its turrets leave once they are blown up (src/fort-breach.ts). */
  breaches: FortRect[];
  lamps: FortLamp[];
  barricades: BarricadeSpot[];
  // serviceEntry is where each side's stores room opens onto the service passage;
  // the yard is the way round between the Barracks and the east casemate.
  approach: { serviceEntry: Record<"blue" | "red", Vec>; yard: Vec };
}

export { fortLevel, fortLevels, inFortRect, type FortRect, type FortStair } from "./fort-plan";
const downSteps = Math.round(fortLevels.gallery / fortStep.rise),
  upSteps = Math.round((fortLevels.roof - fortLevels.gallery) / fortStep.rise);
const { cistern: low, gallery, roof: top } = fortLevels;

const rooms: FortRoom[] = [
  { id: "rear", name: "Rear entry", x0: -57, x1: -42, z0: -7, z1: 7, y: gallery },
  { id: "barracks", name: "Barracks", x0: -37, x1: -22, z0: -7, z1: 7, y: gallery, vault: true },
  { id: "west-stores", name: "West stores", x0: -35, x1: -24, z0: -22, z1: -12, y: gallery },
  { id: "central", name: "Central casemate", x0: -8, x1: 8, z0: -7, z1: 7, y: gallery, vault: true },
  { id: "east-stores", name: "East stores", x0: 24, x1: 35, z0: -22, z1: -12, y: gallery },
  { id: "casemate", name: "East casemate", x0: 22, x1: 37, z0: -7, z1: 7, y: gallery, vault: true },
  { id: "breach", name: "Breached entry", x0: 42, x1: 57, z0: -7, z1: 7, y: gallery },
];
const lowRooms: FortRoom[] = [
  { id: "cistern", name: "Cistern", x0: -8, x1: 8, z0: -7, z1: 7, y: low, vault: true },
  { id: "powder", name: "Powder store", x0: -7, x1: 7, z0: 16, z1: 27, y: low },
];
const yard: FortRect = { x0: -8, x1: 8, z0: 14, z1: 25 };
const yardPassage = { z: 19, width: 3.5 };
const yardLink = { x: 0, width: 3.6 };
const serviceRoute: [number, number][] = [
  [-25, -19],
  [-18, -19],
  [-18, -16],
  [18, -16],
  [18, -19],
  [25, -19],
];
const water: FortRect = { x0: -7.7, x1: 6.35, z0: -6.7, z1: 4.9 };

const flight = (
  id: string,
  axis: "x" | "z",
  foot: number,
  dir: 1 | -1,
  side: [number, number],
  base: number,
  steps: number,
  rubble?: true,
): FortStair => {
  const end = foot + dir * steps * fortStep.run,
    a = Math.min(foot, end),
    b = Math.max(foot, end);
  const across = axis === "x" ? { x0: a, x1: b, z0: side[0], z1: side[1] } : { x0: side[0], x1: side[1], z0: a, z1: b };
  return { id, axis, dir, foot, base, steps, ...across, ...(rubble ? { rubble } : {}) };
};
const down = (id: string, foot: number, dir: 1 | -1, side: [number, number]) => flight(id, "x", foot, dir, side, low, downSteps);
const up = (id: string, axis: "x" | "z", foot: number, dir: 1 | -1, side: [number, number], rubble?: true) =>
  flight(id, axis, foot, dir, side, gallery, upSteps, rubble);
// Down to the Cistern, one on each flank, turned about it like its doors.
const lowStairs = [down("low-west", -10.125, -1, [-4.4, -2.2]), down("low-east", 10.125, 1, [2.2, 4.4])];
const roofStairs = [
  up("rear", "x", -55.2, 1, [4.6, 6.8]),
  up("breach", "x", 55.2, -1, [4.6, 6.8]),
  up("west-stores", "x", -25.5, -1, [-14.4, -12.2], true),
  up("east-stores", "x", 25.5, 1, [-14.4, -12.2], true),
  up("service", "z", -17.75, -1, [-1.1, 1.1]),
  up("yard-west", "x", -1.1, -1, [22.6, 24.8]),
  up("yard-east", "x", 1.1, 1, [22.6, 24.8]),
];
const stairs = [...lowStairs, ...roofStairs];
// Where a stair down leaves its gallery, and where it comes out below.
const landings: FortRect[] = [
  { x0: -19, x1: -17, z0: -4.4, z1: -2 },
  { x0: 17, x1: 19, z0: 2, z1: 4.4 },
];
const lowPassages: FortRect[] = [
  { x0: -10.125, x1: -7.8, z0: -4.4, z1: -2.2 },
  { x0: 7.8, x1: 10.125, z0: 2.2, z1: 4.4 },
  { x0: -1.8, x1: 1.8, z0: 6.8, z1: 16.2 },
];
// The turns break sight lines into the spawns and across the service passage.
// Paths overlap rooms by half their width, making a continuous floor plan.
const routes: { points: [number, number][]; width: number }[] = [
  {
    points: [
      [-43, 0],
      [-36, 0],
    ],
    width: 4,
  },
  {
    points: [
      [-23, 0],
      [-17, 0],
      [-17, 3],
      [-7, 3],
    ],
    width: 4,
  },
  {
    points: [
      [7, -3],
      [17, -3],
      [17, 0],
      [23, 0],
    ],
    width: 4,
  },
  {
    points: [
      [36, 0],
      [43, 0],
    ],
    width: 4,
  },
  {
    points: [
      [-52, -6],
      [-52, -11],
      [-48, -11],
      [-48, -17],
      [-32, -17],
    ],
    width: 3.5,
  },
  {
    points: [
      [52, -6],
      [52, -11],
      [48, -11],
      [48, -17],
      [32, -17],
    ],
    width: 3.5,
  },
  { points: serviceRoute, width: 3.5 },
  {
    points: [
      [0, -16],
      [0, -6],
    ],
    width: 3.6,
  },
  // The central casemate opens on both flanks: north to the service passage, south to the yard.
  {
    points: [
      [yardLink.x, 6],
      [yardLink.x, yard.z0 + 1],
    ],
    width: yardLink.width,
  },
  {
    points: [
      [-29, 6],
      [-29, yardPassage.z],
      [yard.x0 + 1, yardPassage.z],
    ],
    width: yardPassage.width,
  },
  {
    points: [
      [29, 6],
      [29, yardPassage.z],
      [yard.x1 - 1, yardPassage.z],
    ],
    width: yardPassage.width,
  },
];
const passages = [
  ...routes.flatMap(({ points, width }) =>
    points.slice(1).map(([x, z], i) => {
      const [fromX, fromZ] = points[i],
        r = width / 2;
      return { x0: Math.min(x, fromX) - r, x1: Math.max(x, fromX) + r, z0: Math.min(z, fromZ) - r, z1: Math.max(z, fromZ) + r };
    }),
  ),
  ...landings,
];
const center = (r: FortRect) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
export const fortVault = { spring: 2.85, crown: 4.25, segments: 12 };
export const fortVaultHeight = (fraction: number) => fortVault.spring + (fortVault.crown - fortVault.spring) * Math.sin(fraction * Math.PI);
const vaultColliders = [...rooms, ...lowRooms]
  .filter((r) => r.vault)
  .flatMap((room) =>
    Array.from({ length: fortVault.segments }, (_, i) => {
      const depth = (room.z1 - room.z0) / fortVault.segments;
      const base = fortVaultHeight((i + 0.5) / fortVault.segments);
      return box(
        `fort-vault-${room.id}-${i}`,
        { ...room, z0: room.z0 + i * depth, z1: room.z0 + (i + 1) * depth },
        room.y + base,
        4.45 - base,
      );
    }),
  );
const upperSpaces = [...rooms, ...passages, ...lowStairs, ...roofStairs, yard],
  lowSpaces = [...lowRooms, ...lowPassages, ...lowStairs];
const slab = (prefix: string, y0: number, y1: number) => (r: FortRect, i: number) => box(`${prefix}-${i}`, r, y0, y1 - y0);
const vaulted = rooms.filter((r) => r.vault);
// A stair to the roof opens the ceiling over all but its first few steps.
const openShafts = roofStairs.map((s) => ({ ...s }));
const ceilings = [
  ...slabsOver([...passages, ...lowStairs, ...rooms.filter((r) => !r.vault)], [...vaulted, yard, ...openShafts]).map(
    slab("fort-roof", gallery + 2.85, gallery + 4.25),
  ),
  ...slabsOver(
    [...lowPassages, ...lowRooms.filter((r) => !r.vault)],
    lowRooms.filter((r) => r.vault),
  ).map(slab("fort-roof-low", low + 2.75, gallery - 0.2)),
];
const walkable = (b: Box): Box => ({ ...b, walkable: true });
const floors = slabsOver([...rooms, ...passages, yard, ...roofStairs], lowStairs)
  .map(slab("fort-floor", gallery - 0.2, gallery))
  .map(walkable);
const solid = [...wallsFor(upperSpaces, "fort-wall", gallery, 4.25), ...wallsFor(lowSpaces, "fort-low-wall", low, gallery - 0.2)];
const steps = stairs.flatMap((s) =>
  Array.from({ length: s.steps }, (_, i) => {
    const a = s.foot + s.dir * i * fortStep.run,
      b = a + s.dir * fortStep.run,
      span = { [`${s.axis}0`]: Math.min(a, b), [`${s.axis}1`]: Math.max(a, b) };
    return walkable(box(`fort-stair-${s.id}-${i}`, { ...s, ...span } as FortRect, s.base, fortStep.rise * (i + 1)));
  }),
);
const walkway = [
  box("fort-walkway-south", { x0: -8, x1: 8, z0: water.z1, z1: 7 }, low, 0.18),
  box("fort-walkway-east", { x0: water.x1, x1: 8, z0: -7, z1: water.z1 }, low, 0.18),
].map(walkable);

const furnish = (
  id: string,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  feature?: "bed" | "workbench",
  baseY = gallery,
): Box => ({
  id: `fort-${id}`,
  x,
  z,
  w,
  d,
  h,
  baseY,
  kind: "wood",
  maxHp: 64,
  ...(feature
    ? { architecture: { building: "fort", part: "detail", level: 0, feature } }
    : { farmProp: id.startsWith("barrel") ? "barrels" : "crate" }),
});
const contents: Box[] = [
  ...[-34, -31.5, -26, -23.8].flatMap((x, i) => [-5.75, 5.75].map((z, side) => furnish(`bunk-${i}-${side}`, x, z, 2, 1.1, 0.85, "bed"))),
  furnish("bench", -28.5, -4.9, 2.4, 1, 1, "workbench"),
  furnish("barrel-stores-west", -30, -20.65, 1.55, 0.9, 1),
  furnish("crate-stores-east", 31, -20.65, 1.6, 1.2, 1.03),
  // Clear of the foot of the rubble, should the turret go up.
  furnish("crate-casemate-north", 35.2, -5.6, 2.4, 1.25, 1.15),
  furnish("bench-casemate", 24, 5.7, 2, 1.1, 0.95, "workbench"),
  furnish("barrel-casemate", 34, 4.8, 1.65, 1, 0.95),
  furnish("crate-yard-west", -5.8, 20.2, 2.4, 1.4, 1.15),
  furnish("crate-yard-east", 4.7, 16.2, 2.1, 1.15, 0.9),
  // The central casemate, turned into a dressing station.
  ...[-5.6, 5.6].flatMap((x, i) => [-5.6, 5.6].map((z, side) => furnish(`cot-${i}-${side}`, x, z, 2, 1.1, 0.85, "bed"))),
  furnish("table-central", 0, 1.6, 2.4, 1, 0.95, "workbench"),
  furnish("table-central-north", 0, -1.6, 2.4, 1, 0.95, "workbench"),
  // Empty powder racks below: something to stand behind at the French last stand.
  furnish("crate-powder-west", -4.4, 19, 1.6, 1.2, 1.05, undefined, low),
  furnish("crate-powder-east", 4.4, 19, 1.6, 1.2, 1.05, undefined, low),
  furnish("barrel-powder", -5.6, 25.6, 1.55, 0.9, 1, undefined, low),
  {
    id: "fort-cistern-barricade",
    x: -0.8,
    z: 1.45,
    w: 2.8,
    d: 0.48,
    h: 1.02,
    kind: "wood",
    maxHp: 76,
    architecture: { building: "fort", part: "detail", level: 0, feature: "barricade" },
  },
  // Its twin across the flag. Everything added to the Cistern is point-symmetric
  // about the room's center, like its two doors.
  {
    id: "fort-cistern-barricade-east",
    x: 0.8,
    z: -1.45,
    w: 2.8,
    d: 0.48,
    h: 1.02,
    kind: "wood",
    maxHp: 76,
    architecture: { building: "fort", part: "detail", level: 0, feature: "barricade" },
  },
  // Low cover off each end wall; the northern one stands on the walkway.
  furnish("crate-cistern-south", -2.6, -5.6, 1.6, 1, 1.05, undefined, low),
  { ...furnish("crate-cistern-north", 2.6, 5.6, 1.6, 1, 1.05), baseY: 0.18 },
];
// Stone piers carry the Cistern's vault two paces inside each door, on
// the line between the two doors. Nobody walking in is in view of the far door,
// and there is hard cover within a step. The room is point-symmetric about its
// center, so each team gets the same pier.
const cisternPiers = [
  { x: -5.6, z: -2.4 },
  { x: 5.6, z: 2.4 },
].map(({ x, z }, i) => {
  const room = lowRooms.find((r) => r.id === "cistern")!,
    top = fortVaultHeight((z - room.z0) / (room.z1 - room.z0));
  return box(`fort-pier-${i}`, { x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 }, 0, top + 0.1);
});
// Two flags on the roof, two in the galleries and one at the bottom.
const flags = [
  { id: "A", name: "Observation dome", x: -20, z: 1, y: top },
  { id: "B", name: "Gun turret", x: 20, z: 1, y: top },
  { id: "C", name: "Barracks", x: -29.5, z: 0, y: gallery, home: "blue" },
  { id: "D", name: "East casemate", x: 29.5, z: 0, y: gallery, home: "red" },
  { id: "E", name: "Cistern", x: 0, z: 0, y: low, draw: 25 },
] satisfies MapDefinition["sectors"];

// Waypoints for the bots. The passages every 1.25 m along their routes, the
// rooms on a grid, each stair at five heights, and the roof on a wider grid.
const grid = (r: FortRect, y: number, spacing = 1.5, clear: FortRect[] = []) => {
  const along = (a: number, b: number) => {
    const n = Math.max(1, Math.floor((b - a - 1.6) / spacing + 1e-6) + 1);
    return Array.from({ length: n }, (_, i) => (a + b) / 2 + (i - (n - 1) / 2) * spacing);
  };
  return along(r.x0, r.x1).flatMap((x) =>
    along(r.z0, r.z1).flatMap((z) =>
      clear.some((c) => x > c.x0 - 0.5 && x < c.x1 + 0.5 && z > c.z0 - 0.5 && z < c.z1 + 0.5) ? [] : [{ x, z, y }],
    ),
  );
};
const routePoints = routes.flatMap(({ points }) =>
  points.slice(1).flatMap(([x, z], i) => {
    const [fromX, fromZ] = points[i],
      n = Math.max(1, Math.ceil(Math.hypot(x - fromX, z - fromZ) / 1.25));
    return Array.from({ length: n + (i === points.length - 2 ? 1 : 0) }, (_, j) => ({
      x: fromX + ((x - fromX) * j) / n,
      z: fromZ + ((z - fromZ) * j) / n,
      y: gallery,
    }));
  }),
);
const stairPoints = stairs.flatMap((s) => {
  const middle = s.axis === "x" ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2,
    at = (along: number, y: number) => (s.axis === "x" ? { x: along, z: middle, y } : { x: middle, z: along, y });
  const treads: Vec[] = [];
  for (let i = 0; i < s.steps; i += 3) treads.push(at(s.foot + s.dir * (i + 0.5) * fortStep.run, s.base + fortStep.rise * (i + 1)));
  treads.push(at(s.foot + s.dir * (s.steps - 0.5) * fortStep.run, s.base + fortStep.rise * s.steps));
  const end = s.foot + s.dir * s.steps * fortStep.run;
  // A step off each end of it.
  for (const off of [0.6, 1.5]) {
    treads.push(at(s.foot - s.dir * off, s.base));
    const out = at(end + s.dir * off, 0);
    treads.push({ ...out, y: s.base === low ? gallery : roofHeight(out.x, out.z) });
  }
  return treads;
});

// A step off each end of a stair.
const stairways = stairs.map((s) => {
  const middle = s.axis === "x" ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2,
    at = (along: number, y: number) => (s.axis === "x" ? { x: along, z: middle, y } : { x: middle, z: along, y });
  return {
    foot: at(s.foot - s.dir * 0.6, s.base),
    head: at(s.foot + s.dir * (s.steps * fortStep.run + 0.6), s.base === low ? gallery : fortLevels.roof),
  };
});

const boxes = [
  ...solid,
  ...floors,
  ...ceilings,
  ...vaultColliders,
  ...steps,
  ...walkway,
  ...cisternPiers,
  ...contents,
  ...roofBoxes(roofStairs, yard),
  ...roofFurniture,
];

export const fortVauxMap: MapDefinition = {
  id: "fort-vaux",
  name: "Fort Vaux",
  width: 122,
  depth: 64,
  navSpacing: 2.5,
  defaultTeamSize: 12,
  maxTeamSize: 16,
  scoring: "domination",
  artillery: false,
  stairways,
  moment: turretMoment,
  fort: {
    levels: fortLevels,
    rooms,
    passages,
    lowRooms,
    lowPassages,
    stairs,
    yard,
    yardPassage,
    yardLink,
    water,
    waterHeight: 0.13,
    ceilings,
    shellHoles: roofHoles,
    breaches: breachHoles.turret,
    lamps: fortLamps,
    barricades: barricadeSpots,
    approach: {
      serviceEntry: {
        blue: { x: serviceRoute[0][0], z: serviceRoute[0][1] },
        red: { x: serviceRoute.at(-1)![0], z: serviceRoute.at(-1)![1] },
      },
      yard: { ...center(yard), y: gallery },
    },
  },
  spawn: { blue: { x: -49.5, z: -0.6, y: gallery }, red: { x: 49.5, z: -0.6, y: gallery } },
  // The Germans hold the ground outside and come over the roof. Every flag of
  // a level must fall before they can go down to the next. The French garrison
  // of the lower gallery comes up again at its west end: with both stairs at its
  // back it nearly always held C and D together until the clock ran out (bot battles).
  // So, and with the Germans 8 m nearer at first, they won 6 of 12 (2027-01-01).
  offensive: {
    attacker: "red",
    goRound: 1,
    phases: [
      { flags: ["A", "B"], spawn: { red: { x: 42, z: -1, y: top }, blue: { x: 0, z: 18.2, y: gallery } } },
      { flags: ["C", "D"], spawn: { red: { x: 0, z: -10, y: top }, blue: { x: -49.5, z: -0.6, y: gallery } } },
      { flags: ["E"], spawn: { red: { x: 49.5, z: -0.6, y: gallery } } },
    ],
    pool: { perSoldier: 9, perPhase: 6 },
    clock: { start: 480, perPhase: 60 },
    even: () => fortEven(),
  },
  sectors: flags,
  // Under the roof from one blown store to the other, and up behind the observation dome.
  coveredWays: [
    [
      { x: 36.5, z: -13.3, y: top },
      { x: 26.5, z: -13.3, y: gallery },
      { x: 25, z: -18.5, y: gallery },
      { x: 18, z: -17.5, y: gallery },
      { x: 0, z: -16, y: gallery },
      { x: -18, z: -17.5, y: gallery },
      { x: -25, z: -18.5, y: gallery },
      { x: -26.5, z: -13.3, y: gallery },
      { x: -36.5, z: -13.3, y: top },
    ],
  ],
  navigationPoints: [
    ...routePoints,
    ...stairPoints,
    ...rooms.flatMap((r) => grid(r, r.y, 1.5, stairs)),
    ...landings.flatMap((r) => grid(r, gallery, 1)),
    // Down the middle of the way from each passage to its landing.
    ...[0, 1.2, 2.2].flatMap((z) => [
      { x: -17.9, z: -z, y: gallery },
      { x: 17.9, z, y: gallery },
    ]),
    ...grid(yard, gallery, 1.5, stairs),
    ...lowRooms.flatMap((r) => grid(r, r.y)),
    ...lowPassages.flatMap((r) => grid(r, low, 1)),
    ...roofPoints(stairs, yard),
    ...breachPoints.turret,
  ],
  buildings: [...rooms, ...lowRooms].map((room) => ({
    id: room.id,
    name: room.name,
    ...center(room),
    w: room.x1 - room.x0,
    d: room.z1 - room.z0,
    baseY: room.y,
    stories: 1,
    posts: [],
  })),
  boxes: breachable(boxes, breachHoles.turret),
};
/** Where nobody attacks, the dome over the Barracks goes up with the turret. */
const fortEven = (): MapDefinition => {
  const { offensive: _, ...rest } = fortVauxMap;
  return {
    ...rest,
    fort: { ...fortVauxMap.fort!, breaches: breachHoles.both },
    moment: turretsMoment,
    navigationPoints: [...fortVauxMap.navigationPoints!, ...breachPoints.both.slice(breachPoints.turret.length)],
    boxes: breachable(boxes, breachHoles.both),
  };
};
