import { groundHeight, type Box, type MapDefinition } from "./map";

// How a failing kit-building piece comes down (docs/HOUSE_KIT.md). Shared by
// the simulation, which hurts whoever a toppling wall lands on, and the
// renderer, which leans the piece through its warning and then drops it, so
// what you see falling is what hits you.
//
// Walls topple about the foot of one face: exterior walls fall out into the
// street, interior partitions to a side fixed by their id. Floors, roofs,
// stairs and fittings drop, hinged on one edge so they come down tilted.

export interface KitFall {
  mode: "topple" | "drop";
  // Horizontal unit direction the piece leans and falls toward.
  dir: { x: number; z: number };
  // Point on the piece's foot that it turns about: the face it falls toward.
  hinge: { x: number; y: number; z: number };
  // Ground under the hinge, where the piece lands.
  floor: number;
  // How far past the hinge a toppled piece lands: its own height, plus a
  // little thrown out for every metre it falls.
  reach: number;
  // Half the length of the piece across the fall direction.
  halfSpan: number;
}

const hash = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 11);

export const kitFallRules = {
  // Degrees a wall leans out by the end of its warning, and a floor tilts.
  lean: 4.5,
  sag: 2.2,
  // Metres a floor or roof bay sags before it lets go.
  sagDrop: 0.08,
  // A toppling wall whose top stands less than this above the ground can't hurt.
  crushHeight: 1.6,
  // Soldiers this close outside the swept strip are still caught.
  crushMargin: 0.25,
  // Seconds a piece takes to come down, at the shortest and longest.
  minFall: 0.55,
  maxFall: 1.35,
  // Metres a falling wall carries outward per metre it drops.
  thrown: 0.3,
};

export function kitFall(map: MapDefinition, b: Box): KitFall {
  const a = b.architecture;
  const base = b.baseY ?? 0,
    seed = hash(b.id ?? `${b.x},${b.z}`);
  const alongX = b.w >= b.d;
  if (a?.part === "wall") {
    const sign = a.exterior ?? (seed & 1 ? 1 : -1);
    const dir = alongX ? { x: 0, z: sign } : { x: sign, z: 0 };
    const hinge = { x: b.x + (dir.x * b.w) / 2, y: base, z: b.z + (dir.z * b.d) / 2 };
    const floor = groundHeight(hinge.x, hinge.z, map);
    return {
      mode: "topple",
      dir,
      hinge,
      floor,
      reach: b.h + kitFallRules.thrown * Math.max(0, base - floor),
      halfSpan: (alongX ? b.w : b.d) / 2,
    };
  }
  // Drops hinge on whichever edge the id picks, tilting across the shorter span.
  const sign = seed & 2 ? 1 : -1;
  const dir = alongX ? { x: 0, z: sign } : { x: sign, z: 0 };
  const hinge = { x: b.x - (dir.x * b.w) / 2, y: base, z: b.z - (dir.z * b.d) / 2 };
  const floor = groundHeight(b.x, b.z, map);
  return { mode: "drop", dir, hinge, floor, reach: 0, halfSpan: (alongX ? b.w : b.d) / 2 };
}

// The strip of ground a toppling wall sweeps, or null when it can't hurt anyone.
export function kitCrushZone(fall: KitFall) {
  if (fall.mode !== "topple" || fall.hinge.y + fall.reach - fall.floor < kitFallRules.crushHeight) return null;
  const m = kitFallRules.crushMargin,
    across = { x: -fall.dir.z, z: fall.dir.x };
  const ends = [0, fall.reach].flatMap((t) =>
    [-1, 1].map((s) => ({
      x: fall.hinge.x + fall.dir.x * t + across.x * s * fall.halfSpan,
      z: fall.hinge.z + fall.dir.z * t + across.z * s * fall.halfSpan,
    })),
  );
  return {
    minX: Math.min(...ends.map((e) => e.x)) - m,
    maxX: Math.max(...ends.map((e) => e.x)) + m,
    minZ: Math.min(...ends.map((e) => e.z)) - m,
    maxZ: Math.max(...ends.map((e) => e.z)) + m,
    // Standing on the ground the wall lands on, not on a floor above it.
    minY: fall.floor - 0.6,
    maxY: fall.floor + 1.2,
  };
}

export const insideCrushZone = (zone: NonNullable<ReturnType<typeof kitCrushZone>>, p: { x: number; y: number; z: number }) =>
  p.x >= zone.minX && p.x <= zone.maxX && p.z >= zone.minZ && p.z <= zone.maxZ && p.y >= zone.minY && p.y <= zone.maxY;

// Seconds from letting go to landing: a free fall from the piece's height,
// slowed a little for a wall rotating about its foot.
export function kitFallSeconds(fall: KitFall, h: number) {
  const drop = Math.max(0, fall.hinge.y - fall.floor) + (fall.mode === "topple" ? h * 0.7 : 0);
  return Math.min(kitFallRules.maxFall, Math.max(kitFallRules.minFall, Math.sqrt((2 * Math.max(0.3, drop)) / 9.81) * 1.25));
}

export interface KitFallPose {
  // Degrees turned toward dir, about the hinge.
  angle: number;
  // Metres the hinge has dropped, and moved along dir.
  drop: number;
  out: number;
  landed: boolean;
}

// Through the warning (progress 0..1): a lean that creeps, then hurries, with
// a tremor that grows as it goes. Time is seconds since the warning began.
export function kitWarningPose(fall: KitFall, progress: number, seconds: number, seed = 0): KitFallPose {
  const t = Math.max(0, Math.min(1, progress)),
    ease = t * t * (3 - 2 * t) * 0.6 + t ** 4 * 0.4;
  const shake = Math.sin(seconds * 37 + seed) * 0.5 + Math.sin(seconds * 23.7 + seed * 1.7) * 0.5;
  const tremor = shake * 0.45 * t;
  if (fall.mode === "topple") return { angle: kitFallRules.lean * ease + tremor, drop: 0, out: 0, landed: false };
  return { angle: kitFallRules.sag * ease + tremor * 0.6, drop: kitFallRules.sagDrop * ease, out: 0, landed: false };
}

// Letting go: a wall goes over from its lean to flat, a floor tilts as it falls.
export function kitFallPose(fall: KitFall, h: number, seconds: number): KitFallPose {
  const total = kitFallSeconds(fall, h),
    u = Math.max(0, Math.min(1, seconds / total)),
    g = u * u;
  const height = Math.max(0, fall.hinge.y - fall.floor);
  if (fall.mode === "topple")
    return {
      angle: kitFallRules.lean + (90 - kitFallRules.lean) * g,
      drop: height * g,
      out: kitFallRules.thrown * height * u,
      landed: seconds >= total,
    };
  return {
    angle: kitFallRules.sag + 26 * u,
    drop: kitFallRules.sagDrop + Math.max(0, height - kitFallRules.sagDrop) * g,
    out: 0,
    landed: seconds >= total,
  };
}
