// The second airman of Eye in the Sky: the enemy has him, and walks him to his
// own trench between a handful of guards. The gunner picks them off, the party
// cuts them off, and whoever cuts his rope brings him back on his own feet.
import { idle, type Command } from "../../command";
import { dist } from "../../map";
import { pathfind } from "../../navigation";
import { fresh, moveTo, type State } from "../../stand-in-players";
import type { Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { bringOn, enemies, onDifficulty, standing } from "../crew";
import type { MissionState } from "../types";
import { marchOf, on } from "./ground";
import { afoot, forFoot } from "./plane";
import { eyeRules } from "./rules";
import { layTrail, lengthOf, placeOn, toward, type Trail } from "./trail";

const R = eyeRules.captive;
type Flat = { x: number; z: number };
// Laid again from the same two places whenever it is wanted: nothing of it needs to be sent or kept.
const trails = new WeakMap<Game, Trail>();
export function trailOf(g: Game, m: MissionState): Trail {
  let t = trails.get(g);
  if (!t) {
    const { from, to } = marchOf(m);
    trails.set(g, (t = layTrail([from, ...pathfind(from, to, g.map, true), to])));
  }
  return t;
}
/** How far they still have to go with him. */
export const toTheirTrench = (g: Game, m: MissionState) => Math.max(0, lengthOf(trailOf(g, m)) - (m.tally.walked ?? 0));

const guards = (g: Game, m: MissionState) => enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "guard");
/** The one who has hold of him: the nearest, once the last is down. */
function holder(g: Game, m: MissionState) {
  const own = guards(g, m),
    man = g.players[m.tally.captive],
    had = own.find((p) => p.id === m.tally.holder);
  if (had) return had;
  const next = own.sort((a, b) => dist(a, man) - dist(b, man))[0];
  if (next) m.tally.holder = next.id;
  else delete m.tally.holder;
  return next;
}

/** Puts the two of them, prisoner and escort, on the field. */
export function takeHim(g: Game, m: MissionState, man: Soldier) {
  const t = trailOf(g, m),
    start = placeOn(t, 0);
  Object.assign(man, on(g.map, start), { yaw: start.yaw });
  m.tally.captive = man.id;
  m.tally.walked = 0;
  m.tally.alarmAt = -1000;
  const n = forFoot(g, R.guards);
  for (let i = 0; i < n; i++) {
    const p = bringOn(g, m, on(g.map, { ...stand(t, 0, i), yaw: start.yaw }), { kind: "guard", place: i });
    if (p && i === 0) m.tally.holder = p.id;
  }
}
// Beside him, then ahead and behind on either side.
function stand(t: Trail, at: number, place: number): Flat {
  const s = placeOn(t, Math.max(0, at + [0.4, 4, -3, 6.5, -5.5, 9, -8, 11][place % 8])),
    side = place === 0 ? 1.1 : place % 2 ? -1.4 : 1.6;
  return { x: s.x + Math.cos(s.yaw) * side, z: s.z + Math.sin(s.yaw) * side };
}

/** Once a tick while they have him: how far they have got. True once they are home with him. */
export function march(g: Game, m: MissionState): boolean {
  const t = trailOf(g, m),
    man = g.players[m.tally.captive],
    men = afoot(g).filter(standing),
    own = guards(g, m),
    hold = holder(g, m);
  const near = Math.min(...own.flatMap((p) => men.map((q) => dist(p, q)))),
    hit = own.some((p) => g.tick - (p.lastHit?.tick ?? -1000) < 20);
  if (near < R.sees || hit) m.tally.alarmAt = g.tick;
  const held = !!hold && dist(hold, man) < 3.6,
    pressed = !!hold && men.some((q) => dist(q, hold) < R.holds);
  const at = placeOn(t, m.tally.walked);
  if (held && !pressed && dist(man, at) < 2.6) {
    m.tally.walked += lengthOf(t) / (onDifficulty(g, R.seconds) * 30);
    m.tally.stuckAt = g.tick;
  } else if (!hold || pressed || dist(hold, man) > 12) m.tally.stuckAt = g.tick;
  else if (g.tick - (m.tally.stuckAt ?? g.tick) > 4 * 30) {
    // Caught on something: over it, the two of them.
    Object.assign(man, on(g.map, at));
    Object.assign(hold, on(g.map, stand(t, m.tally.walked, 0)));
    m.tally.stuckAt = g.tick;
  }
  return m.tally.walked >= lengthOf(t) - 1;
}
/** Whether nobody is by him any more, so that his rope can be cut. */
export const left = (g: Game, m: MissionState) => !guards(g, m).some((p) => dist(p, g.players[m.tally.captive]) < R.by);

/** A guard walking beside him; nothing once he has somebody to shoot at, who is then his own affair. */
export function guardCommand(g: Game, m: MissionState, p: Soldier, place: number): Command | undefined {
  if (m.tally.captive === undefined || m.tally.freed) return undefined;
  const t = trailOf(g, m),
    holds = m.tally.holder === p.id,
    close = afoot(g).some((q) => standing(q) && dist(q, p) < R.holds);
  if (holds ? close : g.tick - m.tally.alarmAt < R.fights) return undefined;
  if (holds) {
    const man = g.players[m.tally.captive];
    if (dist(p, man) > 3) return { ...toward(p, man, 1), sprint: true };
  }
  const to = stand(t, m.tally.walked, holds ? 0 : place || 1),
    lag = dist(p, to) > 3;
  return { ...toward(p, to, lag ? 1 : 0.5), sprint: lag && dist(p, to) > 8 };
}

const legs = new WeakMap<Game, State>();
/** After somebody, or to a place, on his own feet. */
export function runTo(g: Game, p: Soldier, c: Command, to: Flat, key: string, near: number) {
  let st = legs.get(g);
  if (!st) legs.set(g, (st = fresh()));
  return moveTo(g, p, st, c, to, key, near);
}
/** The prisoner himself: pulled along, on his knees when they stop, and after his friends once he is free. */
export function captiveCommand(g: Game, m: MissionState, p: Soldier): Command {
  const c: Command = { ...idle(), yaw: p.yaw, pitch: 0 };
  if (m.tally.freed) {
    const lead = afoot(g)
      .filter(standing)
      .sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!lead || dist(lead, p) > R.follows) return { ...c, crouch: true };
    const far = dist(lead, p);
    if (runTo(g, p, c, lead, "friend", 2.6)) return { ...c, crouch: lead.crouched || lead.prone };
    c.sprint = far > 6;
    return c;
  }
  const hold = g.players[m.tally.holder ?? -1];
  if (!hold || hold.hp <= 0 || dist(hold, p) > 3.4) return { ...c, crouch: true };
  const at = placeOn(trailOf(g, m), m.tally.walked);
  if (dist(p, at) < 0.3) return c;
  return toward(p, at, 0.6);
}
