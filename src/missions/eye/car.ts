// The way home in Eye in the Sky: a patrol car comes up the west road with one
// of ours at the wheel, takes everyone at the church aboard with the two
// airmen in the back, and runs for the railhead: down the village street and
// west along the lane where every trench has been filled.
import { angleDelta } from "../../awareness";
import { idle, type Command } from "../../command";
import { dist } from "../../map";
import { board, nearbySidecar, rideOf, type Sidecar } from "../../sidecar";
import { eyeHeightOf } from "../../crouch";
import type { Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { bringOn, enemies, never, onDifficulty, placeAt, standing } from "../crew";
import { finish, open } from "../flow";
import type { MissionState } from "../types";
import { runTo } from "./captive";
import { blocks, on, roadHome, roadIn } from "./ground";
import { afoot, forFoot } from "./plane";
import { eyeRules } from "./rules";
import { alongOf, layTrail, lengthOf, placeOn } from "./trail";

const R = eyeRules.car;
const inTrail = layTrail(roadIn),
  homeTrail = layTrail(roadHome);
export const stop = roadIn[roadIn.length - 1];
export const railhead = roadHome[roadHome.length - 1];

/** Nobody has one before it is sent for. */
export const holdCar = (g: Game) => void (g.sidecars.due = [never]);
export const carOf = (g: Game): Sidecar | undefined => g.sidecars.list.find((b) => b.state === "ready");
const airmen = (g: Game, m: MissionState) => [m.tally.first, m.tally.captive].map((id) => g.players[id]).filter((p) => !!p);
const aboard = (p: Soldier) => p.sidecar !== undefined;

export function sendCar(g: Game, m: MissionState) {
  m.tally.carAt = g.tick;
  g.sidecars.due[0] = 0;
}
/** Once a tick from when it is sent for. */
export function car(g: Game, m: MissionState) {
  const b = carOf(g);
  if (!b) {
    if (m.tally.carUp) finish(g, m, "failed", "The car was wrecked");
    return;
  }
  if (!m.tally.carUp) {
    m.tally.carUp = 1;
    m.tally.carHp = b.hp;
    const mate = g.players.find((p) => p.team === b.team && p.away && !g.humanPlayerIds.includes(p.id) && p.id !== m.partner);
    if (mate) {
      placeAt(g, mate, on(g.map, b));
      m.roles[mate.id] = { kind: "post", at: on(g.map, stop) };
      m.tally.mate = mate.id;
      board(g, b, mate, "driver");
      // Never the one they lose it by.
      mate.aloft = true;
    }
  }
  // It takes more than it would in a battle; and it is not fetched back while they fight.
  if (b.hp < m.tally.carHp) b.hp = m.tally.carHp - (m.tally.carHp - b.hp) * onDifficulty(g, R.takes);
  m.tally.carHp = b.hp;
  b.home = { x: b.x, z: b.z, yaw: b.yaw };
  const mate = g.players[m.tally.mate ?? -1];
  // Turned out of the car by a full party, he is one more rifle in the village.
  if (mate?.aloft && mate.sidecar === undefined) mate.aloft = undefined;
  if (m.stage === "car") return load(g, m, b);
  if (m.stage !== "home") return;
  sitIn(g, m, b);
  if (dist(b, railhead) < R.home && afoot(g).some(aboard)) finish(g, m, "won", "You brought both pilots home", R.curtain);
}

// It stands at the church till the airmen are in and everyone who can has a seat.
function load(g: Game, m: MissionState, b: Sidecar) {
  if (!m.tally.stood) {
    if (dist(b, stop) < 5 && Math.abs(b.speed) < 1.5) {
      m.tally.stood = g.tick;
      m.orders = "Your car is here. Get in";
    }
    return;
  }
  const waited = g.tick - m.tally.stood,
    men = airmen(g, m);
  if (!m.tally.loaded) {
    // They were hurt before all this: anyone who can't find his way is lifted in.
    if (men.every((p) => dist(p, b) < 3.6) || waited > R.lifts) {
      m.tally.loaded = g.tick;
      g.emit({ type: "mission", phase: "eye", news: "loaded" });
    } else return;
  }
  sitIn(g, m, b);
  const up = afoot(g).filter(standing),
    seated = up.filter(aboard);
  if (seated.length && (seated.length === Math.min(3, up.length) || g.tick - m.tally.loaded > R.waits || dist(b, stop) > 7)) leave(g, m);
}
function leave(g: Game, m: MissionState) {
  m.orders = "Drive to the railhead";
  const q = m.goals.find((o) => o.id === "church")!;
  q.open = false;
  Object.assign(m.goals.find((o) => o.id === "home")!, { open: true });
  for (const at of blocks.slice(0, forFoot(g, R.blocks))) {
    const post = { ...on(g.map, at), yaw: at.yaw };
    if (!afoot(g).some((p) => dist(p, post) < 22)) bringOn(g, m, post, { kind: "post", at: post });
  }
  open(g, m, "home");
}
// The two of them on the floor of the back, behind the gun.
function sitIn(g: Game, m: MissionState, b: Sidecar) {
  airmen(g, m).forEach((p, i) => {
    const f = -1.45,
      s = i ? 0.5 : -0.5;
    p.x = b.x + Math.sin(b.yaw) * f + Math.cos(b.yaw) * s;
    p.z = b.z - Math.cos(b.yaw) * f + Math.sin(b.yaw) * s;
    p.y = b.y + 0.62 - Math.sin(b.pitch) * f + Math.sin(b.roll) * s;
    p.yaw = b.yaw + Math.PI + (i ? -0.35 : 0.35);
    p.vx = p.vz = 0;
    p.fall = p.hop = null;
  });
}

/** Whether it may not move off yet, whoever has the wheel. */
export const waits = (m: MissionState) => m.stage === "car" && !!m.tally.stood && !m.tally.loaded;

/** An airman on his way from the church to the car, and then in it. */
export function airmanCommand(g: Game, m: MissionState, p: Soldier): Command {
  const c: Command = { ...idle(), yaw: p.yaw, pitch: 0 },
    b = carOf(g);
  if (!b || m.tally.loaded || !m.tally.stood) return { ...c, crouch: true, prone: !m.tally.stood };
  if (dist(p, b) < 3) return { ...c, crouch: true };
  runTo(g, p, c, b, `car${p.id}`, 2.4);
  c.sprint = true;
  return c;
}

/** At the wheel: along the road as fast as its bends allow. */
export function driveCommand(g: Game, m: MissionState, b: Sidecar): Command {
  const way = m.stage === "home" || m.result ? homeTrail : inTrail,
    at = alongOf(way, b),
    speed = Math.abs(b.speed),
    to = placeOn(way, at + 4 + speed * 0.45),
    yaw = Math.atan2(to.x - b.x, b.z - to.z),
    bend = Math.abs(angleDelta(b.yaw, placeOn(way, at + 6 + speed * 0.6).yaw)),
    left = lengthOf(way) - at,
    top = Math.min(bend > 0.35 ? R.bends : R.speed, Math.sqrt(2 * 5 * Math.max(0, left - 1)));
  const c: Command = { ...idle(), yaw, pitch: 0 };
  // The wheel itself, as bots have it: with no throttle a player's car doesn't turn.
  if (left < 1.5 || waits(m) || (m.stage === "car" && m.tally.stood)) c.drive = { throttle: speed > 0.6 ? -1 : 0, turn: 0 };
  else {
    const turn = angleDelta(b.yaw, yaw) * 2.4;
    // Up against something: back a little, and round it.
    m.tally.caught = speed < 0.5 ? (m.tally.caught ?? 0) + 1 : (m.tally.caught ?? 0) > 60 ? m.tally.caught + 1 : 0;
    if (m.tally.caught > 60) {
      c.drive = { throttle: -1, turn: turn > 0 ? -1 : 1 };
      if (m.tally.caught > 105) m.tally.caught = 0;
      return c;
    }
    c.drive = { throttle: Math.max(-1, Math.min(1, (top - speed) * 0.6)), turn: Math.max(-1, Math.min(1, turn)) };
  }
  return c;
}
/** What a scripted man does about the car: gets to it, and then drives or shoots. Nothing where it is not his affair. */
export function riderCommand(g: Game, m: MissionState, p: Soldier): Command | undefined {
  const b = carOf(g);
  if (!b || p.downed || !m.tally.stood) return undefined;
  const ride = rideOf(g, p),
    c: Command = { ...idle(), yaw: p.yaw, pitch: 0 };
  if (!ride) {
    if (m.tally.loaded === undefined && g.tick - m.tally.stood < 60) return undefined;
    if (nearbySidecar(g, p)) return { ...c, interact: g.tick % 4 < 2 };
    runTo(g, p, c, b, "seat", 1.4);
    c.sprint = true;
    return c;
  }
  if (ride.seat === "driver") return driveCommand(g, m, b);
  const prey = enemies(g)
    .filter((q) => q.hp > 0 && dist(q, p) < 55)
    .sort((x, y) => dist(x, p) - dist(y, p))[0];
  if (!prey) return { ...c, yaw: b.yaw };
  const at = Math.atan2(prey.x - p.x, p.z - prey.z);
  c.yaw = p.yaw + Math.max(-0.16, Math.min(0.16, angleDelta(p.yaw, at + Math.sin(g.tick / 9) * 0.03)));
  c.pitch = Math.atan2(prey.y + 1 - p.y - eyeHeightOf(p), dist(prey, p));
  c.aim = ride.seat !== "gunner";
  c.fire =
    Math.abs(angleDelta(c.yaw, at)) < 0.07 &&
    g.tick % 30 < 18 &&
    g.collision.ray({ ...p, y: p.y + 1.6 }, { ...prey, y: prey.y + 1.2 }) > 0.97;
  return c;
}
