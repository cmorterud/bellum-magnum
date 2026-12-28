// The cavalry charge: one to four players ride in the front line of a hundred
// horses over a kilometre of open plain, over the first trench, and then deal
// with the machine guns and the charges in the wells behind it. Where it is
// ridden is one ChargeSetting (src/cavalry/setting.ts); everything here holds
// for any of them. How a horse goes is src/cavalry/horse.ts, where the riders
// nobody steers have got to is src/cavalry/course.ts.
import { idle, type Command } from "../command";
import {
  gunTimes,
  isPlayerPlace,
  legAt,
  lineAt,
  lineSpeed,
  playerPlace,
  riderAt,
  riderCount,
  secondsTo,
  shellsBetween,
  type ShellFall,
} from "../cavalry/course";
import {
  bladeReaches,
  horseRules,
  horseTouches,
  newHorse,
  plainHeight,
  rideGround,
  rideStep,
  wayOut,
  type Horse,
  type Rail,
} from "../cavalry/horse";
import { beersheba, trenchAt, type ChargeSetting } from "../cavalry/setting";
import { wrapAngle, type V3 } from "../engine/vec";
import { dismount } from "../emplacements";
import { blocked, groundHeight } from "../map";
import { nestOwner } from "../map-armoury";
import { pathfind } from "../navigation";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { chargeBeats } from "./charge-beats";
import { bringOn, enemies, forParty, goalInReach, isPlayer, onDifficulty, placeAt, players, sendAway, standing } from "./crew";
import { burning, doused, stand, toStand } from "./charge-stand";
import { finish, hearten, open, reached, recover } from "./flow";
import { behindHim, fallenInReach, pillions, seat, seatInReach, setDown, takeUp } from "./pillion";
import { deal, lot } from "./variety";
import type { CrewRole, LooseHorse, MissionGoal, MissionPlan, MissionScript, MissionState, Post, RidersState } from "./types";

export const chargeRules = {
  // Machine guns manned, men in each trench, and mates beside each gunner.
  guns: { recruit: 2, regular: 3, veteran: 4 },
  first: { recruit: 15, regular: 17, veteran: 18 },
  second: { recruit: 7, regular: 8, veteran: 8 },
  // Men caught in the open between the trenches, who run when the horses are this near.
  open: { recruit: 9, regular: 9, veteran: 9 },
  runs: 58,
  mates: 2,
  // Seconds after the trench is crossed when those still at the guns leave them, and that a man runs for the town.
  holds: 75,
  flees: 25,
  // The enemy opens fire at this range, and one man in so many has a player in his sights.
  range: 420,
  atPlayers: { recruit: 0.07, regular: 0.1, veteran: 0.125 },
  // How wide he shoots at a galloping horse, radians.
  wide: { recruit: 0.024, regular: 0.018, veteran: 0.014 },
  // The share of the other riders who go down before the first trench.
  falls: { recruit: 0.24, regular: 0.32, veteran: 0.4 },
  // Past the first trench: the share of them that falls each second under all the guns, and how often
  // one who jumps over a man cuts him down.
  fight: { falls: 0.0035, cuts: 0.12 },
  // Our own shells are mainly for effect (Cody, 2026-12-24): they keep heads down this far off, for so
  // many ticks, and kill this near. They don't harm the trench, and leave it full of men.
  shell: { kills: 3.2, stuns: 15, ticks: 80, horse: 9 },
  shrapnel: { reach: 11, horse: 16 },
  // Thrown clear: ticks he lies there, and how far he slides.
  thrown: 42,
  slide: 5,
  // A loose horse comes from this far, at this pace, and stops this near.
  comes: { from: 42, speed: 10.5, near: 2.9 },
  mount: 3.9,
  // The sabre, and being ridden down.
  sabre: 130,
  // The horse is a weapon himself: nobody he touches gets up.
  trample: 400,
  // Of the riders who reach the trench, one in so many jumps down to clear it.
  dismount: 4,
  // Seconds from the last gun to the first well going up, and between wells.
  fuse: { recruit: 120, regular: 85, veteran: 60 },
  between: 32,
  pull: 3 * 30,
  // Engineers and their guard at each well, and more from the town.
  guards: { recruit: 1, regular: 2, veteran: 2 },
  reserve: { recruit: 2, regular: 3, veteran: 4 },
};
const R = chargeRules;
const spread = (g: Game, wide: number) => (g.random() + g.random() - 1) * wide;
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export const chargeSettings: Partial<Record<string, ChargeSetting>> = { beersheba };
/** The charge a field is laid out for. */
export const chargeSetting = (map: { id: string }): ChargeSetting => chargeSettings[map.id] ?? beersheba;

/** Seconds since the whistle, less than 0 before it. */
export const rideSeconds = (r: Pick<RidersState, "from">, tick: number) => (r.from === undefined ? -1 : (tick - r.from) / 30);
/** In place of a tick: he fell on the ride of an earlier go, before this one began (RidersState.early). */
const fellBefore = 0.5;
export const fellAt = (r: RidersState, i: number) =>
  r.fell[i] === fellBefore ? r.early! * (0.7 + 0.28 * ((i * 0.618) % 1)) : r.fell[i] > 0 ? (r.fell[i] - r.from!) / 30 : undefined;

function plan(s: ChargeSetting): MissionPlan {
  return {
    id: "charge",
    team: "blue",
    seats: 4,
    crew: 46,
    // Far more rifles than in the other missions, and most of the way there is no cover from them.
    hurt: 0.35,
    friends: 14,
    start: [0, 1, 2, 3].map((seat) => ({ ...playerPlace(s, seat), y: 0, yaw: -Math.PI / 2 })),
    seconds: 14 * 60,
    stops: [
      { ...s.wells[1], y: 1.25, label: "THE WELLS", note: "SAVE THEM" },
      { ...s.posts[2], y: 1.25, label: "MACHINE GUNS", note: "TAKE THEM" },
      { x: trenchAt(s.trenches[0], 0)!, z: 0, y: 1.25, label: "THE TRENCH", note: "JUMP IT" },
    ].map(({ x, y, z, label, note }) => ({ x, y, z, label, note })),
  };
}

// ---- The enemy --------------------------------------------------------------

const onGround = (g: Game, x: number, z: number, yaw: number): Post => ({ x, z, y: groundHeight(x, z, g.map), yaw });
/** The machine guns that have a crew this time, each with its place in the setting. */
const manned = (g: Game, m: MissionState, s: ChargeSetting) =>
  deal(
    m,
    "guns",
    s.posts.map((post, i) => ({ post, i })),
    onDifficulty(g, R.guns),
  );
function garrison(g: Game, m: MissionState, s: ChargeSetting) {
  for (const { post, i } of manned(g, m, s)) {
    const gun = g.emplacements.get(nestOwner(i)),
      gunner = bringOn(g, m, onGround(g, post.x - 0.8, post.z, post.yaw), {
        kind: "post",
        at: onGround(g, post.x - 0.8, post.z, post.yaw),
        gun: i,
      });
    if (gunner && gun) mountGun(gunner, gun);
    for (let k = 0; k < R.mates; k++) {
      const at = onGround(g, post.x - 1.6, post.z + (k ? 1.5 : -1.5), post.yaw);
      bringOn(g, m, at, { kind: "post", at, gun: i });
    }
  }
  const open = onDifficulty(g, R.open),
    [front, back] = [s.trenches[0].pieces[0].x, (s.trenches[1] ?? s.trenches[0]).pieces[0].x];
  for (let k = 0; k < open; k++) {
    // Thickest in the middle, where the players come.
    const share = ((k + 0.5) / open) * 2 - 1,
      at = onGround(g, back + (front - back) * (0.3 + g.random() * 0.45), share * Math.abs(share) ** 0.4 * s.half * 0.6, Math.PI / 2);
    bringOn(g, m, at, { kind: "post", at, runs: true });
  }
  s.trenches.slice(0, 2).forEach((t, line) => {
    const men = onDifficulty(g, line ? R.second : R.first),
      from = t.pieces[0].from,
      to = t.pieces.at(-1)!.to;
    for (let k = 0; k < men; k++) {
      // Shoulder to shoulder in the middle, where the players jump, and thinner toward the ends.
      const share = ((k + 0.3 + g.random() * 0.4) / men) * 2 - 1,
        z = (from + to) / 2 + (share * Math.abs(share) ** (line ? 0.2 : 0.5) * (to - from - 2)) / 2,
        at = onGround(g, trenchAt(t, z)! + 0.3, z, Math.PI / 2);
      bringOn(g, m, at, { kind: "post", at });
    }
  });
}
/** They stood in the open to shoot; when the horses are nearly on them they run for the town. */
function run(g: Game, m: MissionState, s: ChargeSetting) {
  const near = [
    ...players(g).filter((p) => p.hp > 0),
    ...(rideSeconds(m.ride!, g.tick) > 0 ? [{ x: lineAt(s, rideSeconds(m.ride!, g.tick)) - s.lines.ahead, z: 0 }] : []),
  ];
  for (const p of enemies(g)) {
    const role = m.roles[p.id];
    if (role?.kind === "post" && role.runs && near.some((q) => q.x - p.x < R.runs))
      m.roles[p.id] = { kind: "run", since: g.tick, goal: { x: s.town.x + 26, y: p.y, z: p.z * 0.8 } };
    else if (role?.kind === "run" && (p.x < role.goal.x + 2 || g.tick - (role.since ?? g.tick) > R.flees * 30))
      m.roles[p.id] = { kind: "hunt" };
  }
}
function mountGun(p: Soldier, gun: NonNullable<ReturnType<Game["emplacements"]["get"]>>) {
  gun.operator = p.id;
  gun.team = p.team;
  p.mountedGun = gun.owner;
  p.protectedUntil = 0;
}
const manning = (g: Game, m: MissionState, gun: number) =>
  enemies(g).filter((p) => {
    const role = m.roles[p.id];
    return p.hp > 0 && role?.kind === "post" && role.gun === gun;
  });
/** Guns that can still fire on the ride: somebody is there and has his head up. */
function firing(g: Game, m: MissionState) {
  const men = enemies(g).filter((p) => standing(p) && m.roles[p.id]?.kind === "post"),
    up = men.filter((p) => (m.roles[p.id] as { low?: number }).low === undefined || (m.roles[p.id] as { low: number }).low < g.tick);
  return men.length ? (0.35 + (0.65 * up.length) / men.length) * Math.min(1, men.length / 14) : 0;
}

/** What one of the garrison does while the charge comes on: down while the shells fall, and firing at the horses between them. */
function shootAtRiders(g: Game, m: MissionState, s: ChargeSetting, p: Soldier, role: Extract<CrewRole, { kind: "post" }>): Command {
  const r = m.ride!,
    c: Command = { ...idle(), yaw: p.yaw, pitch: p.pitch },
    seconds = rideSeconds(r, g.tick);
  if ((role.low ?? 0) > g.tick) {
    c.crouch = true;
    return c;
  }
  const watch = Math.floor((g.tick + p.id * 13) / 40),
    pick = (n: number) => {
      const v = Math.sin(watch * 12.9898 + p.id * 78.233 + n * 3.7) * 43758.5453;
      return v - Math.floor(v);
    };
  const mounted = players(g).filter((q) => standing(q) && flat(q, p) < R.range),
    near = mounted.some((q) => flat(q, p) < 45);
  let at: V3 | undefined, way: { x: number; z: number } | undefined;
  if (mounted.length && pick(1) < onDifficulty(g, R.atPlayers) * (near ? 1.6 : 1)) {
    const q = mounted[Math.floor(pick(2) * mounted.length)];
    at = { x: q.x, y: q.y + 0.5, z: q.z };
    way = { x: q.vx, z: q.vz };
  } else
    for (let k = 0; k < 4 && !at; k++) {
      const i = Math.floor(pick(3 + k) * r.fell.length);
      if (r.fell[i] !== 0 || seconds < 0) continue;
      const q = riderAt(s, i, seconds);
      if (flat(q, p) > R.range) continue;
      at = { x: q.x, y: plainHeight(q.x, q.z, g.map) + 1.6 + q.up, z: q.z };
      way = { x: Math.sin(q.yaw) * q.speed, z: -Math.cos(q.yaw) * q.speed };
    }
  if (!at || !way) return c;
  const gun = p.mountedGun !== undefined,
    d = flat(at, p),
    t = d / 288,
    x = at.x + way.x * t - p.x,
    z = at.z + way.z * t - p.z,
    wide = onDifficulty(g, R.wide);
  c.yaw = Math.atan2(x, -z) + spread(g, wide);
  c.pitch = Math.atan2(at.y - (p.y + (gun ? 1.05 : 1.6)) + 4.9 * t * t, Math.hypot(x, z)) + spread(g, wide * 0.6);
  c.aim = true;
  c.fire = gun ? (g.tick + p.id * 17) % 62 < 34 : (g.tick + p.id * 11) % 58 < 3;
  c.reload = p.ammo < 1;
  return c;
}

// ---- Shells -----------------------------------------------------------------

function shellFalls(g: Game, m: MissionState, s: ChargeSetting, f: ShellFall) {
  const at = { x: f.x, y: (f.up ? plainHeight(f.x, f.z, g.map) : groundHeight(f.x, f.z, g.map)) + f.up, z: f.z };
  g.emit({ type: "mission", phase: "burst", kind: f.ours ? "shell" : "shrapnel", at });
  for (const p of players(g)) {
    if (!standing(p)) continue;
    const d = flat(p, at);
    if (f.ours && d < R.shell.horse) {
      if (p.horse) p.horse.hp -= 85 * (1 - d / R.shell.horse);
      else if (d < 5) g.damage(p, 60, -1, null, { kind: "artillery", weapon: "Shell", from: at });
      if (p.horse) p.horse.hurtAt = g.tick;
    } else if (!f.ours && d < R.shrapnel.reach && p.horse && !p.horse.tied) {
      p.horse.hp -= R.shrapnel.horse * onDifficulty(g, { recruit: 0.6, regular: 0.9, veteran: 1.2 }) * (1 - d / R.shrapnel.reach);
      p.horse.hurtAt = g.tick;
    }
  }
  if (!f.ours) {
    const r = m.ride!,
      seconds = rideSeconds(r, g.tick);
    if (g.random() < 0.5) {
      const under = r.fell.findIndex((fell, i) => {
        if (fell !== 0 || isPlayerPlace(s, i)) return false;
        const q = riderAt(s, i, seconds);
        return flat(q, at) < 5;
      });
      if (under >= 0) r.fell[under] = g.tick;
    }
    return;
  }
  for (const p of enemies(g)) {
    const role = m.roles[p.id],
      d = flat(p, at);
    if (p.hp <= 0 || role?.kind !== "post" || d > R.shell.stuns) continue;
    role.low = Math.max(role.low ?? 0, g.tick + R.shell.ticks * (1.2 - d / R.shell.stuns) * (0.7 + g.random() * 0.6));
    if (d < R.shell.kills && g.random() < 0.4) {
      g.damage(p, 400, -1, null, { kind: "artillery", weapon: "Shell", from: at });
    }
  }
}

// ---- The riders nobody steers -------------------------------------------------

function lines(g: Game, m: MissionState, s: ChargeSetting, seconds: number) {
  const r = m.ride!,
    first = s.trenches[0].pieces.reduce((sum, p) => sum + p.x, 0) / s.trenches[0].pieces.length,
    toGo = lineAt(s, seconds) - first;
  // The nearer they come the more of them go down.
  if (toGo < R.range - 20 && toGo > -40) {
    const share = Math.min(1, 1 - toGo / R.range),
      whole = onDifficulty(g, R.falls) * riderCount(s) * 1.35 * firing(g, m),
      gone = R.range / 11.6;
    if (g.random() < (whole * (0.35 + 1.3 * share)) / gone / 30) {
      const i = Math.floor(g.random() * r.fell.length);
      if (r.fell[i] === 0 && !isPlayerPlace(s, i)) r.fell[i] = g.tick;
    }
  }
  if (toGo > 12 + s.lines.ahead) return;
  for (let i = 0; i < r.fell.length; i++) {
    if (r.fell[i] !== 0 || isPlayerPlace(s, i)) continue;
    const now = riderAt(s, i, seconds),
      was = riderAt(s, i, seconds - 1 / 30);
    // In the middle of the leap: whoever is under him may be ridden down.
    if ((now.leap ?? 0) >= 0.5 && (was.leap ?? 0) < 0.5 && g.random() < 0.45) {
      const under = enemies(g).find((p) => p.hp > 0 && p.mountedGun === undefined && flat(p, now) < 2.4);
      if (under) g.damage(under, 300, -1, "blue", { kind: "melee", weapon: "Sabre", from: { x: now.x + 3, y: under.y + 1, z: now.z } });
    }
    const tx = trenchAt(s.trenches[0], now.z);
    // Not under the hooves of a player coming on behind.
    if (players(g).some((p) => p.horse && Math.abs(p.z - now.z) < 5)) continue;
    if (i % R.dismount === 1 && tx !== undefined && was.x > tx - 5.5 && now.x <= tx - 5.5) {
      const man = g.players.find((p) => p.team === g.map.mission!.team && p.hp <= 0 && !isPlayer(g, p) && !m.roles[p.id]);
      if (!man) continue;
      r.fell[i] = -g.tick;
      placeAt(g, man, onGround(g, now.x, now.z, now.yaw));
      m.roles[man.id] = { kind: "storm", goal: { x: tx, y: groundHeight(tx, now.z, g.map), z: now.z } };
    }
  }
}
/** Those who came through ride on over the trenches, cutting at whoever is in them, and now and then one is brought down. */
function melee(g: Game, m: MissionState, s: ChargeSetting, seconds: number) {
  const every = 3;
  if (g.tick % every) return;
  const r = m.ride!,
    falls = (R.fight.falls * firing(g, m) * every) / 30;
  for (let i = 0; i < r.fell.length; i++) {
    if (r.fell[i] !== 0 || isPlayerPlace(s, i)) continue;
    if (g.random() < falls) {
      r.fell[i] = g.tick;
      continue;
    }
    const now = riderAt(s, i, seconds);
    if ((now.leap ?? 0) < 0.5 || (riderAt(s, i, seconds - every / 30).leap ?? 0) >= 0.5 || g.random() > R.fight.cuts) continue;
    const under = enemies(g).find((p) => p.hp > 0 && p.mountedGun === undefined && flat(p, now) < 2.4);
    if (under) g.damage(under, 300, -1, "blue", { kind: "melee", weapon: "Sabre", from: { x: now.x + 3, y: under.y + 1, z: now.z } });
  }
}
/** Our men on foot go for whatever is left to take. */
function storm(g: Game, m: MissionState, s: ChargeSetting) {
  if (g.tick % 30) return;
  for (const p of g.players) {
    const role = m.roles[p.id];
    if (role?.kind !== "storm" || p.hp <= 0 || p.team !== g.map.mission!.team) continue;
    const trench = enemies(g).filter((q) => standing(q) && flat(q, p) < 34),
      wanted = m.goals.filter((q) => q.open && !q.done);
    const to: V3 | undefined = trench.length
      ? trench.sort((a, b) => flat(a, p) - flat(b, p))[0]
      : wanted.length
        ? wanted[p.id % wanted.length]
        : undefined;
    if (to)
      role.goal =
        (m.stage === "wells" || m.stage === "stand") && !trench.length
          ? { x: to.x + 4, y: groundHeight(to.x + 4, to.z, g.map), z: to.z }
          : { x: to.x, y: to.y, z: to.z };
  }
}

// ---- The players' horses ------------------------------------------------------

/** Whoever has just come in, or come back, is given a horse while there is still a ride to be had. */
function giveHorses(g: Game, m: MissionState, s: ChargeSetting) {
  for (const p of players(g)) {
    if (!standing(p) || p.horse || p.thrown !== undefined || m.result) continue;
    // Later he gets one only to keep up with a friend who still rides.
    const late = m.stage === "ride" || players(g).some((q) => q !== p && standing(q) && q.horse);
    if (m.stage !== "muster" && (!late || m.tally[`rode${p.id}`])) continue;
    m.tally[`rode${p.id}`] = 1;
    const place = m.stage === "muster" ? playerPlace(s, p.teamIndex) : { x: p.x, z: p.z };
    p.x = place.x;
    p.z = place.z;
    p.horse = newHorse(-Math.PI / 2, (p.id * 3 + 1) % 4);
    if (m.stage === "muster") p.horse.tied = true;
    else p.horse.speed = 6;
    p.yaw = -Math.PI / 2;
    p.y = rideGround(p.x, p.z, g.map).y + horseRules.saddle;
  }
}

function thrown(g: Game, m: MissionState, p: Soldier) {
  const h = p.horse!,
    r = m.ride!,
    ground = rideGround(p.x, p.z, g.map).y;
  r.shot.push({ x: p.x, y: ground, z: p.z, at: g.tick, yaw: h.yaw, coat: h.coat, speed: h.speed, rider: p.id });
  p.horse = undefined;
  p.thrown = g.tick;
  p.y = groundHeight(p.x, p.z, g.map);
  p.protectedUntil = g.tick + R.thrown + 30;
  p.vx = p.vz = 0;
  g.emit({ type: "mission", phase: "horse", news: "thrown", actor: p.id, at: { x: p.x, y: p.y, z: p.z } });
  // One of the horses that has lost his own rider comes up behind.
  const last = m.stage === "ride" || p.x > Math.max(...s0(g).trenches[0].pieces.map((q) => q.x)) + 8;
  if (last)
    r.loose.push({
      id: ++m.tally.horses,
      x: p.x + R.comes.from,
      z: p.z + (g.random() - 0.5) * 14,
      y: 0,
      yaw: -Math.PI / 2,
      speed: R.comes.speed,
      run: g.random() * 20,
      coat: (h.coat + 1 + Math.floor(g.random() * 3)) % 4,
      hp: 85,
      mate: p.id,
    });
}
const s0 = (g: Game) => chargeSetting(g.map);
function looseHorses(g: Game, m: MissionState) {
  const r = m.ride!;
  for (const h of r.loose) {
    const mate = h.mate === undefined ? undefined : g.players[h.mate],
      waits = mate && standing(mate) && !mate.horse,
      d = waits ? flat(mate, h) : 0;
    let want = 0;
    if (waits && d > (h.speed > 0.5 ? R.comes.near : R.comes.near + 5)) {
      want = Math.min(R.comes.speed, 1.5 + (d - R.comes.near) * 1.4);
      // He comes up beside his man, not over him.
      const side = h.x > mate.x ? 1.5 : 0,
        to = Math.atan2(mate.x - h.x, -(mate.z + side - h.z));
      h.yaw = wrapAngle(h.yaw + Math.max(-0.09, Math.min(0.09, wrapAngle(to - h.yaw))));
    }
    // Left over a trench he climbs out of it before he stands.
    if (h.speed < horseRules.climbs && rideGround(h.x, h.z, g.map).ditch) {
      want = Math.max(want, horseRules.climbs);
      const out = wayOut(g.map, h, h.yaw);
      if (out !== undefined) h.yaw = wrapAngle(h.yaw + Math.max(-0.18, Math.min(0.18, wrapAngle(out - h.yaw))));
    }
    h.speed += Math.max(-0.35, Math.min(0.2, want - h.speed));
    if (h.speed > 0.05) {
      const x = h.x + (Math.sin(h.yaw) * h.speed) / 30,
        z = h.z - (Math.cos(h.yaw) * h.speed) / 30;
      h.x = x;
      h.z = z;
      h.run += h.speed / 30;
    } else h.speed = 0;
    h.y = rideGround(h.x, h.z, g.map).y;
  }
  if (r.loose.length > 8) r.loose.splice(0, r.loose.length - 8);
}
export const horseInReach = (r: Pick<RidersState, "loose">, p: Pick<Soldier, "x" | "z">): LooseHorse | undefined =>
  r.loose.filter((h) => flat(h, p) < R.mount && h.speed < 4).sort((a, b) => flat(a, p) - flat(b, p))[0];
function mount(g: Game, r: RidersState, p: Soldier, h: LooseHorse) {
  r.loose = r.loose.filter((q) => q !== h);
  p.horse = { ...newHorse(h.yaw, h.coat), hp: h.hp, run: h.run, speed: h.speed };
  p.x = h.x;
  p.z = h.z;
  p.y = h.y + horseRules.saddle;
  p.crouched = p.prone = false;
  p.hop = p.fall = p.mantle = p.melee = null;
  p.reloadAt = 0;
  p.vx = p.vz = 0;
  g.emit({ type: "mission", phase: "horse", news: "mount", actor: p.id, at: { x: p.x, y: p.y, z: p.z } });
}
/** Whether a man can stand here. The open plain runs on past the field itself, with nothing on it. */
const roomAt = (g: Game, x: number, z: number) => x > g.map.width! / 2 - 3 || !blocked(x, z, 0.45, g.map);
function getOff(g: Game, m: MissionState, p: Soldier) {
  const h = p.horse!,
    side = { x: Math.cos(h.yaw), z: Math.sin(h.yaw) };
  m.ride!.loose.push({
    id: ++m.tally.horses,
    x: p.x,
    y: h.air ? p.y : p.y - horseRules.saddle,
    z: p.z,
    yaw: h.yaw,
    speed: h.speed,
    run: h.run,
    coat: h.coat,
    hp: h.hp,
  });
  p.horse = undefined;
  // Down on the near side, his left, or wherever there is room to stand.
  const at = { x: p.x, z: p.z };
  for (const [across, back] of [
    [-0.95, 0],
    [0.95, 0],
    [0, 1.6],
    [-1.8, 0.6],
    [1.8, 0.6],
    [0, 3],
  ]) {
    p.x = at.x + side.x * across - side.z * back;
    p.z = at.z + side.z * across + side.x * back;
    if (roomAt(g, p.x, p.z)) break;
  }
  p.y = groundHeight(p.x, p.z, g.map);
}
/** What the blade and the horse himself do to whoever is in the way. */
function strike(g: Game, m: MissionState, p: Soldier, h: Horse) {
  const fx = Math.sin(h.yaw),
    fz = -Math.cos(h.yaw);
  for (const q of enemies(g)) {
    if (q.hp <= 0) continue;
    const dx = q.x - p.x,
      dz = q.z - p.z;
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
    const ahead = dx * fx + dz * fz,
      across = dx * -fz + dz * fx,
      hit = !h.low && bladeReaches(h, g.tick, ahead, across, q.y + 1 - p.y),
      under = horseTouches(h, ahead, across, q.y + horseRules.saddle - p.y, q.prone ? 0.5 : 1.6);
    if (!hit && !under) continue;
    const from = { x: p.x, y: p.y + 1.2, z: p.z };
    g.damage(q, under ? R.trample : R.sabre, p.id, p.team, { kind: "melee", weapon: under ? "Horse" : "Sabre", from });
    if (q.hp <= 0) m.ride!.cut++;
    g.emit({ type: "mission", phase: "horse", news: under ? "trod" : "cut", actor: p.id, at: { x: q.x, y: q.y + 1.2, z: q.z } });
  }
}

// ---- Chapter by chapter ---------------------------------------------------------

const say = (g: Game, news: "whistle" | "trot" | "canter" | "gallop" | "guns" | "lift" | "over", at?: V3) =>
  g.emit({ type: "mission", phase: "ride", news, ...(at ? { at } : {}) });
const paceSaid = [undefined, undefined, "trot", "canter", "gallop"] as const;
const paceOrders = [
  "",
  "",
  "Trot. Keep your place in the line",
  "Canter. Press W to keep up",
  "Gallop! Draw your sabre and jump the trenches",
];

/** A player's place in the second line, and the pace that keeps him there or brings him back to it. */
function inLine(s: ChargeSetting, p: Soldier, seconds: number): Rail {
  const behind = p.x - lineAt(s, seconds);
  return {
    yaw: -Math.PI / 2,
    speed: Math.max(0, lineSpeed(s, seconds) + Math.max(-2, Math.min(2.6, behind * 0.3))),
    ask: s.legs[Math.max(0, legAt(s, seconds))].pace,
    z: playerPlace(s, p.teamIndex).z,
  };
}
function ride(g: Game, m: MissionState, s: ChargeSetting) {
  const r = m.ride!,
    seconds = rideSeconds(r, g.tick),
    leg = legAt(s, seconds);
  if (leg !== m.tally.leg) {
    m.tally.leg = leg;
    const pace = s.legs[leg].pace;
    m.orders = paceOrders[pace];
    if (paceSaid[pace]) say(g, paceSaid[pace]);
  }
  const guns = gunTimes(s);
  for (const [news, at] of [
    ["guns", guns.open + 1.5],
    ["lift", guns.lifts],
  ] as const)
    if (seconds >= at && !m.tally[news]) {
      m.tally[news] = 1;
      say(g, news);
    }
  const first = Math.max(...s.trenches[0].pieces.map((p) => p.x));
  if (seconds > secondsTo(s, first - 12) + 5 || players(g).some((p) => standing(p) && p.x < first - 7)) split(g, m, s);
}
/** As it stands once the charge is over the trenches: the ride behind them, their losses taken, the first trench all but empty. */
function over(g: Game, m: MissionState, s: ChargeSetting) {
  const r = m.ride!,
    seconds = secondsTo(s, trenchAt(s.trenches[0], 0)! - 14),
    first = Math.min(...s.trenches[0].pieces.map((p) => p.x)) - 10;
  r.from = g.tick - Math.round(seconds * 30);
  r.early = seconds;
  const falls = onDifficulty(g, R.falls);
  r.fell = r.fell.map((_, i) => (lot(m, `fell ${i}`) < falls && !isPlayerPlace(s, i) ? fellBefore : 0));
  for (const p of enemies(g)) if (p.x > first && lot(m, `held ${p.id}`) < 0.75) sendAway(p);
  for (const p of players(g)) {
    const place = playerPlace(s, p.teamIndex);
    placeAt(g, p, onGround(g, first - 6, place.z, -Math.PI / 2));
    p.horse = newHorse(-Math.PI / 2, (p.id * 3 + 1) % 4);
    p.horse.speed = 8;
    p.horse.ask = 3;
    p.y = rideGround(p.x, p.z, g.map).y + horseRules.saddle;
    p.protectedUntil = g.tick + 90;
    m.tally[`rode${p.id}`] = 1;
  }
  Object.assign(m.tally, { leg: s.legs.length - 1, guns: 1, lift: 1 });
}
function split(g: Game, m: MissionState, s: ChargeSetting) {
  m.ride!.over = m.ride!.fell.filter((f, i) => f <= 0 && !isPlayerPlace(s, i)).length;
  say(g, "over");
  open(g, m, "split");
  reached(g, m, "guns");
  m.orders = "You're through. Now take the machine guns";
  m.goals = manned(g, m, s).map(
    ({ post, i }): MissionGoal => ({
      id: `gun-${i}`,
      label: post.name,
      verb: "",
      mark: "TAKE",
      said: "MACHINE GUN TAKEN",
      x: post.x,
      y: groundHeight(post.x, post.z, g.map),
      z: post.z,
      reach: 0,
      ticks: 1,
      progress: 0,
      open: true,
      done: false,
    }),
  );
}
function guns(g: Game, m: MissionState, s: ChargeSetting) {
  // Long enough: whoever is left at the guns comes out for them, so that nobody has to be looked for.
  const out = g.tick - m.since > R.holds * 30;
  for (const { i } of manned(g, m, s)) {
    const q = m.goals.find((q) => q.id === `gun-${i}`)!;
    if (q.done) continue;
    const men = manning(g, m, i),
      gun = g.emplacements.get(nestOwner(i));
    if (!men.some(standing)) {
      q.done = true;
      const near = players(g)
        .filter(standing)
        .sort((a, b) => flat(a, q) - flat(b, q))[0];
      g.emit({ type: "mission", phase: "goal", goal: q.id, label: q.label, actor: near && flat(near, q) < 25 ? near.id : -1 });
      continue;
    }
    if (out) {
      const all = men.filter((p) => p.mountedGun === undefined);
      for (const p of all.length ? all : men) {
        dismount(g, p, false);
        m.roles[p.id] = { kind: "hunt" };
      }
      continue;
    }
    // The next man takes over the gun.
    if (gun && gun.operator === undefined && g.tick % 45 === 0) {
      const next = men.find((p) => standing(p) && p.mountedGun === undefined && flat(p, gun.seat) < 5);
      if (next) mountGun(next, gun);
    }
  }
  if (m.goals.every((q) => q.done)) toWells(g, m, s);
}
function toWells(g: Game, m: MissionState, s: ChargeSetting) {
  hearten(g);
  open(g, m, "wells");
  reached(g, m, "wells");
  m.orders = s.words.wells;
  m.clock = "WELL BLOWS IN";
  m.goals = [
    ...m.goals.map((q) => ({ ...q, open: false })),
    ...s.wells.map(
      (w, i): MissionGoal => ({
        id: w.id,
        label: w.name,
        verb: "CUT THE FUSE",
        mark: "SAVE",
        said: "WELL SAVED",
        x: w.x,
        y: groundHeight(w.x, w.z, g.map),
        z: w.z,
        reach: 4.2,
        ticks: R.pull,
        progress: 0,
        open: true,
        done: false,
      }),
    ),
  ];
  // Whoever is still about goes for the wells too, and the engineers have friends in the town.
  const guards = forParty(g, R.guards, 0.25);
  for (const w of s.wells)
    for (let k = 0; k < guards; k++) {
      const at = onGround(g, w.x - 3.5, w.z + [-2.4, 2.4, 0, -4.8][k % 4], Math.PI / 2);
      bringOn(g, m, at, { kind: "post", at });
    }
  for (let k = 0; k < forParty(g, R.reserve); k++)
    bringOn(g, m, onGround(g, s.town.x + 2, s.town.z - 6 + k * 3, Math.PI / 2), { kind: "hunt" });
  m.tally.fuse = g.tick + onDifficulty(g, R.fuse) * 30;
}
function wells(g: Game, m: MissionState, s: ChargeSetting) {
  const r = m.ride!,
    left = deal(
      m,
      "wells",
      s.wells.map((_, i) => i),
    ).filter((i) => !r.safe.includes(i) && !r.blown.includes(i));
  if (!left.length) return toStand(g, m, s);
  // They go up one after another, in another order each time.
  const next = left[0],
    at = m.tally.fuse + (r.safe.length + r.blown.length) * R.between * 30;
  m.deadline = at;
  s.wells.forEach((w, i) => {
    m.goals.find((q) => q.id === w.id)!.mark = i === next ? "FIRST" : "SAVE";
  });
  if (g.tick < at) return;
  blow(g, m, s, next);
}
function blow(g: Game, m: MissionState, s: ChargeSetting, i: number) {
  const r = m.ride!,
    w = s.wells[i],
    goal = m.goals.find((q) => q.id === w.id)!;
  goal.open = false;
  r.blown.push(i);
  g.emit({ type: "mission", phase: "burst", kind: "well", at: { x: w.x, y: groundHeight(w.x, w.z, g.map), z: w.z } });
  g.emit({ type: "mission", phase: "lost", goal: w.id, label: w.name });
  for (const p of g.players)
    if (p.hp > 0 && flat(p, w) < 9)
      g.damage(p, 160 * (1 - flat(p, w) / 11), -1, null, {
        kind: "artillery",
        weapon: "Demolition charge",
        from: { x: w.x, y: p.y, z: w.z },
      });
  if (r.blown.length > s.wells.length - 2) finish(g, m, "failed", "The wells are gone");
}

/** A rider nobody steers: he keeps his place, jumps the trenches, and goes on to the guns and the wells. */
function riderBySelf(g: Game, m: MissionState, s: ChargeSetting, p: Soldier): Command | undefined {
  const h = p.horse,
    c: Command = { ...idle(), yaw: -Math.PI / 2, pitch: -0.02, firstPerson: p.command.firstPerson },
    press = Math.floor(g.tick) % 10 === 0;
  if (p.hp <= 0) return undefined;
  // Down, he gets himself up again.
  if (p.downed) return { ...c, interact: true };
  if (h?.tied || m.result) return c;
  // Up behind a friend he sits tight until there is a fuse to see to.
  if (p.behind !== undefined) {
    const slow = (g.players[p.behind]?.horse?.speed ?? 0) < 3,
      fuse = m.goals.some((q) => q.open && !q.done && q.reach > 0 && flat(q, p) < 10);
    return { ...c, interact: slow && fuse && press };
  }
  const todo = m.goals
      .filter((q) => q.open && !q.done)
      .sort((a, b) => Number(b.reach > 0) - Number(a.reach > 0) || flat(a, p) - flat(b, p))[0],
    // Holding the wells from the saddle, he rides at whoever is coming.
    foe =
      h && m.stage === "stand" && !todo?.reach
        ? enemies(g)
            .filter(standing)
            .sort((a, b) => flat(a, p) - flat(b, p))[0]
        : undefined,
    // Whoever is down comes first.
    hurt = h && !h.rail && !behindHim(g, p) ? players(g).filter((q) => q !== p && q.downed && q.hp > 0 && flat(q, p) < 60)[0] : undefined,
    goal = hurt ? { ...hurt, reach: 0 } : foe ? { ...foe, reach: 0 } : todo,
    d = goal && flat(goal, p);
  // To the side of a well, clear of its trough.
  if (goal) c.yaw = Math.atan2(goal.x + (goal.reach ? 2.4 : 0) - p.x, -(goal.z - p.z));
  if (!h) {
    const at = goalInReach(g, p);
    // For a short way he does without a horse.
    if (at || (!(d! < 60) && horseInReach(m.ride!, p))) return { ...c, interact: at ? true : press };
    // On foot he finds his way and shoots like anybody else (src/missions/stand-in.ts).
    return undefined;
  }
  const line = lineAt(s, rideSeconds(m.ride!, g.tick));
  let want = p.x > line + 1 ? 4 : p.x < line - 1 ? 2 : h.ask;
  if (hurt) want = d! > 25 ? 4 : d! > 9 ? 3 : 2;
  else if (m.stage !== "ride") want = d === undefined || (goal.reach && d < 9) ? 0 : d > 22 ? 4 : 3;
  // A press of the key for each pace.
  if (!h.rail && h.ask !== want && Math.floor(g.tick) % 4 < 2) {
    const way = h.ask < want ? 1 : -1;
    c.x = Math.sin(c.yaw) * way;
    c.z = -Math.cos(c.yaw) * way;
  }
  c.fire = h.speed > 9 && Math.floor(g.tick) % 40 < 25;
  c.mantle = s.trenches.some((t) => {
    const x = trenchAt(t, p.z);
    return x !== undefined && p.x > x + 1.5 && p.x < x + 5.5;
  });
  if (hurt) {
    c.interact = !!fallenInReach(g, p) && press;
    return c;
  }
  // At a well, or brought up by a wall, he goes on without him.
  c.interact = m.stage !== "ride" && h.speed < (goal?.reach && d! < 9 ? 2 : 0.3) && press;
  return c;
}

export function chargeScript(s: ChargeSetting): MissionScript {
  return {
    plan: plan(s),
    steps: [
      {
        id: "guns",
        label: "the first trench",
        set(g, m) {
          over(g, m, s);
          split(g, m, s);
        },
      },
      {
        id: "wells",
        label: "the wells",
        set(g, m) {
          over(g, m, s);
          split(g, m, s);
          for (const p of enemies(g)) sendAway(p);
          for (const q of m.goals) q.done = true;
          toWells(g, m, s);
        },
      },
      ...["stand", "stand-2"].map((id) => ({
        id,
        label: "the last stand",
        set(g: Game, m: MissionState) {
          over(g, m, s);
          split(g, m, s);
          for (const q of m.goals) q.done = true;
          toWells(g, m, s);
          for (const p of enemies(g)) sendAway(p);
          // Which well was lost is drawn, not remembered.
          const [lost, ...rest] = deal(
            m,
            "wells",
            s.wells.map((_, i) => i),
          );
          m.ride!.safe = id === "stand" ? [lost, ...rest] : rest;
          m.ride!.blown = id === "stand" ? [] : [lost];
          m.goals.find((q) => q.id === s.wells[lost].id)!.open = id === "stand";
          toStand(g, m, s);
        },
      })),
    ],
    beats: chargeBeats(s, (g, m, { x, z }) => shellFalls(g, m, s, { x, z, up: 7, ours: false })),
    begin(g, m) {
      m.stage = "muster";
      m.orders = s.words.muster;
      m.goals = [];
      Object.assign(m.tally, { leg: -1, horses: 0 });
      m.ride = {
        seed: Math.floor(g.random() * 997),
        fell: Array.from({ length: riderCount(s) }, () => 0),
        shot: [],
        loose: [],
        blown: [],
        safe: [],
        cut: 0,
        over: 0,
        leap: 0,
      };
      garrison(g, m, s);
      // The ways over the field and the ground a round flies over are worked out now, not at the first shot.
      pathfind({ x: s.town.x + 8, z: s.town.z }, s.posts[0], g.map);
      g.collision.ray({ x: 0, y: 40, z: 0 }, { x: 60, y: 0, z: 10 });
      // In the saddle before the first tick: the opening camera comes down to his eyes.
      giveHorses(g, m, s);
    },
    tick(g, m) {
      const r = m.ride!;
      giveHorses(g, m, s);
      if (m.stage === "muster" && g.tick - m.began >= s.muster * 30 && !m.result) {
        r.from = g.tick;
        for (const p of players(g)) if (p.horse) p.horse.tied = undefined;
        open(g, m, "ride");
        say(g, "whistle", { x: s.start + 3, y: plainHeight(s.start, 0, g.map) + 2, z: 5 });
      }
      const seconds = rideSeconds(r, g.tick);
      if (r.from !== undefined) {
        for (const f of shellsBetween(s, seconds - 1 / 30, seconds, r.seed)) shellFalls(g, m, s, f);
        if (seconds < secondsTo(s, -60) + 12) lines(g, m, s, seconds);
        else if (!m.result) melee(g, m, s, seconds);
      }
      for (const p of players(g)) {
        const h = p.horse;
        if (!h) {
          if (p.thrown !== undefined && g.tick - p.thrown >= R.thrown) p.thrown = undefined;
          continue;
        }
        if (p.hp <= 0 || p.downed) {
          p.horse = undefined;
          p.y = groundHeight(p.x, p.z, g.map);
          continue;
        }
        h.rail = m.stage === "ride" ? inLine(s, p, seconds) : undefined;
        strike(g, m, p, h);
        if (h.hp <= 0) thrown(g, m, p);
        else if (g.tick - (h.hurtAt ?? -1000) > 150) h.hp = Math.min(100, h.hp + 0.25);
        // Longer leaps than any before are worth a word.
        if (h.landed !== undefined && h.leapt !== undefined && g.tick - h.landed < 1) {
          const long = ((h.landed - h.leapt) / 30) * h.speed;
          if (long > r.leap) r.leap = Math.round(long * 10) / 10;
        }
      }
      pillions(g, roomAt);
      looseHorses(g, m);
      run(g, m, s);
      if (m.result) return;
      recover(g);
      storm(g, m, s);
      if (m.stage === "ride") ride(g, m, s);
      else if (m.stage === "split") guns(g, m, s);
      else if (m.stage === "wells") wells(g, m, s);
      else if (m.stage === "stand") stand(g, m, s, (i) => blow(g, m, s, i));
    },
    done(g, m, goal) {
      const i = s.wells.findIndex((w) => w.id === goal.id);
      if (i < 0) return;
      if (m.stage === "stand") return doused(m, s, i);
      goal.open = false;
      m.ride!.safe.push(i);
      hearten(g);
    },
    carry(g, m, p, c) {
      const pressed = !!c.interact && !p.commandInteractHeld;
      if (p.thrown !== undefined) {
        // He goes on over the ground a little way, and lies there getting his breath.
        const shot = m.ride!.shot.filter((q) => q.rider === p.id).at(-1),
          age = (g.tick - p.thrown) / 30;
        if (shot && age < 0.9) {
          const v = R.slide * Math.min(1, shot.speed / 8) * 1.7 * (1 - age / 0.9);
          const x = p.x + (Math.sin(shot.yaw) * v) / 30,
            z = p.z - (Math.cos(shot.yaw) * v) / 30;
          if (roomAt(g, x, z)) Object.assign(p, { x, z });
        }
        p.y = groundHeight(p.x, p.z, g.map);
        p.prone = true;
        p.crouched = false;
        p.commandInteractHeld = !!c.interact;
        return true;
      }
      const r = m.ride;
      if (p.behind !== undefined) {
        // His hands are free for his rifle; his feet are not.
        p.commandInteractHeld = !!c.interact;
        c.interact = c.sprint = c.crouch = c.prone = c.mantle = c.melee = false;
        c.x = c.z = 0;
        if (pressed || m.result) setDown(g, p, roomAt);
        return false;
      }
      if (!p.horse) {
        // At a well his hands are for the fuse, however near his horse stands.
        if (!pressed || !r || p.downed || m.result || goalInReach(g, p)) return false;
        const h = horseInReach(r, p),
          friend = h ? undefined : seatInReach(g, p);
        if (friend) {
          takeUp(g, friend, p);
          p.commandInteractHeld = true;
          return true;
        }
        if (!h) return false;
        mount(g, r, p, h);
        p.commandInteractHeld = true;
        return true;
      }
      if (p.hp <= 0 || p.downed) return false;
      p.commandInteractHeld = !!c.interact;
      p.triggerPressed = p.triggerHeld = false;
      p.crouched = p.prone = false;
      if (m.result) c.x = c.z = 0;
      const fallen = pressed ? fallenInReach(g, p) : undefined;
      if (fallen) takeUp(g, p, fallen);
      else if (
        pressed &&
        !p.horse.tied &&
        !p.horse.rail &&
        p.horse.speed < 6 &&
        (p.horse.air === undefined || rideGround(p.x, p.z, g.map).ditch)
      ) {
        getOff(g, m, p);
        return true;
      }
      rideStep({ tick: g.tick, map: g.map, dt: g.halfStepped.has(p.id) ? 0.5 : 1 }, p, c);
      seat(g, p);
      return true;
    },
    bySelf: (g, m, p) => riderBySelf(g, m, s, p),
    view: {
      chip(g) {
        const at = burning(g.mission!);
        return at === undefined ? undefined : { text: `WELL BLOWS IN ${Math.max(0, Math.ceil((at - g.tick) / 30))}`, urgent: true };
      },
    },
    halfway(g, _m, p, c) {
      if (!p.horse || p.hp <= 0 || p.downed) return false;
      rideStep({ tick: g.tick, map: g.map, dt: 0.5 }, p, c);
      seat(g, p);
      return true;
    },
    play(g, m, p) {
      const role = m.roles[p.id];
      if (role?.kind === "run") {
        const yaw = Math.atan2(role.goal.x - p.x, -(role.goal.z - p.z)) + 0.35 * Math.sin(g.tick / 23 + p.id * 2.1);
        return { ...idle(), yaw, pitch: 0, x: Math.sin(yaw), z: -Math.cos(yaw), sprint: true };
      }
      if (role?.kind !== "post" || (m.stage !== "ride" && m.stage !== "muster")) return undefined;
      return shootAtRiders(g, m, s, p, role);
    },
  };
}
export const charge = chargeScript(beersheba);
