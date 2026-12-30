// The way in to Burn the Airship: every player lies on the wing of a French
// two-seater, comes up out of the cloud beside the airship, shoots at the men
// on her back and jumps down to her top deck as the machine skims over it.
// Where each machine is comes from the clock alone, so the room sends only
// when the ride began and who has jumped. src/render/airship-ride.ts draws it.
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { zeppelinLevels } from "../zeppelin-map";
import { gunAloft } from "../gunship";
import { bringOn, onDifficulty, players } from "./crew";
import type { MissionState, MissionView, Post } from "./types";

const { top } = zeppelinLevels;
const toBow = Math.PI / 2,
  toStern = -Math.PI / 2;

export const rideRules = {
  // Seconds behind the machine in front each player's comes in.
  apart: 1.7,
  // From when he may jump, and when he is off whether he meant to or not.
  from: 31.4,
  by: 34,
  // Seconds from the wing to the deck.
  drop: 0.75,
  // How long he is let be once he stands on it.
  grace: 2.5 * 30,
  // Interact held this long asks to be put down on the deck at once; it takes everyone who is still flying.
  skipTicks: 12,
  // More men on her back than the watch, to be shot at from the air.
  lookouts: { recruit: 2, regular: 2, veteran: 2 },
  // Men on her back fire at the machines from this far off, metres.
  reach: 130,
  // The machine that is hit, and when.
  lost: 17,
  // Seconds until the last machine is out of sight.
  gone: 46,
};

// Out of the cloud astern, up her side near enough to count the panels, wide
// round her tail fin, over her back on the slant, and away.
const every = 4;
const way: readonly (readonly [number, number, number])[] = [
  [-420, -34, -120],
  [-345, -26, -96],
  [-275, -14, -76],
  [-212, -4, -60],
  [-160, 5, -47],
  [-118, 13, -38],
  [-86, 18.5, -27],
  [-62, 18.6, -12],
  [-36, 16.7, -1],
  [6, 20, 12],
  [70, 40, 40],
  [150, 72, 88],
  [240, 104, 150],
];
function along(t: number): V3 {
  const at = Math.max(0, Math.min(way.length - 1.001, t / every)),
    i = Math.floor(at),
    k = at - i,
    p = (j: number) => way[Math.max(0, Math.min(way.length - 1, j))];
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  const on = (n: 0 | 1 | 2) =>
    0.5 *
    (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k * k * k);
  return { x: on(0), y: on(1), z: on(2) };
}
export interface Flown extends V3 {
  yaw: number;
  /** Nose up and right wing down, radians. */
  pitch: number;
  roll: number;
}
/** Where the machine of a place in the line is, `t` seconds after the ride began. */
export function machine(place: number, t: number): Flown {
  const s = t - place * rideRules.apart,
    // Before its turn it is still flying, in the cloud farther back.
    early = Math.min(0, s),
    at = along(s),
    a = along(Math.max(0, s) - 0.25 + (s <= 0.25 ? 0.25 : 0)),
    b = along(Math.max(0, s) + 0.25),
    c = along(Math.max(0, s) + 0.75),
    yaw = Math.atan2(b.x - a.x, a.z - b.z),
    next = Math.atan2(c.x - b.x, b.z - c.z),
    flat = Math.hypot(b.x - a.x, b.z - a.z);
  // Spread out abreast in the cloud, they fall into line for the deck.
  const spread = Math.max(0, 1 - Math.max(0, s) / 22) ** 1.5 * place;
  return {
    x: at.x + early * 18,
    y: at.y + spread * (place % 2 ? 9 : -5) + Math.sin(t * 1.3 + place * 2) * 0.22,
    z: at.z - spread * 13,
    yaw,
    pitch: Math.atan2(b.y - a.y, flat) * 0.8,
    roll: Math.max(-0.6, Math.min(0.6, (next - yaw) * 2.6)) + Math.sin(t * 0.9 + place) * 0.03,
  };
}
/** The machine nobody rides on, on the far side of the line, until its petrol burns. */
export function escort(t: number): Flown & { hit: number } {
  const p = machine(0, Math.max(0, Math.min(t, rideRules.lost + 9)) + 0.9),
    hit = Math.max(0, t - rideRules.lost);
  return {
    ...p,
    y: p.y + 7 - 1.1 * hit ** 2,
    z: p.z + 17 + hit * 2,
    x: p.x + 9 + hit * 3,
    pitch: p.pitch - Math.min(1.1, hit * 0.3),
    roll: p.roll + hit * 0.7,
    hit,
  };
}

/** A place on a machine (right, up, back from its middle) in the airship's own frame. */
export function onMachine(p: Flown, at: V3): V3 {
  const cr = Math.cos(p.roll),
    sr = Math.sin(p.roll),
    cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch),
    x = at.x * cr + at.y * sr,
    up = at.y * cr - at.x * sr,
    y = up * cp - at.z * sp,
    back = at.z * cp + up * sp;
  return {
    x: p.x + Math.cos(p.yaw) * x - Math.sin(p.yaw) * back,
    y: p.y + y,
    z: p.z + Math.sin(p.yaw) * x + Math.cos(p.yaw) * back,
  };
}
/** Where he lies: on the lower right wing beside the body, his head by the leading edge. */
const berth: V3 = { x: 1.35, y: -0.74, z: -0.95 };

const jumped = (id: number) => `off${id}`;
type Riding = Pick<MissionState, "tally" | "stage">;
/** Seconds since the ride began. */
export const rideTime = (m: Pick<MissionState, "tally">, tick: number) => (tick - (m.tally.ride ?? tick)) / 30;
/** Whether his machine is over the deck, so that he can jump. */
export const overDeck = (m: Riding, place: number, tick: number) =>
  m.stage === "ride" && rideTime(m, tick) - place * rideRules.apart >= rideRules.from;

const places = (g: Pick<Game, "map">, p: Pick<Soldier, "teamIndex">) => p.teamIndex % g.map.mission!.seats;
/** Where he comes down, by his place: clear of the vent, the hatch and each other. */
const lands = (place: number): V3 => ({ x: -44.6 - place * 1.5, y: top, z: place % 2 ? -1.2 : 1.2 });

/** Where the ride has him at this tick; undefined once he stands on the deck. */
function rider(m: Riding, id: number, place: number, tick: number): V3 | undefined {
  const off = m.tally[jumped(id)];
  if (off === undefined) return onMachine(machine(place, rideTime(m, tick)), berth);
  const k = (tick - off) / 30 / rideRules.drop;
  if (k >= 1) return undefined;
  const from = onMachine(machine(place, rideTime(m, off)), berth),
    to = lands(place);
  return {
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k * k + 1.6 * k * (1 - k),
    z: from.z + (to.z - from.z) * k,
  };
}

const lookouts: Post[] = [
  { x: -29, y: top, z: 1.4, yaw: toStern },
  { x: -9.5, y: top, z: 1.4, yaw: toStern },
  { x: 4, y: top, z: -1.4, yaw: toStern },
];
export function beginRide(g: Game, m: MissionState) {
  m.stage = "ride";
  m.tally.ride = Math.max(g.tick, g.standTo);
  m.orders = "Hold on. Shoot the men on top of her";
  for (const at of lookouts.slice(0, onDifficulty(g, rideRules.lookouts))) bringOn(g, m, at, { kind: "post", at });
  for (const p of players(g)) mount(g, m, p);
}
function mount(g: Game, m: MissionState, p: Soldier) {
  p.aloft = true;
  Object.assign(p, rider(m, p.id, places(g, p), g.tick));
  // Looking across at her.
  p.yaw = toBow + 0.35;
  p.pitch = 0.05;
}
function land(g: Game, p: Soldier) {
  p.aloft = undefined;
  p.triggerPressed = p.triggerHeld = false;
  Object.assign(p, lands(places(g, p)));
  p.vx = p.vz = 0;
  p.crouched = true;
  p.prone = false;
  p.protectedUntil = g.tick + rideRules.grace;
}

/** Once a tick. True when everyone is down and the jobs can begin. */
export function rideOn(g: Game, m: MissionState): boolean {
  const party = players(g).filter((p) => p.hp > 0),
    t = rideTime(m, g.tick);
  for (const p of party) {
    const place = places(g, p),
      off = m.tally[jumped(p.id)];
    // Somebody who has only just joined finds himself on his wing with the rest.
    if (off === undefined && !p.aloft) mount(g, m, p);
    // Long over (a test or a tool that begins on the deck), he is down already.
    if (off === undefined && t - place * rideRules.apart >= rideRules.by) m.tally[jumped(p.id)] = t > rideRules.gone ? g.tick - 30 : g.tick;
  }
  const flying = party.filter((p) => m.tally[jumped(p.id)] === undefined);
  if (flying.length && flying.every((p) => (m.tally[`skip${p.id}`] ?? 0) >= rideRules.skipTicks))
    // Straight to the deck, every one of them.
    for (const p of flying) m.tally[jumped(p.id)] = g.tick - 30;
  for (const p of party) if (p.aloft && m.tally[jumped(p.id)] !== undefined && !rider(m, p.id, places(g, p), g.tick)) land(g, p);
  const lead = machine(0, t);
  if (t > 6 && t < 29 && g.tick % 11 === 0) {
    const wide = () => (g.random() - 0.5) * 2;
    const at = { x: lead.x + 14 + wide() * 34, y: lead.y + wide() * 14, z: lead.z + 10 + wide() * 26 };
    // Never against her own side.
    if (Math.abs(at.z) > 16 || at.x < -90) g.emit({ type: "mission", phase: "burst", kind: "archie", at });
  }
  if (!party.length || party.some((p) => p.aloft)) return false;
  for (const id of Object.keys(m.tally)) if (/^(off|skip)\d/.test(id)) delete m.tally[id];
  return true;
}

/** A player's tick on the wing or in the air under it. */
export function carryRider(g: Game, m: MissionState, p: Soldier, c: Command): boolean {
  if (m.stage !== "ride" || !p.aloft) return false;
  const place = places(g, p),
    lying = m.tally[jumped(p.id)] === undefined;
  if (lying && c.mantle && overDeck(m, place, g.tick)) m.tally[jumped(p.id)] = g.tick;
  if (lying) m.tally[`skip${p.id}`] = c.interact ? (m.tally[`skip${p.id}`] ?? 0) + 1 : 0;
  const at = rider(m, p.id, place, g.tick);
  if (at) Object.assign(p, at);
  p.vx = p.vz = 0;
  p.hp = 100;
  p.prone = lying;
  p.crouched = false;
  p.fall = p.hop = p.mantle = p.melee = null;
  gunAloft(g, p, lying ? c : idle());
  return true;
}
/** The half step between two ticks. */
export function halfwayOn(g: Game, m: MissionState, p: Soldier): boolean {
  if (m.stage !== "ride" || !p.aloft) return false;
  Object.assign(p, rider(m, p.id, places(g, p), g.tick) ?? {});
  return true;
}

/** The men on her back fire at whoever is coming. */
export function atMachines(g: Game, m: MissionState, p: Soldier): Command | undefined {
  if (p.y < top - 0.5 || p.hp <= 0) return undefined;
  const near = players(g)
    .filter((q) => q.aloft)
    .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
  const away = near ? Math.hypot(near.x - p.x, near.y - p.y, near.z - p.z) : Infinity;
  if (!near || away > rideRules.reach) return { ...idle(), yaw: p.yaw, pitch: 0 };
  p.target = -1;
  p.mode = "Firing at the aeroplane";
  const wide = Math.sin(g.tick * 0.13 + p.id) * 0.035;
  return {
    ...idle(),
    yaw: Math.atan2(near.x - p.x, p.z - near.z) + wide,
    pitch: Math.max(-1, Math.min(1, Math.atan2(near.y - p.y, Math.hypot(near.x - p.x, near.z - p.z)) + 0.02)),
    aim: true,
    crouch: (p.id & 1) === 0,
    fire: (g.tick + p.id * 13) % 50 < 2,
  };
}
export const rideView: Pick<MissionView, "prompt"> = {
  prompt(g, p, key) {
    const m = g.mission!;
    if (!p.aloft || m.tally[jumped(p.id)] !== undefined) return "";
    if (overDeck(m, places(g, p), g.tick)) return `<small><b>${key.jump} · JUMP</b> · NOW</small>`;
    return "<small>YOU CAN'T BE HIT HERE · SHOOT THE MEN ON TOP</small>";
  },
};
