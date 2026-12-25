// What the score needs to know of the battle (src/music-director.ts), read off
// the game for the soldier on this page. It never changes anything.
import { objectiveOpen } from "./offensive";
import { ordersToWin } from "./orders";
import type { Game } from "./simulation";
import type { Event } from "./sim-types";
import type { Situation } from "./music-director";

/** Fighting this close (m) is your fight. */
const nearby = 30;

/** What hangs on this moment for the soldier on this page. */
export function situation(g: Game): Situation {
  const p = g.localPlayer,
    until = Math.max(g.standTo, g.offensive?.zeroHour && !g.offensive.zeroHour.whistled ? g.offensive.zeroHour.at : 0),
    waiting = Math.max(0, (until - g.tick) / 30),
    down = p.hp <= 0 || !!p.downed;
  let floor = 0;
  if (waiting > 0 || g.phase !== "playing") return { waiting, down, floor };
  // A mission is won by stealth or on its own clock; only its shooting counts.
  if (g.mission) return { waiting, down, floor: g.mission.tally.alarm !== undefined ? 0.5 : 0 };
  const inRing = g.sectors.some((s, i) => objectiveOpen(g, i) && Math.hypot(s.x - p.x, s.z - p.z) < 14 && (s.contested || !!s.capturers));
  if (inRing) floor = 0.5;
  if (g.hold) {
    if (g.hold.phase === "wave") floor = Math.max(floor, g.hold.wave >= g.hold.waves ? 0.8 : 0.3);
    return { waiting, down, floor };
  }
  const left = ((g.offensive?.deadline ?? g.orders?.deadline ?? g.duration) - g.tick) / 30;
  if (left < 60) floor = Math.max(floor, 0.8);
  // One order won by either side decides the match, or a fuse is burning.
  if (g.orders && (g.orders.charge || Math.min(g.scores.blue, g.scores.red) === ordersToWin(g.map) - 1)) floor = Math.max(floor, 0.8);
  // The attack's last phase: everything is on this one.
  if (g.offensive && g.offensive.phase >= g.offensive.phases.length - 1) floor = Math.max(floor, inRing ? 0.8 : 0.3);
  if (g.ctf?.flags.some((f) => f.state === "carried" && f.carrier === p.id)) floor = Math.max(floor, 0.8);
  if (p.plate) floor = Math.max(floor, 0.8);
  return { waiting, down, floor };
}

/** How much an event stirs the soldier on this page. */
export function stirs(g: Game, e: Event): number {
  const me = g.localPlayerId,
    p = g.localPlayer,
    close = (at?: { x: number; z: number }) => !!at && Math.hypot(at.x - p.x, at.z - p.z) < nearby;
  switch (e.type) {
    case "damage":
      return e.kind === "gas" ? 0 : e.actor === me ? 0.22 : e.source === me ? 0.16 : 0;
    case "death":
      return e.killer === me ? 0.2 : close(g.players[e.actor]) ? 0.07 : 0;
    case "nearMiss":
      return e.actor === me ? 0.07 : 0;
    case "artilleryImpact":
    case "grenadeExplosion":
      return close(e.at) ? 0.07 : 0;
    case "melee":
      return e.phase === "start" && (e.actor === me || e.target === me) ? 0.2 : 0;
    case "capture":
      return 0.18;
    case "offensive":
      return 0.5;
    case "hold":
      return e.phase === "wave" ? 0.3 : 0;
    case "mission":
      return e.phase === "alarm" ? 0.5 : 0;
    default:
      return 0;
  }
}
