// The two-seater of Eye in the Sky: her scripted pilot, who goes where the
// gunner sends him, and the gunner himself, who is the eye of the men on foot:
// whatever he looks at, they see through the fog. The page draws her from here
// too (src/render/eye-plane.ts), and works out from here where a bomb would fall.
import type { Command } from "../../command";
import { eyeHeightOf } from "../../crouch";
import {
  aboardLook,
  askPilot,
  circleCourse,
  dropBomb,
  gunAloft,
  inHisEye,
  passCourse,
  roundCourse,
  sitAtGun,
  steer,
  wingInTheWay,
} from "../../gunship";
import { dist, groundHeight, type MapDefinition } from "../../map";
import type { Difficulty, Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { enemies, onDifficulty, players } from "../crew";
import type { EyeState, MissionState, Plane } from "../types";
import { inFrom, wayIn } from "./ground";
import { eyeRules as R } from "./rules";

type Flat = { x: number; z: number };

export const ours = (m: Pick<MissionState, "planes">) => m.planes?.find((p) => p.side === "ours");
/** The men on foot: the players, or the man who makes the run for a player alone. */
export const afoot = (g: Game) => players(g).filter((p) => !p.aloft);
export const observer = (g: Game) => players(g).find((p) => p.aloft && p.hp > 0);

export const newEye = (at: Flat): EyeState => ({
  at: { ...at },
  way: "in",
  since: 0,
  seen: [],
  marked: 0,
  held: 0,
  orderAt: 0,
  lost: 0,
  fire: 0,
});
/** She comes in from behind our own line; a squad that has been before sees the last of it. */
export const newPlane = (e: EyeState, map: MapDefinition, again = false): Plane => {
  const { x, z } = again ? inFrom.again : inFrom.first;
  e.leg = again ? 2 : 0;
  const to = wayIn[e.leg],
    yaw = Math.atan2(to.x - x, z - to.z),
    { speed } = R.opening;
  return {
    id: 1,
    side: "ours",
    kind: "brisfit",
    x,
    y: groundHeight(x, z, map) + R.opening.height + 8,
    z,
    yaw,
    pitch: 0,
    roll: 0,
    vx: (Math.sin(yaw) * speed) / 30,
    vy: 0,
    vz: (-Math.cos(yaw) * speed) / 30,
    turn: 0,
    at: 0,
  };
};

// ---- Her pilot --------------------------------------------------------------

/** The last of it: low over the car at the railhead. */
export function flyPast(g: Game, m: MissionState, at: Flat) {
  const e = m.eye!;
  if (e.way === "past") return;
  Object.assign(e, { way: "past", since: g.tick, leg: 0, fire: 0, line: { x: at.x, z: at.z, yaw: 0 } });
}
/** Her flight, a tick of it. */
export function fly(g: Game, m: MissionState) {
  const e = m.eye!,
    own = ours(m)!,
    men = afoot(g).filter((p) => p.hp > 0);
  if (men.length) {
    const x = men.reduce((s, p) => s + p.x, 0) / men.length,
      z = men.reduce((s, p) => s + p.z, 0) / men.length;
    if (e.until !== undefined && (g.tick > e.until || Math.hypot(x - e.at.x, z - e.at.z) > R.strays)) e.until = undefined;
    if (e.until === undefined) {
      // A little ahead of them, on the enemy's side.
      const k = (m.stage === "home" ? R.chases : R.follows) / 30;
      e.at.x += (x + 12 - e.at.x) * k;
      e.at.z += (z - e.at.z) * k;
    }
  }
  let course: number,
    { height, speed } = e.way === "in" ? R.opening : R[e.way];
  if (e.way === "pass") {
    ({ course, height } = passCourse(g, own, e));
  } else if (e.way === "in") {
    while (e.leg! < wayIn.length - 1 && Math.hypot(own.x - wayIn[e.leg!].x, own.z - wayIn[e.leg!].z) < 20) e.leg!++;
    const to = wayIn[e.leg!];
    course = Math.atan2(to.x - own.x, own.z - to.z);
  } else if (e.way === "past") {
    // Home, and once more over their heads.
    const to = e.line!;
    course = Math.hypot(to.x - own.x, to.z - own.z) < 12 || e.leg ? own.yaw : Math.atan2(to.x - own.x, own.z - to.z);
    if (Math.hypot(to.x - own.x, to.z - own.z) < 12) e.leg = 1;
    if (e.leg) height = R.round.height;
  } else if (e.way === "away") {
    course = Math.hypot(own.x, own.z) > R.farthest ? roundCourse(own, { x: -R.farthest, z: 0 }, 40) : -Math.PI / 2;
  } else course = circleCourse(own, e);

  steer(g, own, e, course, height, speed);
  burn(g, m, e);
  return own;
}

// Hit too often, she catches fire and makes for home till it is out; there is an end to how often she can.
function burn(g: Game, m: MissionState, e: EyeState) {
  if (m.result) return;
  if (e.way !== "away") {
    if (e.way === "in" || e.way === "past" || m.tally.plane > 0 || e.lost >= onDifficulty(g, R.drivenOff)) return;
    e.way = "away";
    e.since = g.tick;
    e.lost++;
    e.fire = 1;
    m.tally.plane = 1;
    g.emit({ type: "mission", phase: "eye", news: "fire" });
    return;
  }
  e.fire = Math.max(0, e.fire - 1 / (R.away.burns * 30));
  if (e.fire > 0) return;
  e.way = "round";
  e.until = undefined;
  m.tally.plane = R.away.back;
  g.emit({ type: "mission", phase: "eye", news: "back" });
}
/** How much of what is shot at her finds her, by how she is flying. */
export const exposed = (e: EyeState) => (e.way === "pass" ? R.flakShare.pass : e.way === "high" ? R.flakShare.high : 1);

// ---- The gunner -------------------------------------------------------------

// Everyone near his line of sight is marked for his friends below.
function mark(g: Game, e: EyeState, p: Soldier) {
  e.seen = e.seen.filter(([id, until]) => until > g.tick && g.players[id].hp > 0);
  for (const q of inHisEye(g, { x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, p, enemies(g))) {
    const had = e.seen.find(([id]) => id === q.id),
      until = g.tick + R.marks.ticks;
    if (had) had[1] = until;
    else {
      e.seen.push([q.id, until]);
      e.marked++;
      g.emit({ type: "mission", phase: "marked", actor: q.id });
    }
  }
}
/** Whether the gunner has shown the others this man. */
export const seenFromAbove = (m: Pick<MissionState, "eye">, id: number, tick: number) =>
  !!m.eye?.seen.some(([who, until]) => who === id && until > tick);

/** The whole of his tick: she carries him, and he has the gun, the bombs, his eyes and the pilot's ear. */
export function rideGun(g: Game, m: MissionState, p: Soldier, c: Command) {
  const own = ours(m),
    e = m.eye;
  if (!own || !e) return;
  const look = aboardLook(c);
  sitAtGun(p, own, look);
  p.hp = 100;
  if (!m.result) {
    if (e.way === "away") {
      // Her pilot goes his own way till the fire is out: the gunner beats at it.
      if (c.interact) e.fire = Math.max(0, e.fire - 1 / (R.away.beats * 30));
    } else {
      const news = askPilot(g, e, p, own, c);
      if (news) g.emit({ type: "mission", phase: "eye", news });
    }
  }
  // Both hands on the fire, or the wing in front of the muzzle.
  // And no shooting over the heads of our own trench.
  if (e.way === "in" || (e.way === "away" && c.interact) || wingInTheWay(own, look)) c.fire = false;
  gunAloft(g, p, c);
  if (m.result) return;
  if (g.tick % 3 === 0) mark(g, e, p);
  if (c.grenade && m.tally.bombs > 0 && g.tick >= m.tally.bombAt && e.way !== "away" && e.way !== "in") {
    m.tally.bombs--;
    m.tally.bombAt = g.tick + R.bombEvery;
    dropBomb(g, p, own, c);
  }
}

/** How near a place is to any of the men on foot. */
export const nearMen = (g: Game, s: Flat) => Math.min(...afoot(g).map((p) => dist(p, s)));
/** How many of them come for so many men on foot: what the level says for one, and a fifth more for each beside him. */
export const forFoot = (g: Game, by: Record<Difficulty, number>) =>
  Math.round(onDifficulty(g, by) * (1 + 0.2 * Math.max(0, afoot(g).length - 1)));
