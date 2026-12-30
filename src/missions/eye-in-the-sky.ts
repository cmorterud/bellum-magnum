// Eye in the Sky: two airmen are down between the lines on the Spring Offensive.
// One player rides the observer's seat of a two-seater circling overhead, with a Lewis gun, a rack of small
// bombs and the only clear view of the field (src/missions/eye/plane.ts); everyone else goes out on foot,
// cuts the pilot loose at the chalk quarry and carries him to the ruined church, then takes the second airman
// back from the guards who are walking him to their trench (src/missions/eye/captive.ts). A player alone has the
// gun or the run, whichever he asks for, and a scripted man has the other (src/missions/stand-in.ts).
import { angleDelta, turnToward } from "../awareness";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { seatNames, seatsOn } from "../car-rules";
import { board } from "../sidecar";
import { dist, groundHeight } from "../map";
import { pathfind } from "../navigation";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { apart, bringOn, canStandAgain, enemies, goalInReach, hunters, onDifficulty, placeAt, players, sendAway, standing } from "./crew";
import { captiveCommand, guardCommand, left, march, takeHim, toTheirTrench } from "./eye/captive";
import { airmanCommand, car, carOf, driveCommand, holdCar, railhead, riderCommand, sendCar, stop, waits } from "./eye/car";
import { bombTanks, host, hostCommand, layWays, parkTanks, readyHost, tanksComing } from "./eye/host";
import { church, cleared, doors, lines, marchOf, on, others, pews, pits, roadHome, roadIn, watchOf, wreckOf } from "./eye/ground";
import { eyeRules } from "./eye/rules";
import { gunHolds } from "../gunship";
import { afoot, exposed, fly, flyPast, forFoot, nearMen, newEye, newPlane, observer, ours, rideGun } from "./eye/plane";
import { finish, hearten, open, reached, recover } from "./flow";
import { resting } from "./pacing";
import { missionObserver, missionPlayers } from "./stand-in";
import type { MissionGoal, MissionPlan, MissionScript, MissionState, Plane, Post } from "./types";

const plan: MissionPlan = {
  id: "eye-in-the-sky",
  team: "blue",
  seats: 4,
  // The big attack has a hundred: those who fall come on again as others.
  crew: 64,
  hurt: 0.5,
  // The men who go over with the party, the two airmen, and the driver of the car.
  friends: others.length + 3,
  cutters: true,
  gunship: true,
  start: [0, 1, 2, 3].map((i) => ({ x: lines.x - (i % 2) * 1.6, y: 0, z: lines.z + (i - 1.5) * 1.8, yaw: Math.PI / 2 })),
  seconds: 16 * 60,
};

/** Those of ours who are never a player's: the two airmen, the driver and the men who go over with them. */
const extras = (g: Game) => g.players.filter((p) => p.team === plan.team && p.teamIndex >= plan.seats);
const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
const carrier = (g: Game, m: MissionState) => (m.tally.pilot === undefined ? undefined : g.players[m.tally.pilot]);

// A round to be seen going by, which does no harm of its own: what is coming at the aeroplane is counted, not aimed.
function tracer(g: Game, from: V3, to: V3) {
  const aim = { x: to.x + (g.random() - 0.5) * 7, y: to.y + (g.random() - 0.5) * 5, z: to.z + (g.random() - 0.5) * 7 };
  const l = Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z) || 1,
    speed = 240;
  g.projectiles.push({
    origin: { x: from.x, y: from.y, z: from.z },
    weaponId: "Machine gun fire",
    id: ++g.projectileSequence,
    damage: 0.01,
    actor: -1,
    team: "red",
    x: from.x,
    y: from.y,
    z: from.z,
    vx: ((aim.x - from.x) / l) * speed,
    vy: ((aim.y - from.y) / l) * speed,
    vz: ((aim.z - from.z) / l) * speed,
    remaining: l + 40,
    bornAt: g.tick,
  });
}

const guns = (g: Game, m: MissionState) => enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "flak");
function flak(g: Game, m: MissionState, own: Plane) {
  const R = eyeRules;
  for (const p of guns(g, m)) {
    if (dist(p, own) > R.flakReach || m.eye!.way === "away") continue;
    // He has to have his gun round on them.
    if (Math.abs(angleDelta(p.yaw, Math.atan2(own.x - p.x, p.z - own.z))) > 0.25) continue;
    m.tally.plane -= (onDifficulty(g, R.flak) * exposed(m.eye!)) / 30;
    if ((g.tick + p.id * 7) % 90 < 55 && g.tick % 4 === 0) tracer(g, { x: p.x, y: p.y + 1.3, z: p.z }, own);
  }
  if (g.tick < m.tally.flakAt || guns(g, m).length >= onDifficulty(g, m.tally.host === undefined ? R.flakGuns : R.host.flakGuns)) return;
  m.tally.flakAt = g.tick + R.flakEvery;
  const near = (s: { x: number; z: number }) => nearMen(g, s);
  const pit = pits.filter((s) => near(s) > 18 && !guns(g, m).some((p) => dist(p, s) < 6))[Math.floor(g.random() * 3)] ?? pits[0];
  if (near(pit) > 14) bringOn(g, m, on(g.map, pit), { kind: "flak" });
}

// More of them come over for the men on foot, from whichever side is not too near.
function wave(g: Game, m: MissionState) {
  const R = eyeRules,
    men = afoot(g).filter((p) => p.hp > 0);
  // A rest is a rest (src/missions/pacing.ts).
  if (!men.length || g.tick < m.tally.next || resting(m)) return;
  m.tally.next = g.tick + onDifficulty(g, R.waveEvery);
  send(g, m, onDifficulty(g, R.wave), forFoot(g, R.most));
}
// So many of them at once, as long as there are fewer than `most` about, from one of the doors nearest the party.
function send(g: Game, m: MissionState, n: number, most: number) {
  const men = afoot(g).filter((p) => p.hp > 0);
  if (!men.length) return;
  const near = (s: { x: number; z: number }) => Math.min(...men.map((p) => dist(p, s)));
  const door = doors
    .filter((s) => near(s) > 28)
    .sort((a, b) => near(a) - near(b))
    .slice(0, 3)[Math.floor(g.random() * 3)];
  if (!door) return;
  for (let i = 0; i < n && hunters(g, m).length < most; i++)
    bringOn(g, m, on(g.map, { x: door.x + i * 1.5, z: door.z + ((i % 2) - 0.5) * 3 }), { kind: "hunt" });
}

// One of ours who lies there to be fetched, or goes where the script takes him.
function bringAirman(g: Game, m: MissionState, at: V3) {
  const spare = g.players[m.tally.casualty] ?? extras(g).find((p) => p.away && !m.roles[p.id]);
  if (!spare) return undefined;
  m.tally.casualty = spare.id;
  placeAt(g, spare, { ...on(g.map, at), yaw: Math.PI / 2 });
  // Out of the fight: nobody shoots at him, and nothing more can happen to him.
  spare.aloft = true;
  spare.unarmed = true;
  return spare;
}
function layPilot(g: Game, m: MissionState, at: V3) {
  const man = bringAirman(g, m, at);
  if (man) man.prone = true;
}
// Across the shoulders of whoever has him.
function sling(p: Soldier | undefined, bearer: Soldier) {
  if (!p) return;
  const low = bearer.downed || bearer.prone ? 0.35 : bearer.crouched ? 0.85 : 1.3;
  p.x = bearer.x - Math.sin(bearer.yaw) * eyeRules.slung;
  p.z = bearer.z + Math.cos(bearer.yaw) * eyeRules.slung;
  p.y = bearer.y + low;
  p.yaw = bearer.yaw + Math.PI / 2;
  p.fall = p.hop = null;
  p.vx = p.vz = 0;
}
function dropPilot(g: Game, m: MissionState, at: V3) {
  const bearer = carrier(g, m);
  if (bearer) bearer.burdened = undefined;
  delete m.tally.pilot;
  delete m.tally.atX;
  delete m.tally.atZ;
  const q = goal(m, "pilot");
  Object.assign(q, { x: at.x, y: at.y, z: at.z, ticks: eyeRules.liftTicks, progress: 0, done: false, open: true, verb: "PICK HIM UP" });
  goal(m, "church").open = false;
  layPilot(g, m, at);
  m.orders = "You dropped him. Pick him up again";
}

// The first of them lies in the church; they have the other.
function firstIn(g: Game, m: MissionState) {
  const bearer = carrier(g, m);
  if (bearer) bearer.burdened = undefined;
  delete m.tally.pilot;
  delete m.tally.atX;
  delete m.tally.atZ;
  layPilot(g, m, { ...pews[0], y: 0 });
  // He stays there, and the next man is another.
  m.roles[m.tally.casualty] = { kind: "post", at: on(g.map, pews[0]) };
  m.tally.first = m.tally.casualty;
  delete m.tally.casualty;
  m.tally.saved = 1;
  // One in gives them the heart to get up once more.
  m.winds += afoot(g).length > 1 ? 1 : eyeRules.aloneAgain;
  m.tally.bombs = Math.min(eyeRules.bombs, m.tally.bombs + 4);
  const q = goal(m, "pilot");
  q.done = true;
  q.open = false;
  goal(m, "church").open = false;
  const man = bringAirman(g, m, on(g.map, marchOf(m).from));
  if (man) takeHim(g, m, man);
  Object.assign(goal(m, "captive"), { open: true, place: true });
  m.orders = "They caught the second pilot. Stop his guards";
  m.tally.next = g.tick + 25 * 30;
  hearten(g);
  open(g, m, "captive");
  reached(g, m, "church");
}
// While they have him, and on the way back with him.
function captive(g: Game, m: MissionState) {
  const man = g.players[m.tally.captive],
    q = goal(m, "captive");
  if (!m.tally.freed) {
    q.x = man.x;
    q.y = man.y;
    q.z = man.z;
    const loose = left(g, m);
    if (loose !== !q.place) {
      q.place = loose ? undefined : true;
      q.mark = loose ? "FREE HIM" : "STOP THEM";
      if (!loose) q.progress = 0;
    }
    if (march(g, m)) return finish(g, m, "failed", "They took the pilot into their trench");
  } else if (dist(man, church) < eyeRules.home + 1.5) {
    m.tally.saved = 2;
    attack(g, m);
  }
}

// Both are in; and as the fog goes up the whole field is walking at them.
function attack(g: Game, m: MissionState) {
  const R = eyeRules.host,
    man = g.players[m.tally.captive];
  Object.assign(man, on(g.map, pews[1]), { prone: true });
  m.roles[man.id] = { kind: "post", at: on(g.map, pews[1]) };
  goal(m, "captive").open = false;
  Object.assign(goal(m, "church"), { open: true, mark: "HOLD" });
  m.fog!.since = g.tick;
  m.tally.host = g.tick;
  m.winds += R.winds * afoot(g).length;
  // Patched up while the fog kept their guns quiet.
  m.tally.plane = Math.max(m.tally.plane, R.plane);
  m.tally.bombs = Math.min(R.most, m.tally.bombs + R.bombs);
  m.clock = "CAR COMING";
  m.deadline = g.tick + R.seconds * 30;
  m.orders = "Hold the church until your car comes";
  hearten(g);
  open(g, m, "host");
  reached(g, m, "attack");
}
function hold(g: Game, m: MissionState) {
  const R = eyeRules.host,
    inIt = enemies(g).some((p) => p.hp > 0 && dist(p, church) < R.church),
    ours = afoot(g).some((p) => standing(p) && dist(p, church) < R.party);
  // Once they are in the car there is nobody there to take.
  m.tally.taking = inIt && !ours && !m.tally.loaded ? (m.tally.taking ?? 0) + 1 : Math.max(0, (m.tally.taking ?? 0) - 3);
  if (m.tally.taking > R.takes) return finish(g, m, "failed", "They took the church and both pilots");
  if (m.stage !== "host") return;
  // It is on its way before it is wanted.
  if (m.tally.carAt === undefined && g.tick > m.deadline! - 7 * 30) sendCar(g, m);
  if (g.tick < m.deadline!) return;
  m.clock = "FUEL";
  m.deadline = g.tick + eyeRules.car.seconds * 30;
  m.orders = "Your car is coming up the road. Get in";
  Object.assign(goal(m, "church"), { label: "Car", mark: "GET IN", ...on(g.map, stop) });
  open(g, m, "car");
}

// Where somebody who comes in half way joins them: with nobody of his own on foot to be put beside.
function comesIn(g: Game, m: MissionState): Post {
  const q = goal(m, "pilot");
  if (m.stage === "in" || m.stage === "wreck") return on(g.map, plan.start[1]);
  if (m.stage === "carry") return on(g.map, { x: m.tally.atX ?? q.x, z: m.tally.atZ ?? q.z });
  return on(g.map, church);
}
/** A free place in the car on its way home. */
function takeSeat(g: Game, m: MissionState, p: Soldier) {
  const b = m.stage === "home" ? carOf(g) : undefined,
    free = b && seatsOn(b).find((s) => b.seats[s] === undefined);
  if (b && free && !p.aloft && standing(p)) board(g, b, p, free);
}
// A player who has just come has what the scripted man had, if there was one; else he is where the others are.
function welcome(g: Game, m: MissionState, p: Soldier) {
  const had = m.partner === undefined ? undefined : g.players[m.partner];
  if (had === p) m.partner = undefined;
  else if (standing(had)) {
    swap(g, m, p, had);
    p.hp = 100;
    m.partner = undefined;
    sendAway(had);
  } else {
    if (!afoot(g).some((q) => q !== p && standing(q))) placeAt(g, p, { ...comesIn(g, m), yaw: Math.PI / 2 });
    takeSeat(g, m, p);
  }
}
function seat(g: Game, m: MissionState) {
  const here = g.humanPlayerIds.map((id) => g.players[id]).filter((p) => !!p);
  for (const p of g.players.slice(0, plan.seats)) {
    const known = `here${p.id}`;
    if (!here.includes(p)) delete m.tally[known];
    else if (!m.tally[known]) {
      m.tally[known] = 1;
      if (g.tick > 1) welcome(g, m, p);
    }
  }
  const humans = here.filter((p) => p.hp > 0);
  // With nobody on foot a man of ours makes the run; with nobody at the gun, once they are over, he has that.
  let gunner = players(g).find((p) => p.aloft && p.hp > 0);
  if (here.length === 1 && m.partner === undefined) {
    const spare = g.players.slice(0, plan.seats).find((p) => p.team === plan.team && p.away && !here.includes(p));
    if (spare) {
      m.partner = spare.id;
      placeAt(g, spare, comesIn(g, m));
      if (!gunner && g.tick > 1) gunner = spare;
      else takeSeat(g, m, spare);
    }
  } else if (here.length > 1 && m.partner !== undefined) {
    const p = g.players[m.partner];
    m.partner = undefined;
    sendAway(p);
  }
  if (!gunner && humans.length) {
    // One man has the gun, turn about from go to go; the rest walk.
    gunner = humans[(m.attempt ?? 0) % humans.length];
    if (g.tick > 1 && humans.length > 1)
      gunner = humans.find((p) => p.downed) ?? humans.find((p) => p.id !== m.tally.pilot && p.sidecar === undefined) ?? gunner;
  }
  // Whatever kit he picked, he has the Lewis gun up there.
  if (gunner && (!gunner.aloft || gunner.loadout !== "support")) {
    g.selectLoadout(gunner, "support");
    placeAt(g, gunner, { x: gunner.x, y: gunner.y, z: gunner.z, yaw: gunner.aloft ? gunner.yaw : Math.PI / 2 });
    gunner.aloft = true;
    gunner.reserve = eyeRules.rounds;
  }
}

// A player alone asks for the gun with 1 and for the ground with 2: the two men change places, each as he stands.
const hands: (keyof Soldier)[] = [
  ...(["x", "y", "z", "yaw", "pitch", "vx", "vz", "hp", "aloft", "downed", "downedThisLife", "dressed", "burdened"] as const),
  ...(["crouched", "prone", "fall", "hop", "mantle", "melee", "suppression", "lastHit", "recentDamage", "protectedUntil"] as const),
  ...(["loadout", "pendingLoadout", "weapon", "weaponId", "equippedSlot", "inventory", "ammo", "reserve", "reloadAt"] as const),
  ...(["nextShot", "grenades", "smokes", "barrel", "path", "sidecar"] as const),
];
export function changePlaces(g: Game, m: MissionState) {
  const own = g.players[g.humanPlayerIds.find((id) => g.players[id])!],
    other = g.players[m.partner ?? -1];
  if (own && other) swap(g, m, own, other);
}
function swap(g: Game, m: MissionState, own: Soldier, other: Soldier) {
  const a = own as unknown as Record<string, unknown>,
    b = other as unknown as Record<string, unknown>;
  for (const k of hands) [a[k], b[k]] = [b[k], a[k]];
  if (m.tally.pilot !== undefined) m.tally.pilot = m.tally.pilot === own.id ? other.id : own.id;
  for (const b of g.sidecars.list)
    for (const s of seatNames) if (b.seats[s] === own.id || b.seats[s] === other.id) b.seats[s] = b.seats[s] === own.id ? other.id : own.id;
  [m.pace.hp[own.id], m.pace.hp[other.id]] = [m.pace.hp[other.id], m.pace.hp[own.id]];
  m.rising = {};
  for (const q of enemies(g)) if (q.target === own.id || q.target === other.id) q.target = own.aloft ? other.id : own.id;
}
// Asked for by the key; the change waits for the end of the tick, when everyone has moved.
function asks(g: Game, m: MissionState, p: Soldier, c: Command) {
  if (m.partner === undefined || p.id === m.partner || m.result || !c.equip || g.tick < (m.tally.tradedAt ?? 0)) return;
  // On foot 1 takes the rifle first, where he has it to take.
  if (p.aloft ? c.equip === "sidearm" : c.equip === "primary" && (p.equippedSlot !== "sidearm" || !!p.burdened)) {
    m.tally.trade = 1;
    c.equip = undefined;
  }
}

// Over they go; the others make for the far side of the village, to draw the enemy's eye.
function whistle(g: Game, m: MissionState) {
  m.eye!.way = "round";
  m.eye!.since = g.tick;
  m.orders = "Reach the crashed plane and cut the pilot free";
  open(g, m, "wreck");
  g.emit({ type: "mission", phase: "eye", news: "whistle" });
  for (const o of others) {
    const p = g.players.find((q) => m.roles[q.id]?.kind === "post" && q.team === plan.team && dist(q, o.at) < 2.5);
    if (p) m.roles[p.id] = { kind: "post", at: { ...on(g.map, o.to), yaw: Math.PI / 2 } };
  }
}

// The scripted man's own head, one for each battle.
const brains = new WeakMap<Game, ReturnType<typeof missionPlayers>>();
const observes = missionObserver();
// What a scripted man does on foot, as the partner of a player alone or as a player with nobody at the keys.
function runs(g: Game, m: MissionState, p: Soldier): Command {
  if (m.stage === "in") return { ...idle(), yaw: Math.PI / 2 };
  const rides = riderCommand(g, m, p);
  if (rides) return rides;
  let brain = brains.get(g);
  if (!brain) brains.set(g, (brain = missionPlayers()));
  const c = brain(g, p);
  if (p.downed) return c;
  const up = afoot(g).filter(standing),
    first = (at: Soldier | MissionGoal) => [...up].sort((a, b) => apart(a, at) - apart(b, at))[0] === p;
  // A friend down beside him comes before everything, for whoever is nearest.
  const fallen = afoot(g).find((q) => q.downed && q.hp > 0 && apart(q, p) < eyeRules.helps && first(q));
  if (fallen && m.tally.pilot !== p.id) {
    const far = dist(fallen, p),
      by = far < 1.4;
    c.x = by ? 0 : (fallen.x - p.x) / far;
    c.z = by ? 0 : (fallen.z - p.z) / far;
    c.interact = by;
    c.fire = c.aim = c.prone = false;
    return c;
  }
  // One works and the rest stand off and keep the enemy from him; alone he leaves anyone not on top of him to
  // the gun overhead.
  const job = m.goals.find((q) => q.open && !q.done && !q.place);
  const guards = up.length > 1 && !!job && !first(job);
  if (guards && dist(job, p) < eyeRules.guards) c.x = c.z = 0;
  const close = enemies(g).some((q) => q.hp > 0 && dist(q, p) < (up.length > 1 ? eyeRules.minds / 2 : eyeRules.minds));
  if (!guards && !close && goalInReach(g, p)) {
    c.x = c.z = 0;
    c.fire = c.aim = c.sprint = false;
    c.interact = c.crouch = true;
  }
  // Badly hit, he goes to ground till the gun overhead has seen to it, but not for ever.
  const low = `low${p.id}`;
  if (p.hp < 40 && !m.tally[low]) m.tally[low] = g.tick;
  if (p.hp > 85) m.tally[low] = 0;
  if (m.tally[low] && g.tick - m.tally[low] < eyeRules.lies && !c.interact) {
    c.x = c.z = 0;
    c.sprint = false;
    c.prone = m.tally.pilot !== p.id;
    c.crouch = true;
  }
  return c;
}

// Where a squad that failed late starts again: at the church with the first pilot in it.
function atChurch(g: Game, m: MissionState) {
  whistle(g, m);
  for (const p of enemies(g)) sendAway(p);
  afoot(g).forEach((p, i) => {
    placeAt(g, p, { ...on(g.map, { x: church.x + 1.5 * (i - 1), z: church.z + 3 }), yaw: Math.PI / 2 });
    p.protectedUntil = g.tick + 90;
  });
  // The ways over the field are found now, not at somebody's first step.
  pathfind(church, marchOf(m).from, g.map);
  firstIn(g, m);
}

export const eyeInTheSky: MissionScript = {
  plan,
  steps: [
    { id: "church", label: "the church", set: atChurch },
    {
      id: "attack",
      label: "the big attack",
      set(g, m) {
        atChurch(g, m);
        for (const p of enemies(g)) sendAway(p);
        layWays(g);
        m.tally.freed = 1;
        m.tally.saved = 2;
        attack(g, m);
      },
    },
  ],
  // The car that takes them home (src/missions/eye/car.ts).
  field: (map) => ({
    ...map,
    // Without the howitzer of the big battle (src/squad-job.ts).
    siegeGuns: map.siegeGuns?.slice(0, 1),
    boxes: map.boxes.filter((b) => !cleared.includes(b.id!) && !b.id?.startsWith("siege-gun-1-")),
    motorcycles: [{ team: "blue", ...roadIn[0], yaw: Math.PI / 2 }],
  }),
  mark(m, q, p) {
    // By the road, not over the roofs.
    if (q.id !== "home") return undefined;
    const bend = roadHome[8];
    return p.z < bend.z - 9 && p.x > -9 ? { ...bend, y: p.y } : undefined;
  },
  begin(g, m) {
    m.stage = "in";
    const w = wreckOf(m),
      again = !!m.attempt;
    m.goals = [
      {
        id: "pilot",
        label: "Pilot",
        verb: "CUT HIM FREE",
        mark: "FETCH",
        said: "HE IS OUT · CARRY HIM TO THE CHURCH",
        ...on(g.map, w.stuck),
        reach: 2.6,
        ticks: eyeRules.cutTicks,
        progress: 0,
        open: true,
        done: false,
      },
      {
        id: "church",
        label: "Church",
        verb: "",
        mark: "BRING HIM HERE",
        ...on(g.map, church),
        reach: 3,
        ticks: 1,
        progress: 0,
        open: false,
        done: false,
        place: true,
      },
      {
        id: "captive",
        label: "Second pilot",
        verb: "CUT HIS ROPE",
        mark: "STOP THEM",
        said: "HE CAN WALK · TAKE HIM TO THE CHURCH",
        ...on(g.map, marchOf(m).from),
        reach: 2.6,
        ticks: eyeRules.captive.ropeTicks,
        progress: 0,
        open: false,
        done: false,
        place: true,
      },
      {
        id: "home",
        label: "Railhead",
        verb: "",
        mark: "DRIVE HERE",
        ...on(g.map, railhead),
        reach: 3,
        ticks: 1,
        progress: 0,
        open: false,
        done: false,
        place: true,
      },
    ] satisfies MissionGoal[];
    for (const p of players(g)) p.y = groundHeight(p.x, p.z, g.map);
    m.orders = "Two pilots are down. Wait for the whistle";
    m.tally.whistle = 30 * (again ? eyeRules.opening.again : eyeRules.opening.seconds);
    Object.assign(m.tally, { plane: 100, bombs: eyeRules.bombs, bombAt: 0 });
    m.tally.next = m.tally.whistle + 22 * 30;
    m.tally.flakAt = m.tally.whistle + 14 * 30;
    m.fog = { over: eyeRules.host.lifts };
    holdCar(g);
    parkTanks(g);
    m.eye = newEye({ x: -14, z: -13 });
    m.planes = [
      newPlane(m.eye, g.map, again),
      {
        id: 3,
        side: "wreck",
        kind: "brisfit",
        x: w.x,
        y: groundHeight(w.x, w.z, g.map) + 0.75,
        z: w.z,
        yaw: w.yaw,
        pitch: w.pitch,
        roll: w.roll,
        vx: 0,
        vy: 0,
        vz: 0,
        turn: 0,
        at: 0,
      },
    ];
    seat(g, m);
    m.winds += onDifficulty(g, afoot(g).length < 2 ? eyeRules.alone : eyeRules.together);
    layPilot(g, m, goal(m, "pilot"));
    for (const at of watchOf(g.map, m, forFoot(g, eyeRules.watch))) bringOn(g, m, at, { kind: "post", at });
    // The rest of our trench stands to with them.
    for (const { at } of others) {
      const p = extras(g).find((q) => q.away && q.id !== m.tally.casualty);
      if (!p) break;
      const post = { ...on(g.map, at), yaw: Math.PI / 2 };
      placeAt(g, p, post);
      m.roles[p.id] = { kind: "post", at: post };
    }
  },
  tick(g, m) {
    if (!m.result) seat(g, m);
    if (m.tally.trade) {
      delete m.tally.trade;
      m.tally.tradedAt = g.tick + 20;
      changePlaces(g, m);
    }
    const own = fly(g, m);
    if (m.result) {
      const b = carOf(g);
      if (b) {
        car(g, m);
        if (m.result === "won") flyPast(g, m, b);
      }
      return;
    }
    m.clock ??= "FUEL";
    m.deadline ??= g.tick + onDifficulty(g, eyeRules.fuelSeconds) * 30;
    recover(g);
    if (m.stage === "in") {
      if (g.tick >= m.tally.whistle) whistle(g, m);
      return;
    }
    flak(g, m, own);
    host(g, m);
    if (m.tally.host === undefined) wave(g, m);
    else hold(g, m);
    if (m.stage === "captive") readyHost(g, m);
    if (m.tally.carAt !== undefined && !m.result) car(g, m);
    if (m.result) return;
    const cut = goal(m, "pilot");
    if (m.stage === "wreck" && !m.tally.patrol && cut.progress > cut.ticks * eyeRules.patrolAt) {
      m.tally.patrol = 1;
      g.emit({ type: "mission", phase: "eye", news: "patrol" });
      send(g, m, forFoot(g, eyeRules.patrol), 99);
    }
    const gunner = observer(g);
    for (const e of [...g.earlier, ...g.events])
      if (e.type === "grenadeExplosion" && gunner && e.actor === gunner.id) {
        bombTanks(g, m, e.at);
        const man = m.stage === "captive" ? g.players[m.tally.captive] : undefined;
        if (man && Math.hypot(man.x - e.at.x, man.z - e.at.z) < eyeRules.captive.bomb)
          return finish(g, m, "failed", "Our own bomb killed the pilot");
        for (const p of afoot(g)) {
          const d = Math.hypot(p.x - e.at.x, p.z - e.at.z);
          if (p.hp > 0 && d < eyeRules.ownReach)
            g.damage(p, eyeRules.ownHurt * (1 - d / eyeRules.ownReach) + 8, -1, null, {
              kind: "grenade",
              weapon: "Our own bomb",
              from: e.at,
            });
        }
      }
    const bearer = carrier(g, m);
    if (bearer) {
      const t = m.tally,
        last = { x: t.atX ?? bearer.x, z: t.atZ ?? bearer.z };
      // Lost, gone, or back beside a friend as another man: the airman stays where he last had him.
      if (bearer.hp <= 0 || bearer.away || dist(bearer, last) > 3) dropPilot(g, m, on(g.map, last));
      else if (standing(bearer) && dist(bearer, goal(m, "church")) < eyeRules.home) return firstIn(g, m);
      else {
        t.atX = bearer.x;
        t.atZ = bearer.z;
        sling(g.players[t.casualty], bearer);
      }
    }
    if (m.stage === "captive") captive(g, m);
    if (m.result) return;
    if (m.tally.plane <= 0 && m.eye!.lost >= onDifficulty(g, eyeRules.drivenOff)) finish(g, m, "failed", "Your plane was shot down");
    else if (m.stage !== "host" && g.tick >= m.deadline) finish(g, m, "failed", "The plane ran out of fuel");
    else if (!afoot(g).some((p) => standing(p) || canStandAgain(g, p))) finish(g, m, "failed", "Nobody is left to carry them");
  },
  done(g, m, q, by) {
    if (q.id === "captive") {
      m.tally.freed = 1;
      Object.assign(goal(m, "church"), { open: true, mark: "BRING HIM HERE" });
      q.open = false;
      m.orders = "Bring him to the church. He runs behind you";
      // Whoever is left of his guards wants him back.
      for (const p of enemies(g)) if (m.roles[p.id]?.kind === "guard") m.roles[p.id] = { kind: "hunt" };
      return;
    }
    if (q.id !== "pilot") return;
    m.tally.pilot = by.id;
    by.burdened = true;
    goal(m, "church").open = true;
    m.orders = "Carry him to the ruined church";
    // Taken up again after a fall: nothing new.
    if (m.stage === "carry") return;
    hearten(g);
    open(g, m, "carry");
  },
  carry(g, m, p, c) {
    asks(g, m, p, c);
    // Nobody drives off without them.
    if (p.sidecar !== undefined && waits(m)) c.drive = undefined;
    if (!p.aloft) {
      // With a man on his back (Soldier.burdened) he has no hands for a rifle.
      if (m.tally.pilot === p.id && !p.downed) {
        if (p.equippedSlot !== "sidearm") c.equip = "sidearm";
        else c.equip = undefined;
      }
      return false;
    }
    rideGun(g, m, p, c);
    return true;
  },
  play(g, m, p): Command | undefined {
    if (p.id === m.partner) return p.aloft ? observes(g, p) : runs(g, m, p);
    if (p.id === m.tally.mate) {
      const b = carOf(g);
      return b && p.sidecar === b.id && b.seats.driver === p.id ? driveCommand(g, m, b) : undefined;
    }
    if (m.tally.host !== undefined && (p.id === m.tally.captive || p.id === m.tally.first)) return airmanCommand(g, m, p);
    if (p.id === m.tally.captive) return captiveCommand(g, m, p);
    if (p.id === m.tally.casualty || p.id === m.tally.first) return { ...idle(), yaw: p.yaw, prone: true };
    const role = m.roles[p.id],
      own = ours(m);
    if (role?.kind === "host") return hostCommand(g, p, role.lane, role.place);
    if (role?.kind === "guard") return guardCommand(g, m, p, role.place);
    if (role?.kind !== "flak" || !own) return undefined;
    // Anyone who gets close on foot matters more than the aeroplane.
    if (afoot(g).some((q) => standing(q) && apart(q, p) < 16)) return undefined;
    p.target = -1;
    p.mode = "Firing at the aeroplane";
    return {
      ...idle(),
      yaw: turnToward(p.yaw, Math.atan2(own.x - p.x, p.z - own.z), 0.07),
      pitch: Math.min(1, Math.atan2(own.y - p.y, dist(own, p))),
      aim: true,
      crouch: true,
    };
  },
  bySelf: (g, m, p) => (p.aloft ? observes(g, p) : runs(g, m, p)),
  view: {
    gun: (g, p, look) => {
      const m = g.mission!,
        own = m.planes?.find((q) => q.side === "ours"),
        car = m.stage === "home" ? carOf(g) : undefined;
      if (!own || !m.eye) return undefined;
      const riding = car && { x: car.x, z: car.z, vx: Math.sin(car.yaw) * car.speed, vz: -Math.cos(car.yaw) * car.speed };
      return gunHolds(g.map, m.eye, own, p, look, g.tick / 30, riding);
    },
    chip: (g) => {
      const m = g.mission!;
      if (m.tally.taking > 30) return { text: "THEY ARE IN THE CHURCH", urgent: true };
      if (m.tally.host !== undefined && m.stage !== "home" && tanksComing(g, m).length)
        return { text: g.localPlayer.aloft ? "BOMB THE TANK" : "TANK COMING", urgent: true };
      if (m.stage !== "captive" || m.tally.freed) return undefined;
      const far = Math.round(toTheirTrench(g, m));
      return { text: `${far} M TO THEIR TRENCH`, urgent: far < 25 };
    },
  },
};
