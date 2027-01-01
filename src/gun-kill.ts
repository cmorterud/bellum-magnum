// Which type of gun a player made a kill with, for what it earns him (src/gun-fittings.ts).
import { gunTypeOf, type GunType } from "./gun-fittings";
import type { Event, Soldier } from "./sim-types";
import { weaponStats } from "./weapon-stats";

export const gunTypeNamed = (weapon: string | undefined) => gunTypeOf(weaponStats.find((w) => w.name === weapon));

/** The type of gun this player killed an enemy with, in his own hands. */
export function gunKill(players: readonly Soldier[], e: Event, me: number): GunType | undefined {
  if (e.type !== "death" || e.killer !== me || e.actor === me || e.report?.kind !== "bullet") return undefined;
  const p = players[me];
  if (!p || players[e.actor]?.team === p.team) return undefined;
  if (p.tank !== undefined || p.sidecar !== undefined || p.mountedGun !== undefined || p.aloft) return undefined;
  return gunTypeNamed(e.report.weapon);
}
