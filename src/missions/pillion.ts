// Two on one horse: a rider who comes by a friend who is down sweeps him up
// behind the saddle, and one on foot may climb up behind a friend who has
// stopped for him. Behind, he goes where the horse goes, looks about and shoots.
import { revivedBy } from "../downed";
import type { V3 } from "../engine/vec";
import { groundHeight } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { players, standing } from "./crew";

export const pillionRules = {
  // How near he has to pass, and how fast he may be going: a canter will do.
  reach: 3.2,
  speed: 7.6,
  // A man on his feet needs the horse all but still.
  climbs: 2.5,
  // Where he sits: behind the saddle, and a little over the rider's shoulder.
  back: 0.62,
  up: 0.16,
};
const R = pillionRules;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
type Field = Pick<Game, "humanPlayerIds" | "mission" | "players">;

export const behindHim = (g: { players: readonly Soldier[] }, rider: Pick<Soldier, "id">) => g.players.find((q) => q.behind === rider.id);
/** The friend on the ground this rider could take up as he goes by. */
export function fallenInReach(g: Field, p: Soldier): Soldier | undefined {
  const h = p.horse;
  if (!h || h.tied || h.rail || h.speed > R.speed || h.air !== undefined || behindHim(g, p)) return undefined;
  return players(g)
    .filter((q) => q !== p && q.downed && q.hp > 0 && flat(p, q) < R.reach)
    .sort((a, b) => flat(p, a) - flat(p, b))[0];
}
/** The friend whose horse a man on foot could climb up on. */
export const seatInReach = (g: Field, p: Soldier): Soldier | undefined =>
  players(g).find(
    (q) =>
      q !== p &&
      standing(q) &&
      q.horse &&
      !q.horse.tied &&
      !q.horse.rail &&
      q.horse.speed < R.climbs &&
      flat(p, q) < R.reach &&
      !behindHim(g, q),
  );

export function takeUp(g: Game, rider: Soldier, p: Soldier) {
  if (p.downed) revivedBy(g, p, rider);
  p.behind = rider.id;
  p.crouched = p.prone = false;
  p.hop = p.fall = p.mantle = p.melee = p.tending = null;
  p.vx = p.vz = 0;
  seat(g, rider);
  g.emit({ type: "mission", phase: "horse", news: "up", actor: rider.id, mate: p.id, at: { x: p.x, y: p.y, z: p.z } });
}
/** Keeps whoever is behind him where the horse has gone. */
export function seat(g: Pick<Game, "players">, rider: Soldier) {
  const p = rider.horse && behindHim(g, rider);
  if (p) Object.assign(p, placeBehind(rider, rider.horse!.yaw));
}
export const placeBehind = (at: V3, yaw: number): V3 => ({
  x: at.x - Math.sin(yaw) * R.back,
  y: at.y + R.up,
  z: at.z + Math.cos(yaw) * R.back,
});
/** Down on his own feet, on the side away from the one the rider gets off on. */
export function setDown(g: Game, p: Soldier, roomAt: (g: Game, x: number, z: number) => boolean) {
  const yaw = g.players[p.behind!]?.horse?.yaw ?? p.yaw,
    from = { x: p.x, z: p.z };
  p.behind = undefined;
  for (const [across, back] of [
    [0.95, 0],
    [-0.95, 0],
    [0, 1.4],
    [1.8, 0.8],
    [-1.8, 0.8],
    [0, 3],
  ]) {
    p.x = from.x + Math.cos(yaw) * across - Math.sin(yaw) * back;
    p.z = from.z + Math.sin(yaw) * across + Math.cos(yaw) * back;
    if (roomAt(g, p.x, p.z)) break;
  }
  p.y = groundHeight(p.x, p.z, g.map);
  p.vx = p.vz = 0;
}
/** Once a tick: nobody stays up behind a man who has lost his horse, or once he is hit himself. */
export function pillions(g: Game, roomAt: (g: Game, x: number, z: number) => boolean) {
  for (const p of g.players) {
    if (p.behind === undefined) continue;
    const rider = g.players[p.behind];
    if (p.hp <= 0 || p.downed || !rider?.horse || rider.hp <= 0 || rider.downed) setDown(g, p, roomAt);
    else seat(g, rider);
  }
}
