import { groundHeight, type MapDefinition } from "./map";
import { standInRules } from "./soldier-standins";
import { trenchStretches } from "./trench-dressing";
import { trainingCampDressed, trainingCampFigures } from "./training-camp";

// Life behind the line (polish A5 PR 2). Purely cosmetic figures drawn with
// their army's stand-in pieces (src/soldier-standins.ts): no colliders, no
// AI, nothing to shoot. On trench maps each side gets a sentry or two on the
// rear-most firing steps, looking toward the enemy, and a ration party of
// three walking in file behind the line and back. A figure is only drawn
// beyond stand-in distance from the eye and while no enemy is within
// `clearOfFight` of it, so it never stands in a real fight. (Stretcher
// bearers are real soldiers, from the wounds feature, so there are none here.)
export const rearRules = {
  clearOfFight: 30,
  sentries: 2,
  party: 3,
  // Metres walked each way, the gap between men, and walking pace (m/s).
  route: 22,
  gap: 1.6,
  pace: 1.2,
};

type Team = "blue" | "red";
export type RearFigure = {
  team: Team;
  kind: "sentry" | "carrier";
  // Sentries stand at `at` facing `yaw` (game convention: forward (sin, -cos)).
  at: { x: number; z: number };
  yaw: number;
  // Carriers walk from `at` to `to` and back; `offset` is metres behind the leader.
  to?: { x: number; z: number };
  offset?: number;
  // Drawn nearer than stand-in distance (the depot's figures, which the
  // course passes close by).
  near?: number;
};

export function rearFigures(map: MapDefinition): RearFigure[] {
  if (trainingCampDressed(map)) return trainingCampFigures(map);
  const t = map.terrain;
  if (!t?.trenchLines?.length) return [];
  const figures: RearFigure[] = [];
  for (const team of ["blue", "red"] as const) {
    const own = map.spawn[team],
      enemy = map.spawn[team === "blue" ? "red" : "blue"];
    const toEnemy = Math.atan2(enemy.x - own.x, -(enemy.z - own.z));
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - enemy.x, p.z - enemy.z);
    // Rear-most firing steps, a few metres apart. Maps without authored
    // firing steps use posts against the front wall of their trench lines.
    const authored: { x: number; z: number }[] = (t.firingPositions ?? []).filter((f) => f.team === team);
    const posts: { x: number; z: number }[] = authored.length
      ? authored
      : trenchStretches(map)
          .filter((s) => s.team === team)
          .map((s) => ({ x: s.floorX - s.rear * Math.max(0, s.half - 0.45), z: (s.z0 + s.z1) / 2 + (s.z1 - s.z0) * 0.2 }));
    const steps: { x: number; z: number }[] = posts.sort((a, b) => far(b) - far(a));
    const chosen: typeof steps = [];
    for (const step of steps) {
      if (chosen.length >= rearRules.sentries) break;
      if (chosen.every((c) => Math.hypot(c.x - step.x, c.z - step.z) > 8)) chosen.push(step);
    }
    for (const step of chosen) figures.push({ team, kind: "sentry", at: { x: step.x, z: step.z }, yaw: toEnemy });
    // The ration party walks across the field a little in front of the spawn,
    // where the ground is fairly level.
    const fx = Math.sin(toEnemy),
      fz = -Math.cos(toEnemy),
      sx = Math.cos(toEnemy),
      sz = Math.sin(toEnemy);
    const mid = { x: own.x + fx * 8, z: own.z + fz * 8 };
    const a = { x: mid.x - (sx * rearRules.route) / 2, z: mid.z - (sz * rearRules.route) / 2 };
    const b = { x: mid.x + (sx * rearRules.route) / 2, z: mid.z + (sz * rearRules.route) / 2 };
    const heights = [0, 0.25, 0.5, 0.75, 1].map((k) => groundHeight(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, map));
    if (Math.max(...heights) - Math.min(...heights) > 1.2) continue;
    for (let i = 0; i < rearRules.party; i++) figures.push({ team, kind: "carrier", at: a, to: b, yaw: 0, offset: i * rearRules.gap });
  }
  return figures;
}

// Where a figure is at `seconds`, which way it faces and how far into its stride.
export function rearPose(f: RearFigure, seconds: number) {
  if (f.kind === "sentry" || !f.to) return { x: f.at.x, z: f.at.z, yaw: f.yaw, walking: 0, phase: 0 };
  const length = Math.hypot(f.to.x - f.at.x, f.to.z - f.at.z);
  // Ping-pong along the route; each man `offset` metres behind the leader.
  const travelled = Math.max(0, seconds * rearRules.pace - (f.offset ?? 0));
  const lap = travelled % (2 * length),
    back = lap > length,
    along = back ? 2 * length - lap : lap;
  const k = along / length;
  const dx = (f.to.x - f.at.x) / length,
    dz = (f.to.z - f.at.z) / length;
  const heading = back ? Math.atan2(-dx, dz) : Math.atan2(dx, -dz);
  return {
    x: f.at.x + (f.to.x - f.at.x) * k,
    z: f.at.z + (f.to.z - f.at.z) * k,
    yaw: heading,
    walking: 1,
    phase: (travelled / standInRules.stride) * Math.PI * 2,
  };
}

// A figure is drawn only far from the eye and clear of any enemy.
export function rearVisible(
  at: { x: number; z: number },
  eye: { x: number; z: number },
  enemies: { x: number; z: number }[],
  near: number = standInRules.leave,
) {
  if (Math.hypot(at.x - eye.x, at.z - eye.z) < near) return false;
  for (const e of enemies) if (Math.hypot(at.x - e.x, at.z - e.z) < rearRules.clearOfFight) return false;
  return true;
}
