// Sentries who don't yet know anyone is there: they walk their beat, grow
// doubtful of what they half see and hear, go and look, and raise the alarm if
// they are sure and live long enough. The script plays them itself; once the
// alarm is up they fight as any soldier does (src/bot-brain.ts).
import { angleDelta, turnToward } from "../awareness";
import { exposedAimHeight, rifleHeight } from "../combat-rules";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { dist } from "../map";
import { pathfind } from "../navigation";
import { sightLimit } from "../night";
import { smokeBlocks } from "../smoke";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { enemies, firedSince, onDifficulty, players } from "./crew";
import type { MissionState, Post, Sentry } from "./types";

export const watchRules = {
  // Half the angle he takes in, and how far he makes out a man standing, crouching or lying, as a share of what the light allows.
  view: 1.05,
  stance: { standing: 1, crouched: 0.62, prone: 0.38 },
  // How fast doubt grows at the edge of sight and right in front of him, a second.
  edge: 0.45,
  near: 2.8,
  sharp: { recruit: 0.65, regular: 1, veteran: 1.35 },
  // This close and in front of him, nobody is overlooked.
  plain: 2.6,
  // Metres a runner and a walker are heard at; a man bent low makes no noise worth turning for.
  runs: 15,
  walks: 6.5,
  // What is only heard makes him look, never sure.
  heard: 0.6,
  // Doubt passes this long after the last sign, this fast.
  forgets: 3 * 30,
  calms: 0.16,
  // Doubt at which he turns to look, and at which he goes to look.
  turns: 0.3,
  goes: 0.5,
  // How long he stands staring and shouting before the alarm is up.
  shouts: { recruit: 75, regular: 54, veteran: 40 },
  // Shots and bombs are heard at once by everyone this near; a dead comrade is seen this near.
  shot: 75,
  body: 11,
  pace: 0.42,
  strides: 0.62,
};

const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, from.z - to.z);
const eyes = (g: Game, p: Soldier): V3 => ({ x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z });

export const sentry = (route: Post[]): Sentry => ({ kind: "watch", route, at: 0, wait: 0, doubt: 0, signAt: -1000 });
export const watching = (m: MissionState, p: Soldier) => {
  const role = m.roles[p.id];
  return role?.kind === "watch" ? role : undefined;
};

/** How plainly this sentry sees that player, 0 to 1. */
export function sightOf(g: Game, p: Soldier, q: Soldier): number {
  const d = Math.hypot(q.x - p.x, q.z - p.z);
  const stance = q.prone || q.downed ? "prone" : q.crouched ? "crouched" : "standing";
  const limit = Math.min(60, sightLimit(g, q)) * watchRules.stance[stance];
  if (d > Math.max(limit, watchRules.plain)) return 0;
  if (Math.abs(angleDelta(p.yaw, facing(p, q))) > watchRules.view) return 0;
  const to = { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z },
    from = eyes(g, p);
  if (smokeBlocks(g, from, to) || g.collision.ray(from, to) < 0.99) return 0;
  return d < watchRules.plain && Math.abs(q.y - p.y) < 1.6 ? 1 : Math.max(0.05, 1 - d / limit);
}
/** How far this player's going can be heard. */
export function noiseOf(q: Soldier): number {
  if (q.prone || q.downed || q.crouched) return 0;
  const speed = Math.hypot(q.vx, q.vz);
  return speed > 5 ? watchRules.runs : speed > 1.2 ? watchRules.walks : 0;
}

function sure(g: Game, s: Sentry, at: V3) {
  if (s.sureAt !== undefined) return false;
  s.sureAt = g.tick;
  s.doubt = 1;
  s.sign = { x: at.x, y: at.y, z: at.z };
  return true;
}

/** Every sentry's senses for this tick. Returns the man who has just raised the alarm, if one has. */
export function keepWatch(g: Game, m: MissionState, lost: Set<number>): Soldier | undefined {
  const party = players(g).filter((q) => q.hp > 0 && !q.away);
  const bangs: V3[] = party.filter((q) => firedSince(g, q));
  for (const e of [...g.earlier, ...g.events]) if (e.type === "grenadeExplosion") bangs.push(e.at);
  const bodies = enemies(g).filter((p) => p.hp <= 0 && !p.away && p.lastDeath && !lost.has(p.id));
  const sharp = onDifficulty(g, watchRules.sharp);
  let alarm: Soldier | undefined;
  m.wary = [];
  for (const p of enemies(g)) {
    const s = watching(m, p);
    if (!s || p.hp <= 0) continue;
    let most = 0;
    for (const q of party) {
      const seen = sightOf(g, p, q);
      if (seen > 0) {
        s.doubt += ((seen >= 1 ? 7 : watchRules.edge + (watchRules.near - watchRules.edge) * seen) * sharp) / 30;
        if (seen >= most) s.sign = { x: q.x, y: q.y, z: q.z };
        most = Math.max(most, seen);
        s.signAt = g.tick;
        continue;
      }
      const heard = noiseOf(q),
        d = dist(p, q);
      if (heard && d < heard && Math.abs(q.y - p.y) < 3) {
        s.doubt = Math.max(s.doubt, Math.min(watchRules.heard, s.doubt + ((1 - d / heard) * 1.6 * sharp) / 30));
        if (!most) s.sign = { x: q.x, y: q.y, z: q.z };
        s.signAt = g.tick;
      }
    }
    const bang = bangs.find((b) => dist(b, p) < watchRules.shot);
    if (bang) sure(g, s, bang);
    // He comes on a comrade lying dead.
    if ((g.tick + p.id) % 6 === 0)
      for (const b of bodies)
        if (
          dist(b, p) < watchRules.body &&
          Math.abs(angleDelta(p.yaw, facing(p, b))) < watchRules.view &&
          g.collision.ray(eyes(g, p), { x: b.x, y: b.y + 0.35, z: b.z }) > 0.97
        ) {
          lost.add(b.id);
          sure(g, s, b);
        }
    if (s.doubt >= 1 && s.sign && sure(g, s, s.sign)) g.emit({ type: "mission", phase: "spotted", actor: p.id });
    if (s.sureAt !== undefined) {
      s.doubt = 1;
      if (g.tick - s.sureAt >= onDifficulty(g, watchRules.shouts)) alarm ??= p;
    } else if (g.tick - s.signAt > watchRules.forgets) s.doubt = Math.max(0, s.doubt - watchRules.calms / 30);
    if (s.doubt > 0.12) m.wary.push([p.id, Math.round(s.doubt * 10) / 10]);
  }
  return alarm;
}

/** What a sentry does this tick. */
export function sentryCommand(g: Game, m: MissionState, p: Soldier): Command | undefined {
  const s = watching(m, p);
  if (!s) return undefined;
  const c: Command = { ...idle(), yaw: p.yaw, pitch: 0 };
  p.target = -1;
  if (s.sureAt !== undefined && s.sign) {
    p.mode = "Alarmed";
    c.yaw = turnToward(p.yaw, facing(p, s.sign), 0.2);
    c.aim = true;
    return c;
  }
  if (s.doubt >= watchRules.turns && s.sign) {
    p.mode = "Listening";
    const far = dist(p, s.sign);
    s.wait = g.tick + 60;
    if (s.doubt >= watchRules.goes && far > 2.2 && Math.abs(s.sign.y - p.y) < 1.4 && walk(g, p, s, c, s.sign)) return c;
    c.yaw = turnToward(p.yaw, facing(p, s.sign) + (far < 2.5 ? Math.sin(g.tick / 18) * 0.9 : 0), 0.09);
    return c;
  }
  p.mode = "On watch";
  const at = s.route[s.at % s.route.length];
  if (dist(p, at) > 0.9 && g.tick >= s.wait) {
    if (walk(g, p, s, c, at)) return c;
    s.wait = g.tick + 45;
  }
  if (dist(p, at) <= 0.9 && s.arrived !== s.at) {
    s.arrived = s.at;
    s.wait = g.tick + 90 + ((p.id * 37 + s.at * 53) % 90);
  } else if (g.tick >= s.wait && s.route.length > 1 && s.arrived === s.at) {
    s.at = (s.at + 1) % s.route.length;
    s.arrived = undefined;
  }
  c.yaw = turnToward(p.yaw, (at.yaw ?? p.yaw) + (at.yaw === undefined ? 0 : Math.sin((g.tick + p.id * 97) / 45) * 0.6), 0.05);
  return c;
}

// Along the trenches to a place at a sentry's pace. False when there is no way on.
function walk(g: Game, p: Soldier, s: Sentry, c: Command, to: V3): boolean {
  if (!s.way || Math.hypot(s.way.x - to.x, s.way.z - to.z) > 2) {
    s.way = { x: to.x, y: to.y, z: to.z };
    p.path = pathfind(p, to, g.map, true);
  }
  while (p.path.length && dist(p, p.path[0]) < 0.7) p.path.shift();
  const next = p.path[0] ?? to,
    d = dist(p, next);
  if (d < 0.3) return false;
  c.yaw = turnToward(p.yaw, facing(p, next), 0.12);
  // He turns before he steps off.
  if (Math.abs(angleDelta(c.yaw, facing(p, next))) > 0.8) return true;
  const pace = s.doubt >= watchRules.goes ? watchRules.strides : watchRules.pace;
  c.x = ((next.x - p.x) / d) * pace;
  c.z = ((next.z - p.z) / d) * pace;
  return true;
}
