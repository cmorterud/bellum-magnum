import { foliageBlocks } from "./vegetation";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { V3, Vec } from "./engine/vec";
import { groundHeight, type MapDefinition } from "./map";

export interface SmokeCloud extends V3 {
  id: number;
  actor: number;
  team: Team;
  bornAt: number;
  expiresAt: number;
}
export const smokeRules = {
  perSpawn: 1,
  botSpawnDelay: 10 * 30,
  fuse: 75,
  lifetime: 20 * 30,
  grow: 45,
  fade: 90,
  radius: 6.5,
  height: 3.2,
};

export function botSmokeAvailable(g: Game, p: Soldier): boolean {
  return p.smokes > 0 && g.tick >= p.botSmokeReadyAt && !g.humanPlayerIds.includes(p.id);
}

/** How a bot throws a canister to land on `at`, from a stand. */
export function lobSmoke(map: MapDefinition, p: Pick<Soldier, "x" | "y" | "z">, at: Vec): { yaw: number; pitch: number } {
  const range = Math.max(1, Math.hypot(at.x - p.x, at.z - p.z)),
    speed2 = 13 * 13;
  const dy = groundHeight(at.x, at.z, map) + 0.15 - (p.y + 1.95);
  const discriminant = speed2 * speed2 - 10 * (10 * range * range + 2 * dy * speed2);
  const elevation = discriminant >= 0 ? Math.atan((speed2 - Math.sqrt(discriminant)) / (10 * range)) : 0.65;
  return { yaw: Math.atan2(at.x - p.x, -(at.z - p.z)), pitch: Math.max(0.15, elevation) - 0.65 };
}

export function smokeDensity(cloud: SmokeCloud, tick: number): number {
  return Math.max(0, Math.min(1, (tick - cloud.bornAt) / smokeRules.grow, (cloud.expiresAt - tick) / smokeRules.fade));
}
// Integrate the visible segment through each ellipsoid; the same envelope drives rendering.
export function smokeBlocks(g: Pick<Game, "smokeClouds" | "tick"> & Partial<Pick<Game, "map">>, from: V3, to: V3): boolean {
  if (g.map && foliageBlocks(g.map, from, to)) return true;
  let opacity = 0;
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  if (length < 0.001) return false;
  for (const cloud of g.smokeClouds) {
    const density = smokeDensity(cloud, g.tick);
    if (density <= 0) continue;
    const radius = smokeRules.radius * (0.3 + 0.7 * density),
      height = smokeRules.height * (0.5 + 0.5 * density);
    const x = (from.x - cloud.x) / radius,
      y = (from.y - cloud.y) / height,
      z = (from.z - cloud.z) / radius;
    const dx = (to.x - from.x) / radius,
      dy = (to.y - from.y) / height,
      dz = (to.z - from.z) / radius;
    const a = dx * dx + dy * dy + dz * dz,
      b = 2 * (x * dx + y * dy + z * dz),
      c = x * x + y * y + z * z - 1;
    const discriminant = b * b - 4 * a * c;
    if (discriminant <= 0) continue;
    const root = Math.sqrt(discriminant);
    const entry = Math.max(0, (-b - root) / (2 * a)),
      exit = Math.min(1, (-b + root) / (2 * a));
    opacity += Math.max(0, exit - entry) * length * density;
    if (opacity >= 1.5) return true;
  }
  return false;
}
