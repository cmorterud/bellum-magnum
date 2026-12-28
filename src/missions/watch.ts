// Sentries who don't yet know anyone is there: they walk their beat, grow
// doubtful of what they half see and hear, go and look, and raise the alarm if
// they are sure and live long enough. The script plays them itself; once the
// alarm is up they fight as any soldier does (src/bot-brain.ts).
import { angleDelta, turnToward } from "../awareness";
import { exposedAimHeight, rifleHeight } from "../combat-rules";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { flareLight } from "../flares";
import { dist, inWire } from "../map";
import { pathfind } from "../navigation";
import { searchlightOn, sightLimit } from "../night";
import { smokeBlocks } from "../smoke";
import { floodDepth, onFloodTrack } from "../standing-water";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { climbOut, enemies, firedSince, onDifficulty, players } from "./crew";
import type { MissionState, Post, Sentry } from "./types";

export const watchRules = {
  // Half the angle he takes in, and how far he makes out a man standing, crouching, crawling or lying still, as a share of what the light allows.
  view: 1.05,
  stance: { standing: 1, crouched: 0.62, prone: 0.38 },
  flat: { recruit: 0.12, regular: 0.16, veteran: 0.18 },
  // How fast doubt grows at the edge of sight and right in front of him, a second.
  edge: 0.45,
  near: 2.8,
  sharp: { recruit: 0.4, regular: 0.6, veteran: 0.65 },
  // This close and in front of him, nobody is overlooked, but for a man lying still in the dark on the easier levels.
  plain: 2.6,
  treads: { recruit: 1.1, regular: 1.3, veteran: 1.5 },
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
  shouts: { recruit: 100, regular: 75, veteran: 70 },
  // A shot or a bomb this near is no mistaking; further off, up to `shot`, it sends him to look.
  shotSure: 26,
  shot: 75,
  // A comrade's shots, once somebody is found, draw him from this far.
  comrades: 45,
  // A dead comrade is seen this near.
  body: 11,
  // Under a flare whoever moves is made out this far off; whoever keeps slower than `still` is no plainer than in the dark.
  flare: { recruit: 40, regular: 55, veteran: 60 },
  still: 0.4,
  // In deep water a man shows this share of himself, unless he runs.
  water: { deep: 0.25, shows: 0.6 },
  // Metres off that wire is heard being cut by a man on his feet, or rattling as he shoves through it.
  tins: 14,
  // An empty tin thrown this near sends him to look, and keeps his mind on it this many ticks.
  tin: { heard: 15, doubt: 0.65, holds: 4 * 30 },
  // He goes to look no further than this from where he stands, and stops this far short of it to peer into the dark.
  strays: 24,
  comes: { recruit: 4.6, regular: 3.9, veteran: 3.2 },
  // A patrol keeps this far apart, and halts while a flare is brighter than this.
  spacing: 2.4,
  halts: 0.08,
  // Steps this near wake a man asleep in the same room, after this many seconds of them at his side.
  wakes: { near: 7, seconds: 1.1 },
  // What a man with a lantern sees by it.
  lantern: 9,
  // How much of his mind is on the party while shells come over.
  ducking: 0.35,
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

const wading = (g: Game, q: Soldier) =>
  !!g.map.flood && floodDepth(q.x, q.z, g.map) > watchRules.water.deep && !onFloodTrack(q.x, q.z, g.map);

/** How plainly this sentry sees that player, 0 to 1. */
export function sightOf(g: Game, p: Soldier, q: Soldier): number {
  const d = Math.hypot(q.x - p.x, q.z - p.z);
  const still = Math.hypot(q.vx, q.vz) < watchRules.still,
    beam = searchlightOn(g, q) > 0.05,
    lit = beam || (g.flares.flares.length > 0 && flareLight(g, q) > 0.05);
  // Under a flare it is enough to stand still; the searchlight passes over nobody but a man lying flat.
  const hides = still && (!beam || q.prone);
  const stance = q.prone || q.downed ? (still ? "flat" : "prone") : q.crouched ? "crouched" : "standing";
  // A man who freezes under a flare is one more hump in the mud.
  const tally = g.mission?.tally.dark;
  const unlit = { map: g.map, tick: g.tick, bursts: g.bursts, mission: tally === undefined ? undefined : { tally: { dark: tally } } };
  const light = Math.max(sightLimit(lit && hides ? unlit : g, q), watching(g.mission!, p)?.lantern ? watchRules.lantern : 0);
  const wet = !lit && Math.hypot(q.vx, q.vz) < 5 && wading(g, q) ? watchRules.water.shows : 1;
  const limit =
    Math.min(lit && !hides ? onDifficulty(g, watchRules.flare) : 60, light) *
    (stance === "flat" ? onDifficulty(g, watchRules.flat) : watchRules.stance[stance]) *
    wet;
  const plain = stance === "flat" && !(lit && !hides) ? onDifficulty(g, watchRules.treads) : watchRules.plain;
  if (d > Math.max(limit, plain)) return 0;
  if (Math.abs(angleDelta(p.yaw, facing(p, q))) > watchRules.view) return 0;
  const to = { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z },
    from = eyes(g, p);
  if (smokeBlocks(g, from, to) || g.collision.ray(from, to) < 0.99) return 0;
  return d < plain && Math.abs(q.y - p.y) < 1.6 ? 1 : Math.max(0.05, 1 - d / limit);
}
/** How far this player's going can be heard. */
export function noiseOf(g: Game, q: Soldier): number {
  if (q.downed) return 0;
  const speed = Math.hypot(q.vx, q.vz),
    low = q.prone || q.crouched;
  // Empty tins hang on the wire.
  const tins = (q.wireCut && !low) || (speed > 0.5 && inWire(q.x, q.z, g.map, q.team)) ? watchRules.tins : 0;
  const steps = low ? 0 : speed > 5 ? watchRules.runs : speed > 1.2 ? watchRules.walks : 0;
  // Water splashes round a man on his feet.
  return Math.max(tins, steps && wading(g, q) ? steps * 1.6 : steps);
}

function sure(g: Game, s: Sentry, at: V3) {
  if (s.sureAt !== undefined) return false;
  s.sureAt = g.tick;
  s.doubt = 1;
  s.sign = { x: at.x, y: at.y, z: at.z };
  return true;
}

function suspects(g: Game, s: Sentry, at: V3, doubt: number) {
  if (s.doubt >= doubt) return;
  s.doubt = doubt;
  s.sign = { x: at.x, y: at.y, z: at.z };
  s.signAt = g.tick;
}

/** Every sentry's senses for this tick. Returns a man who has just shouted, if one has. */
export function keepWatch(g: Game, m: MissionState, lost: Set<number>): Soldier | undefined {
  const party = players(g).filter((q) => q.hp > 0 && !q.away);
  const bangs: V3[] = party.filter((q) => firedSince(g, q)),
    tins: V3[] = [];
  for (const e of [...g.earlier, ...g.events])
    if (e.type === "grenadeExplosion") bangs.push(e.at);
    else if (e.type === "mission" && e.phase === "tin") tins.push(e.at);
  const ours = enemies(g).filter((q) => q.hp > 0 && !q.away && firedSince(g, q));
  const bodies = enemies(g).filter((p) => p.hp <= 0 && !p.away && p.lastDeath && !lost.has(p.id));
  // Under our own shells they crouch, hear nothing and see little.
  const ducks = g.tick < (m.tally.ducks ?? 0),
    sharp = onDifficulty(g, watchRules.sharp) * (ducks ? watchRules.ducking : 1);
  let alarm: Soldier | undefined;
  m.wary = [];
  for (const p of enemies(g)) {
    const s = watching(m, p);
    if (!s || p.hp <= 0) continue;
    if (s.asleep) {
      for (const q of party) {
        const d = dist(p, q);
        if (d > Math.min(watchRules.wakes.near, noiseOf(g, q)) || Math.abs(q.y - p.y) > 1.6) continue;
        s.doubt += ((1.2 - d / watchRules.wakes.near) * sharp) / watchRules.wakes.seconds / 30;
        s.sign = { x: q.x, y: q.y, z: q.z };
        s.signAt = g.tick;
      }
      // He wakes, and doesn't know yet what woke him.
      if (s.doubt >= 1 || bangs.some((b) => dist(b, p) < watchRules.shotSure)) {
        delete s.asleep;
        s.doubt = 0.6;
        s.signAt = g.tick;
      } else {
        if (g.tick - s.signAt > watchRules.forgets) s.doubt = Math.max(0, s.doubt - watchRules.calms / 30);
        if (s.doubt > 0.12) m.wary.push([p.id, Math.round(s.doubt * 10) / 10]);
        continue;
      }
    }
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
      const heard = noiseOf(g, q),
        d = dist(p, q);
      if (heard && !ducks && d < heard && Math.abs(q.y - p.y) < 3) {
        s.doubt = Math.max(s.doubt, Math.min(watchRules.heard, s.doubt + ((1 - d / heard) * 1.6 * sharp) / 30));
        if (!most) s.sign = { x: q.x, y: q.y, z: q.z };
        s.signAt = g.tick;
      }
    }
    const tin = tins.find((t) => dist(t, p) < watchRules.tin.heard && Math.abs(t.y - p.y) < 3.5);
    // Unless he has eyes on one of them, the clatter has all his mind.
    if (tin && !most && s.sureAt === undefined) {
      s.doubt = Math.max(s.doubt, watchRules.tin.doubt);
      s.sign = { x: tin.x, y: tin.y, z: tin.z };
      s.signAt = g.tick + watchRules.tin.holds;
    }
    const bang = bangs.sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (bang && dist(bang, p) < watchRules.shotSure) sure(g, s, bang);
    else if (bang && dist(bang, p) < watchRules.shot) suspects(g, s, bang, 0.9);
    const fight = ours.find((q) => dist(q, p) < watchRules.comrades);
    if (fight) suspects(g, s, fight, 0.6);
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
  if (s.asleep) {
    p.mode = "Asleep";
    c.prone = true;
    return c;
  }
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
    if (
      s.doubt >= watchRules.goes &&
      far > onDifficulty(g, watchRules.comes) &&
      far < watchRules.strays &&
      Math.abs(s.sign.y - p.y) < 1.4 &&
      walk(g, p, s, c, s.sign)
    )
      return c;
    c.yaw = turnToward(p.yaw, facing(p, s.sign) + (far < onDifficulty(g, watchRules.comes) + 0.3 ? Math.sin(g.tick / 18) * 0.9 : 0), 0.09);
    return c;
  }
  p.mode = "On watch";
  c.crouch = g.tick < (m.tally.ducks ?? 0);
  if (s.file) {
    if (flareLight(g, p) > watchRules.halts) {
      c.crouch = true;
      s.wait = g.tick + 45;
      return c;
    }
    const leader = g.players[s.file.leader];
    if (leader && leader !== p && leader.hp > 0 && watching(m, leader)) return follow(g, p, s, c, leader, s.file.place);
  }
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

// In the track of the man in front, a few paces behind him.
function follow(g: Game, p: Soldier, s: Sentry, c: Command, leader: Soldier, place: number): Command {
  const gap = watchRules.spacing * place,
    at = { x: leader.x - Math.sin(leader.yaw) * gap, y: leader.y, z: leader.z + Math.cos(leader.yaw) * gap };
  // While he stands and looks about, they keep their places.
  if (Math.hypot(leader.vx, leader.vz) > 0.3 && dist(p, at) > 0.8) walk(g, p, s, c, at);
  else c.yaw = turnToward(p.yaw, leader.yaw + (place % 2 ? 0.9 : -0.9) + Math.sin((g.tick + p.id * 97) / 45) * 0.5, 0.05);
  return c;
}

/** A man on his way to the gong: at a run, along the trenches where they lead there and straight for it where they don't. */
export function runTo(g: Game, p: Soldier, to: V3): Command {
  const c: Command = { ...idle(), yaw: p.yaw, pitch: 0 };
  p.target = -1;
  p.mode = "Running for the gong";
  if (!p.path.length || (g.tick + p.id) % 30 === 0) p.path = pathfind(p, to, g.map, true);
  while (p.path.length && dist(p, p.path[0]) < 0.8) p.path.shift();
  const next = p.path[0] ?? to,
    d = Math.max(0.1, dist(p, next));
  c.x = (next.x - p.x) / d;
  c.z = (next.z - p.z) / d;
  c.yaw = turnToward(p.yaw, facing(p, next), 0.25);
  return climbOut(g, p, c, to);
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
  const pace = s.errand?.runs ? 1 : s.doubt >= watchRules.goes ? watchRules.strides : watchRules.pace;
  c.x = ((next.x - p.x) / d) * pace;
  c.z = ((next.z - p.z) / d) * pace;
  return true;
}
