// The big attack of Eye in the Sky: the fog goes up, and a hundred men are
// walking at the village behind a tank. Most of them only walk, on ways laid
// once for each lane; the few nearest the party fight. The tank keeps to its
// own way and shells the church till the gunner has bombed it.
import { angleDelta, turnToward } from "../../awareness";
import { idle, type Command } from "../../command";
import { dist, groundHeight } from "../../map";
import { pathfind } from "../../navigation";
import type { Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { damageTank, deployTank, lobShell, tankPose, tankRules, type Tank } from "../../tanks";
import type { V3 } from "../../engine/vec";
import { bringOn, enemies, hunters, onDifficulty, standing } from "../crew";
import type { MissionState } from "../types";
import { church, lanes, on, tankWays } from "./ground";
import { afoot, forFoot, observer } from "./plane";
import { eyeRules } from "./rules";
import { alongOf, layTrail, lengthOf, placeOn, toward, type Trail } from "./trail";

const R = eyeRules.host;

// ---- The men -----------------------------------------------------------------

const ways = new WeakMap<Game, Trail[]>();
/** The way a lane's squads walk; laid once, and never two in one tick. */
function wayOf(g: Game, lane: number): Trail {
  let all = ways.get(g);
  if (!all) ways.set(g, (all = []));
  return (all[lane] ??= layTrail([lanes[lane], ...pathfind(lanes[lane], R.ends, g.map, true), R.ends]));
}
export const squadsOf = (g: Game) => Math.round(onDifficulty(g, R.men) / R.squad);

/** Another squad steps off when it is time and there are men for it. */
function stepOff(g: Game, m: MissionState) {
  const sent = m.tally.squads ?? 0;
  if (sent >= squadsOf(g) || g.tick < m.tally.host + sent * R.apart) return;
  const lane = (sent * 3) % lanes.length,
    way = wayOf(g, lane),
    start = placeOn(way, 0);
  for (let i = 0; i < R.squad; i++) {
    const side = (i - 2) * 1.6,
      p = bringOn(
        g,
        m,
        on(g.map, { x: start.x + Math.cos(start.yaw) * side, z: start.z + Math.sin(start.yaw) * side, yaw: -Math.PI / 2 }),
        { kind: "host", lane, place: i },
      );
    // Every man is out already: the squad waits for some to fall.
    if (!p && i === 0) return;
  }
  m.tally.squads = sent + 1;
}
const walkers = (g: Game, m: MissionState) => enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "host");
/** Those of them the party has to do with now: the nearest, as many as the level allows. */
function closeIn(g: Game, m: MissionState) {
  // Nobody runs after a car.
  if (g.tick % 10 || m.stage === "home") return;
  const men = afoot(g).filter((p) => p.hp > 0);
  const late = m.stage === "car" ? 0 : Math.min(1, (g.tick - m.tally.host) / (R.seconds * 30));
  let room = Math.round(forFoot(g, R.fight) * (1 + R.swells * late)) - hunters(g, m).length;
  if (room <= 0 || !men.length) return;
  const near = walkers(g, m)
    .map((p) => ({ p, d: Math.min(...men.map((q) => dist(p, q))) }))
    .filter(({ d }) => d < R.near)
    .sort((a, b) => a.d - b.d);
  for (const { p } of near) {
    if (room-- <= 0) break;
    m.roles[p.id] = { kind: "hunt" };
  }
}

/** A man of the attack: he walks on in his place, and kneels to shoot where he can go no nearer yet. */
export function hostCommand(g: Game, p: Soldier, lane: number, place: number): Command {
  const prey = afoot(g)
      .filter(standing)
      .sort((a, b) => dist(a, p) - dist(b, p))[0],
    far = prey ? dist(prey, p) : Infinity;
  if (far < R.halts) {
    const at = Math.atan2(prey.x - p.x, p.z - prey.z),
      yaw = turnToward(p.yaw, at + Math.sin(g.tick / 19 + p.id) * R.wild, 0.09);
    return {
      ...idle(),
      yaw,
      pitch: Math.atan2(prey.y - p.y + 0.4, far),
      crouch: true,
      aim: true,
      fire: Math.abs(angleDelta(yaw, at)) < 0.12 && (g.tick + p.id * 23) % (g.mission!.stage === "host" ? R.shoots : R.shoots * 3) === 0,
    };
  }
  const way = wayOf(g, lane),
    at = alongOf(way, p),
    s = placeOn(way, at + 3),
    side = (place - 2) * 2.4,
    wide = { x: s.x + Math.cos(s.yaw) * side, z: s.z + Math.sin(s.yaw) * side },
    // In line abreast over the open; one behind the other where there is a way down or across.
    level = Math.abs(groundHeight(wide.x, wide.z, g.map) - groundHeight(s.x, s.z, g.map)) < 0.5;
  if (at > lengthOf(way) - 4) return { ...idle(), yaw: p.yaw, crouch: true };
  return toward(p, level ? wide : { x: s.x + (wide.x - s.x) * 0.1, z: s.z + (wide.z - s.z) * 0.1 }, R.pace);
}
// Held up by a wall or a ditch, he finds his own way after them.
const stood = new WeakMap<Soldier, { x: number; z: number; tick: number }>();
function unstick(g: Game, m: MissionState) {
  if (g.tick % 15) return;
  const men = afoot(g).filter(standing);
  for (const p of walkers(g, m)) {
    const was = stood.get(p);
    if (!was || dist(was, p) > 0.8 || g.tick < was.tick) stood.set(p, { x: p.x, z: p.z, tick: g.tick });
    else if (g.tick - was.tick > R.stuck && !men.some((q) => dist(q, p) < R.halts + 2)) {
      const role = m.roles[p.id];
      if (role?.kind !== "host") continue;
      const way = wayOf(g, role.lane);
      Object.assign(p, on(g.map, placeOn(way, alongOf(way, p) + 1.5)));
      stood.delete(p);
    }
  }
}

// ---- Their tanks ---------------------------------------------------------------

const tanks = (g: Game) => g.tanks.list.filter((t) => t.team !== g.map.mission!.team);
/** Far behind their line from the first, so that nothing has to be made when they come. */
export function parkTanks(g: Game) {
  for (const { park } of tankWays.slice(0, onDifficulty(g, R.tanks))) deployTank(g, "red", park, -Math.PI / 2);
}
function driveTank(g: Game, m: MissionState, t: Tank, i: number) {
  const { from, to } = tankWays[i],
    since = g.tick - m.tally.host - R.tankAt - i * R.tankApart;
  if (since < 0) return;
  if (!m.tally[`tank${i}`]) {
    m.tally[`tank${i}`] = 1;
    const { gap: _gap, ...pose } = tankPose(g.map, from.x, from.z, -Math.PI / 2);
    Object.assign(t, { ...from, ...pose, previous: { ...from, y: pose.y, yaw: t.yaw, pitch: pose.pitch, roll: pose.roll } });
    if (!i) g.emit({ type: "mission", phase: "eye", news: "tank" });
  }
  const left = dist(t, to),
    want = left < 0.5 || t.state !== "mobile" ? 0 : tankRules.maxSpeed;
  t.speed += Math.max(-0.02, Math.min(0.02, want - t.speed));
  t.effort = want ? 0.75 : 0.15;
  if (t.speed > 0.01 && left > 0.1) {
    t.x += ((to.x - t.x) / left) * (t.speed / 30);
    t.z += ((to.z - t.z) / left) * (t.speed / 30);
    t.travel += t.speed / 30;
    const pose = tankPose(g.map, t.x, t.z, t.yaw),
      ease = (a: number, b: number, k: number) => a + Math.max(-k, Math.min(k, b - a));
    t.y = ease(t.y, pose.y, 0.03);
    t.pitch = ease(t.pitch, pose.pitch, 0.012);
    t.roll = ease(t.roll, pose.roll, 0.012);
  }
  // Its gun is for whoever is in front of it, and otherwise for the church.
  const prey = afoot(g)
      .filter((p) => standing(p) && dist(p, t) < R.shells.reach && Math.abs(angleDelta(t.yaw, Math.atan2(p.x - t.x, t.z - p.z))) < 0.7)
      .sort((a, b) => dist(a, t) - dist(b, t))[0],
    mark: V3 = prey ?? { ...on(g.map, church), y: groundHeight(church.x, church.z, g.map) + 1.5 };
  t.aimYaw = turnToward(t.aimYaw, Math.atan2(mark.x - t.x, t.z - mark.z), 0.03);
  t.aimPitch = 0;
  if (dist(mark, t) > R.shells.reach || g.tick < t.cannon.nextShot || m.stage === "home") return;
  t.cannon.nextShot = g.tick + onDifficulty(g, R.shells.every);
  const wide = R.shells.wide,
    actor = enemies(g).find((p) => p.hp > 0)?.id ?? -1;
  lobShell(g, t, actor, {
    x: mark.x + (g.random() - 0.5) * wide,
    y: mark.y + 0.3 + g.random() * 1.2,
    z: mark.z + (g.random() - 0.5) * wide,
  });
}
/** What a bomb from overhead does to them, over and above any other charge. */
export function bombTanks(g: Game, m: MissionState, at: V3) {
  const gunner = observer(g);
  for (const t of tanks(g)) {
    const d = Math.hypot(t.x - at.x, t.z - at.z);
    if (t.state === "wreck" || d > R.bomb.reach) continue;
    damageTank(g, t, tankRules.hp * R.bomb.share * (1 - (d / R.bomb.reach) ** 2 * 0.6), gunner?.id ?? -1, gunner?.team ?? null);
    if ((t.state as string) === "wreck") {
      m.tally.tanksDown = (m.tally.tanksDown ?? 0) + 1;
      g.emit({ type: "mission", phase: "eye", news: "tankDown" });
    }
  }
}
/** Those still coming on. */
export const tanksComing = (g: Game, m: MissionState) => tanks(g).filter((t, i) => t.state !== "wreck" && m.tally[`tank${i}`]);

// ---- The whole of it ------------------------------------------------------------

/** Before it comes: a lane's way each tick, so the first squads cost nothing. */
export function readyHost(g: Game, m: MissionState) {
  const n = m.tally.laid ?? 0;
  if (n >= lanes.length || g.tick % 20) return;
  wayOf(g, n);
  m.tally.laid = n + 1;
}
/** All of them at once, for a go that starts with the attack. */
export const layWays = (g: Game) => lanes.forEach((_, i) => wayOf(g, i));
export function host(g: Game, m: MissionState) {
  if (m.tally.host === undefined) {
    // Not to be had before their time.
    for (const t of tanks(g)) t.hp = tankRules.hp;
    return;
  }
  if (m.stage === "host" || m.stage === "car") stepOff(g, m);
  closeIn(g, m);
  unstick(g, m);
  // The two ways are the tanks' own, in the order they were parked.
  tanks(g).forEach((t, i) => {
    if (t.state !== "wreck") driveTank(g, m, t, i);
  });
}
