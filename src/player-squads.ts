// Squads of players in a public battle (src/coop/protocol.ts CoopSetup.public):
// each side's players fall into squads of four by seat. Seats alternate sides,
// so seats 0-7 hold a squad of four a side, 8-15 the next, and so on; a
// newcomer takes the lowest free seat on the short side and so fills the
// squad with a gap first. In a squad's own room (one side, four seats) every
// player is in one squad. Nothing here is sent: every screen works it out.
//
// A dead player may deploy on a squadmate (Soldier.deployAt = "mate:<id>")
// who is alive, on his feet and out of the fight for the moment.
import { clearSpawnSpot } from "./spawn-front";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Vec } from "./engine/vec";

export const squadSize = 4;
/** A player's squad number: seats 0-7 are squad 0 on both sides, 8-15 squad 1. */
export const playerSquad = (id: number) => Math.floor(id / (squadSize * 2));
/** The other players in p's squad, on his side. */
export function squadMates(g: Pick<Game, "humanPlayerIds" | "players">, p: Pick<Soldier, "id" | "team">): Soldier[] {
  return g.humanPlayerIds.flatMap((id) => {
    const q = g.players[id];
    return q && q.id !== p.id && q.team === p.team && playerSquad(q.id) === playerSquad(p.id) ? [q] : [];
  });
}

export const squadSpawnRules = {
  // A squadmate hit this recently is in a fight: nobody lands beside him.
  quietTicks: 5 * 30,
  // Nor beside one with an enemy this close.
  enemyClear: 20,
  // How far behind him (against where he faces) the newcomer stands.
  behind: 2.5,
};
export const mateDeploy = (id: number) => `mate:${id}`;
export const deployMate = (deployAt: string | undefined) => (deployAt?.startsWith("mate:") ? Number(deployAt.slice(5)) : undefined);

/** Why p can't deploy on mate now, or null when he can. */
export function mateUnavailable(g: Game, p: Soldier, mate: Soldier | undefined): string | null {
  if (!mate || mate.team !== p.team || !g.humanPlayerIds.includes(mate.id) || playerSquad(mate.id) !== playerSquad(p.id))
    return "not in your squad";
  if (mate.hp <= 0 || mate.downed) return "down";
  if (g.map.sky) return "aboard";
  if (mate.aloft) return "in the plane";
  if (mate.lastHit && g.tick - mate.lastHit.tick < squadSpawnRules.quietTicks) return "under fire";
  const near = squadSpawnRules.enemyClear ** 2;
  if (g.players.some((q) => q.team !== mate.team && q.hp > 0 && !q.aloft && !q.coat && (q.x - mate.x) ** 2 + (q.z - mate.z) ** 2 < near))
    return "enemy close";
  return null;
}

/** Where p deploys on his chosen squadmate, or null (that mate can't take him now). */
export function squadDeployment(g: Game, p: Soldier): Vec | null {
  const id = deployMate(p.deployAt);
  if (id === undefined) return null;
  const mate = g.players[id];
  if (mateUnavailable(g, p, mate)) return null;
  // He faces (sin yaw, -cos yaw), as a soldier's view does.
  const back = -Math.sign(Math.sin(mate.yaw)) || (p.team === "blue" ? -1 : 1);
  const at = { x: mate.x - Math.sin(mate.yaw) * squadSpawnRules.behind, z: mate.z + Math.cos(mate.yaw) * squadSpawnRules.behind };
  return clearSpawnSpot(g, p, at, back, 4);
}
