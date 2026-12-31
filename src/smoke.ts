import { foliageBlocks } from "./vegetation";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { V3, Vec } from "./engine/vec";
import { groundHeight, type MapDefinition } from "./map";
import { standardSupply } from "./soldier-classes";
import { dustBetween, dustClouds } from "./shell-dust";

export interface SmokeCloud extends V3 {
  id: number;
  actor: number;
  team: Team;
  bornAt: number;
  expiresAt: number;
}
export const smokeRules = {
  perSpawn: standardSupply.smokes,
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
/** The ellipsoid a cloud fills now: what hides, and so what is drawn (src/render/effects.ts drawSmoke). */
export function smokeShape(cloud: SmokeCloud, tick: number) {
  const density = smokeDensity(cloud, tick);
  return { density, radius: smokeRules.radius * (0.3 + 0.7 * density), height: smokeRules.height * (0.5 + 0.5 * density) };
}
// How much of the way from `from` to `to` (0 to 1) lies inside an ellipsoid cloud.
function throughCloud(from: V3, to: V3, cloud: V3, radius: number, height: number): number {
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
  if (discriminant <= 0) return 0;
  const root = Math.sqrt(discriminant);
  return Math.max(0, Math.min(1, (-b + root) / (2 * a)) - Math.max(0, (-b - root) / (2 * a)));
}
// Metres of thick smoke or dust that hide what is behind them.
export const smokeOpaque = 1.5;
type Seen = Pick<Game, "smokeClouds" | "tick"> & Partial<Pick<Game, "map">> & { artillery?: Partial<Pick<Game["artillery"], "reports">> };
/** Every cloud of smoke and shell dust hanging at `tick`, for the drawing of what they hide. */
export function hangingClouds(g: Pick<Game, "smokeClouds"> & { artillery?: Seen["artillery"] }, map: MapDefinition, tick: number) {
  const smoke = g.smokeClouds.map((c) => ({ x: c.x, y: c.y, z: c.z, ...smokeShape(c, tick) }));
  return [...smoke, ...dustClouds({ tick, map, artillery: g.artillery })].filter((c) => c.density > 0);
}
// Integrate the visible segment through each cloud, smoke and shell dust
// alike; the same envelope drives rendering.
export function smokeBlocks(g: Seen, from: V3, to: V3): boolean {
  return (!!g.map && foliageBlocks(g.map, from, to)) || smokeHides(g, from, to);
}
/** Smoke and shell dust alone, for those who see over the leaves or through them: tank crews, gun layers, a man pointing. */
export function smokeHides(g: Seen, from: V3, to: V3): boolean {
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  if (length < 0.001) return false;
  let opacity = 0;
  for (const cloud of g.smokeClouds) {
    const { density, radius, height } = smokeShape(cloud, g.tick);
    if (density <= 0) continue;
    opacity += throughCloud(from, to, cloud, radius, height) * length * density;
    if (opacity >= smokeOpaque) return true;
  }
  if (g.artillery?.reports?.length)
    dustBetween(g, from, to, (dust) => {
      opacity += throughCloud(from, to, dust, dust.radius, dust.height) * length * dust.density;
    });
  return opacity >= smokeOpaque;
}
