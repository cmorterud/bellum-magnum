// The fight for the wheel, Burn the Airship's longest: tied over, she comes
// round into the next airship while her crew try to cut it free. They come in
// rushes with quiet between, and twice something else goes wrong, a different
// pair in a different order every run: an engine stops, the rudder ropes jam,
// or the next airship's gunners find the control car. The first two hold her
// where she is until somebody leaves the wheel to see to it.
// src/render/airship-rake.ts draws the gunners' fire.
import type { V3 } from "../engine/vec";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { controlCar, undersideLevel } from "../zeppelin-underside";
import { zeppelinLevels } from "../zeppelin-map";
import { blast } from "./airship-fire";
import { shuffled, type Luck } from "./airship-deal";
import { apart, bringOn, enemies, onDifficulty, players, standing } from "./crew";
import type { MissionGoal, MissionState, Post } from "./types";

const { keel, gallery } = zeppelinLevels;
const toStern = -Math.PI / 2,
  toBow = Math.PI / 2;

export const wheelRules = {
  // How long the turn takes with the wheel only tied, in seconds, and how much quicker with a man at it.
  turn: 84,
  held: 1.4,
  holdReach: 1.7,
  // The crew need this long alone at the wheel to cut it free. She falls back this fast, in turns a second, while it is.
  cutTicks: 3 * 30,
  slack: 0.006,
  // How far round she is when each rush sets out, how many of a full rush it is, and whether they come both ways at once.
  rushes: [
    { at: 0.03, share: 0.5, both: false },
    { at: 0.2, share: 0.8, both: false },
    { at: 0.5, share: 0.8, both: true },
    { at: 0.8, share: 1.25, both: true },
  ],
  // Men in a full rush, and more for each player after the first; how far behind each other they come.
  rush: { recruit: 1.7, regular: 3, veteran: 4 },
  rushEach: { recruit: 0.4, regular: 0.6, veteran: 0.5 },
  apart: 1.1 * 30,
  // When something goes wrong.
  troubles: [0.33, 0.64],
  // While she is held up one man at a time comes for the wheel, this often.
  comes: { recruit: 17 * 30, regular: 10 * 30, veteran: 8 * 30 },
  engineTicks: 3 * 30,
  ropesTicks: 3 * 30,
  // The gunners' fire: a warning, then bursts, seconds; and what a round takes from a man standing up in the car.
  rake: { warn: 2.5, lasts: 15, every: 3, burst: 1.3, round: 6, gap: 4 },
};

/** What goes wrong, as MissionState.tally.trouble1 and trouble2 have it. */
export const troubles = ["engine", "ropes", "rake"] as const;
export type Trouble = (typeof troubles)[number];
const enginePlaces: Post[] = [
  { x: 34.5, y: keel, z: 9.1, yaw: 0 },
  { x: 25.5, y: keel, z: -9.1, yaw: Math.PI },
];
const ropePlaces: Post[] = [
  { x: 37.6, y: keel, z: 0.4, yaw: toBow },
  { x: 38.8, y: gallery, z: 0, yaw: toBow },
];
export const troublePlaces = [...enginePlaces, ...ropePlaces];
/** What this run has in store, once it is known which engine car goes. */
export function dealTroubles(m: MissionState, next: Luck) {
  const [first, second] = shuffled([0, 1, 2], next);
  Object.assign(m.tally, {
    trouble1: first,
    trouble2: second,
    // Not the engine that is to be blown off her.
    engineAt: m.tally.car === 1 ? 0 : Math.floor(next() * 2),
    ropesAt: Math.floor(next() * 2),
  });
}

export const wheelOf = (m: Pick<MissionState, "goals">) => m.goals.find((q) => q.id === "wheel");
/** Whether he has hold of the wheel. */
export const atWheel = (m: Pick<MissionState, "goals">, p: V3) => {
  const q = wheelOf(m);
  return !!q && Math.abs(p.y - q.y) < 1.2 && Math.hypot(p.x - q.x, p.z - q.z) < wheelRules.holdReach;
};
/** What holds her up just now. */
export const heldUp = (m: Pick<MissionState, "goals">) => m.goals.find((q) => q.urgent && !q.done);
/** Ticks until the two meet, as things stand. */
export const turnLeft = (m: MissionState, rate: number) => Math.ceil(((1 - (m.tally.ram ?? 0)) * wheelRules.turn * 30) / rate);

/** Whether the next airship's gunners are firing into the car. */
export function raking(m: Pick<MissionState, "tally"> | undefined, tick: number) {
  if (m?.tally.rake === undefined) return false;
  const { warn, lasts, every, burst } = wheelRules.rake,
    t = (tick - m.tally.rake) / 30 - warn;
  return t >= 0 && t < lasts && t % every < burst;
}
/** From the warning until the last burst. */
export const underRake = (m: Pick<MissionState, "tally">, tick: number) =>
  m.tally.rake !== undefined && tick - m.tally.rake < (wheelRules.rake.warn + wheelRules.rake.lasts) * 30;
export const inCar = (p: V3) => p.y < undersideLevel + 1.5 && p.x > controlCar.x0 && p.x < controlCar.x1 + 0.2;

const orders = {
  turning: "She's turning into the next airship. Keep them off the wheel",
  engine: "An engine has stopped. Start it, or she won't turn",
  ropes: "The rudder is jammed. Free the ropes, or she won't turn",
  rake: "The next airship is shooting at the control car. Stay low",
  cut: "They cut the wheel free. Tie it again",
};
/** What to do now. */
function order(g: Game, m: MissionState) {
  const up = heldUp(m);
  m.orders = up
    ? orders[up.id as "engine" | "ropes"]
    : !wheelOf(m)!.done
      ? orders.cut
      : underRake(m, g.tick)
        ? orders.rake
        : orders.turning;
}

/** It has been tied over, for the first time or again. */
export function wheelTied(g: Game, m: MissionState, q: MissionGoal) {
  m.tally.ram ??= 0;
  q.until = g.tick + turnLeft(m, 1);
  // What is behind them no longer matters: the strip has room for what goes wrong.
  if (m.tally.act === undefined) {
    m.goals = m.goals.filter((other) => other === q || other.id === "car" || other.id.startsWith("racks"));
    m.tally.act = 0;
  }
  order(g, m);
}
/** An engine runs again, or the ropes. */
export function troubleOver(g: Game, m: MissionState) {
  order(g, m);
}

function goesWrong(g: Game, m: MissionState, trouble: Trouble) {
  g.emit({ type: "mission", phase: "stage", stage: trouble });
  if (trouble === "rake") m.tally.rake = g.tick;
  else {
    const engine = trouble === "engine",
      at = engine ? enginePlaces[m.tally.engineAt] : ropePlaces[m.tally.ropesAt];
    m.goals.push({
      id: trouble,
      label: engine ? "Stopped engine" : "Rudder ropes",
      verb: engine ? "START THE ENGINE" : "FREE THE ROPES",
      mark: engine ? "ENGINE" : "ROPES",
      said: engine ? "ENGINE RUNNING · BACK TO THE WHEEL" : "RUDDER FREE · BACK TO THE WHEEL",
      x: at.x,
      y: at.y,
      z: at.z,
      reach: 1.8,
      ticks: engine ? wheelRules.engineTicks : wheelRules.ropesTicks,
      progress: 0,
      open: true,
      done: false,
      urgent: true,
    });
    m.tally.comes = g.tick + onDifficulty(g, wheelRules.comes) / 2;
    if (engine) blast(g, at.x, 1.4, at.z, 1.5);
    // Whoever did it is still there.
    if (players(g).every((p) => apart(p, at) > 9)) bringOn(g, m, at, { kind: "post", at });
  }
  order(g, m);
}

// Where the men who come for the wheel come from: down the keel's stair, and along the catwalk.
const comeFrom: Post[] = [
  { x: 51, y: keel, z: 1.6, yaw: toStern },
  { x: 14, y: undersideLevel, z: 0.85, yaw: toBow },
];
function sendOne(g: Game, m: MissionState, q: V3) {
  const party = players(g).filter(standing),
    clear = (at: Post) => party.every((p: Soldier) => apart(p, at) > 9),
    side = m.tally.side ?? 0;
  const from = [comeFrom[side], comeFrom[1 - side]].find(clear);
  if (from) bringOn(g, m, from, { kind: "pull", goal: { x: q.x, y: q.y, z: q.z } });
}

/** Once a tick while the wheel is tied. True on the tick the two airships meet. */
export function turning(g: Game, m: MissionState, q: MissionGoal): boolean {
  const R = wheelRules,
    party = players(g).filter(standing),
    hand = party.some((p) => atWheel(m, p)),
    rate = hand ? R.held : 1,
    before = m.tally.ram ?? 0;
  if (!heldUp(m)) m.tally.ram = Math.round((before + rate / (R.turn * 30)) * 1e5) / 1e5;
  const ram = m.tally.ram;
  q.until = g.tick + turnLeft(m, rate);
  if (ram >= 1) {
    q.until = q.pull = undefined;
    m.tally.hit = g.tick;
    return true;
  }
  const theirs = enemies(g).some((p) => standing(p) && atWheel(m, p));
  q.pull = theirs && !hand ? (q.pull ?? 0) + 1 : Math.max(0, (q.pull ?? 0) - 2);
  if (q.pull >= R.cutTicks) {
    q.done = false;
    q.progress = 0;
    q.until = q.pull = undefined;
    g.emit({ type: "mission", phase: "lost", goal: q.id, label: q.label });
    order(g, m);
    return false;
  }
  const wrong = m.tally.wrong ?? 0;
  if (wrong < R.troubles.length && ram >= R.troubles[wrong]) {
    m.tally.wrong = wrong + 1;
    goesWrong(g, m, troubles[wrong ? m.tally.trouble2 : m.tally.trouble1]);
  }
  const act = m.tally.act ?? 0,
    rush = R.rushes[act];
  if (rush && ram >= rush.at) {
    const full = onDifficulty(g, R.rush) + onDifficulty(g, R.rushEach) * (players(g).length - 1);
    m.tally.act = act + 1;
    m.tally.coming = (m.tally.coming ?? 0) + Math.max(1, Math.round(full * rush.share));
    m.tally.side = 1 - (m.tally.side ?? 0);
    m.tally.nextMan = g.tick;
    if (act === R.rushes.length - 1) g.emit({ type: "mission", phase: "stage", stage: "rush" });
  }
  if (m.tally.coming && g.tick >= m.tally.nextMan) {
    m.tally.coming--;
    m.tally.nextMan = g.tick + R.apart;
    sendOne(g, m, q);
    if (R.rushes[(m.tally.act ?? 1) - 1]?.both) m.tally.side = 1 - m.tally.side;
  }
  if (heldUp(m) && g.tick >= m.tally.comes) {
    m.tally.comes = g.tick + onDifficulty(g, R.comes);
    m.tally.side = 1 - (m.tally.side ?? 0);
    sendOne(g, m, q);
  }
  return false;
}

/** Whatever else goes on about the wheel, tied or not: the gunners' fire. */
export function rake(g: Game, m: MissionState) {
  if (m.tally.rake === undefined) return;
  if (!underRake(m, g.tick)) {
    delete m.tally.rake;
    order(g, m);
    return;
  }
  if (!raking(m, g.tick) || g.tick % wheelRules.rake.gap) return;
  // The car's sides cover a man who keeps his head down.
  for (const p of players(g))
    if (standing(p) && inCar(p) && !p.crouched && !p.prone)
      g.damage(p, wheelRules.rake.round, -1, null, { kind: "bullet", weapon: "The next airship", from: { x: 120, y: 4, z: -20 } });
}
