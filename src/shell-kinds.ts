// Smoke shells: the battery's other shell (high explosive is the default and
// lives in src/artillery.ts). They land and burst into the same clouds as a
// smoke grenade (src/smoke.ts), only bigger and longer: eight lay a screen.
import type { Vec } from "./engine/vec";
import { groundHeight } from "./map";
import type { SmokeCloud } from "./smoke";
import type { Team } from "./sim-types";
import type { Game } from "./simulation";

export type ShellKind = "smoke";
export const shellKinds = ["smoke"] as const;

export const smokeShellRules = {
  // Lasts and spreads more than a grenade's cloud (smokeRules).
  lifetime: 45 * 30,
  // How far ahead of the fire for effect the screen is thickest.
  burst: 1.8,
};

export function burstSmokeShell(g: Game, at: Vec, actor: number, team: Team, shell: number): SmokeCloud {
  const cloud: SmokeCloud = {
    id: ++g.smokeSequence,
    actor,
    team,
    x: at.x,
    z: at.z,
    y: groundHeight(at.x, at.z, g.map) + smokeShellRules.burst,
    bornAt: g.tick,
    expiresAt: g.tick + smokeShellRules.lifetime,
  };
  g.smokeClouds.push(cloud);
  g.emit({
    type: "smokeBloom",
    actor,
    grenade: -shell,
    cloud: cloud.id,
    at: { x: cloud.x, y: cloud.y, z: cloud.z },
    expiresAt: cloud.expiresAt,
  });
  return cloud;
}
