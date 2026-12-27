// The main jobs of Burn the Airship: a charge that tears an engine car off
// her side, the levers that let her own bombs go, and the wheel in the control
// car, that turns her into the next airship. src/render/airship-jobs.ts draws
// what comes of them.
import { idle, type Command } from "../command";
import { shipsOwn } from "../airship-wreck";
import type { Box } from "../map";
import type { V3 } from "../engine/vec";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { undersideLevel } from "../zeppelin-underside";
import { zeppelinLevels } from "../zeppelin-map";
import { blast, dropAway, kill } from "./airship-fire";
import type { Deal } from "./airship-deal";
import { isTask, taskDone, taskOrder, tasks, workTasks } from "./airship-tasks";
import { apart, bringOn, enemies, onDifficulty, players, standing } from "./crew";
import { hearten } from "./flow";
import type { MissionGoal, MissionState, MissionView, Post } from "./types";

const { keel } = zeppelinLevels;
const toStern = -Math.PI / 2,
  toBow = Math.PI / 2;

export const jobRules = {
  plantTicks: 3.5 * 30,
  // From the charge being set to the car going, and how far out over the side a man goes with it.
  fuseTicks: 9 * 30,
  out: 5,
  leverTicks: 2 * 30,
  // Tying the wheel over; how long the turn takes then, in seconds, and how much quicker with a man at it.
  lashTicks: 2.5 * 30,
  turn: 60,
  held: 1.5,
  holdReach: 1.7,
  // The crew need this long alone at the wheel to cut it free. She falls back this fast, in turns a second, while it is.
  cutTicks: 3 * 30,
  slack: 0.008,
  // Men in the control car when the party first comes for it.
  helm: { recruit: 1, regular: 1, veteran: 1 },
  // How often one of them comes for the wheel, and how many at once: for one player, and for each more.
  comes: { recruit: 10 * 30, regular: 8 * 30, veteran: 6.5 * 30 },
  most: { recruit: 2, regular: 2, veteran: 3 },
  mostEach: 0.25,
};

const helm: Post[] = [
  { x: 54, y: undersideLevel, z: 1.2, yaw: toStern },
  { x: 52.2, y: undersideLevel, z: -1.4, yaw: toStern },
  { x: 49.6, y: undersideLevel, z: 1.2, yaw: toStern },
];

/** The two engine cars that can go, one in any run (airship-deal.ts): those with no stair to the catwalk, one at each station, both to port. */
export const looseCars = [
  { x0: -36.5, x1: -32.5, z0: -10.6, z1: -7.6, parts: /^zep-(car-floor-1|car-1-.*|gangway-1|rail-gangway-1-.*)$/ },
  { x0: 23.5, x1: 27.5, z0: -10.6, z1: -7.6, parts: /^zep-bow-(car-floor-0|car-0-.*|gangway-0|rail-gangway-0-.*)$/ },
] as const;
export type LooseCar = (typeof looseCars)[number];
/** The one this run is about. */
export const carOf = (m: Pick<MissionState, "tally">): LooseCar => looseCars[m.tally.car === 1 ? 1 : 0];
/** Her field, with those engine cars made of pieces that can fall away. */
export const loosenCars = (boxes: Box[]): Box[] =>
  boxes.map((b) => (looseCars.some((c) => c.parts.test(b.id ?? "")) ? { ...b, kind: "wood" as const, maxHp: shipsOwn } : b));

const goal = (id: string, label: string, at: V3, more: Partial<MissionGoal>): MissionGoal => ({
  id,
  label,
  verb: "",
  ...at,
  reach: 2,
  ticks: jobRules.leverTicks,
  progress: 0,
  open: true,
  done: false,
  ...more,
});
export const jobs = (dealt: Deal): MissionGoal[] => [
  goal(
    "car",
    "Engine car",
    { x: (looseCars[dealt.car].x0 + looseCars[dealt.car].x1) / 2, y: keel, z: -9.1 },
    { verb: "PLANT THE BOMB", mark: "BOMB", wait: "GET BACK INSIDE", said: "FUSE LIT · GET BACK INSIDE", ticks: jobRules.plantTicks },
  ),
  // One lever by each pair of doors, with the racks they empty behind them.
  goal("racks-1", "Bomb lever 1", { x: -2.6, y: keel, z: -3 }, { verb: "PULL THE LEVER", mark: "LEVER", said: "BOMBS AWAY" }),
  goal("racks-2", "Bomb lever 2", { x: 2.6, y: keel, z: 3 }, { verb: "PULL THE LEVER", mark: "LEVER", said: "BOMBS AWAY" }),
  ...tasks(dealt),
  goal(
    "wheel",
    "Control car",
    { x: 54.6, y: undersideLevel, z: 0 },
    { verb: "TIE THE WHEEL", mark: "WHEEL", said: "SHE'S TURNING · GUARD THE WHEEL", ticks: jobRules.lashTicks, open: false },
  ),
];
const find = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
export const wheelOf = (m: Pick<MissionState, "goals">) => m.goals.find((q) => q.id === "wheel");
/** Whether he is out where the engine car takes him with it. */
const overSide = (c: LooseCar, p: V3) => p.z < -jobRules.out && p.y > keel - 1 && p.y < 3 && p.x > c.x0 - 0.3 && p.x < c.x1 + 0.3;
/** Whether he has hold of the wheel. */
export const atWheel = (m: Pick<MissionState, "goals">, p: V3) => {
  const q = wheelOf(m);
  return !!q && Math.abs(p.y - q.y) < 1.2 && Math.hypot(p.x - q.x, p.z - q.z) < jobRules.holdReach;
};

/** A job has been done with the hands: what follows from it. */
export function jobDone(g: Game, m: MissionState, q: MissionGoal) {
  if (q.id === "car") {
    q.until = g.tick + jobRules.fuseTicks;
    m.orders = "Get back inside before the engine car goes";
  } else if (q.id === "wheel") {
    m.tally.ram ??= 0;
    m.tally.comes = g.tick + 4 * 30;
    hearten(g);
    q.until = g.tick + turnLeft(m, 1);
    m.orders = "She's turning into the next airship. Keep them off the wheel";
  } else if (isTask(q.id)) {
    taskDone(g, m, q);
    hearten(g);
    orders(m);
    ready(g, m);
  } else {
    m.tally[q.id === "racks-1" ? "racks1" : "racks2"] = g.tick;
    orders(m);
    // With the second rack gone she is tons lighter.
    if (m.tally.racks1 && m.tally.racks2) {
      m.tally.leap = g.tick;
      hearten(g);
      ready(g, m);
    }
  }
}
const orders = (m: MissionState) => {
  const left = [
    ...m.goals.flatMap((q) => (isTask(q.id) && !q.done ? [taskOrder(q.id)] : [])),
    ...(find(m, "car").done ? [] : ["blow off the engine car"]),
    ...(m.tally.racks1 && m.tally.racks2 ? [] : [m.tally.racks1 || m.tally.racks2 ? "pull the other bomb lever" : "drop her bombs"]),
  ];
  // The strip names every job; two are few enough to say.
  if (left.length > 2) m.orders = firstOrders;
  else if (left.length) m.orders = left.join(" and ").replace(/^./, (s) => s.toUpperCase());
};
export const firstOrders = "Do these jobs in any order. Then take the wheel";

/** All done: the wheel is next. */
function ready(g: Game, m: MissionState) {
  const wheel = find(m, "wheel");
  if (wheel.open || !m.tally.lurch || !m.tally.leap || m.goals.some((q) => isTask(q.id) && !q.done)) return;
  wheel.open = true;
  // The men at the helm, brought on only now: nobody has had to look at them till then.
  for (const at of helm.slice(0, onDifficulty(g, jobRules.helm)))
    if (players(g).every((p) => apart(p, at) > 9)) bringOn(g, m, at, { kind: "post", at });
  m.orders = "Go down to the control car and take the wheel";
  g.emit({ type: "mission", phase: "stage", stage: "wheel" });
}
const turnLeft = (m: MissionState, rate: number) => Math.ceil(((1 - (m.tally.ram ?? 0)) * jobRules.turn * 30) / rate);

function carGoes(g: Game, m: MissionState, q: MissionGoal) {
  q.until = undefined;
  const c = carOf(m);
  m.tally.lurch = g.tick;
  g.emit({ type: "mission", phase: "caught", goal: q.id, label: q.label });
  blast(g, (c.x0 + c.x1) / 2, 1.2, c.z1 + 0.6, 5);
  for (const p of g.players) if (p.hp > 0 && overSide(c, p)) kill(g, p, "fall", "The engine car");
  dropAway(g, (id) => c.parts.test(id));
  hearten(g);
  orders(m);
  ready(g, m);
}

// Where the men who come for the wheel come from: down the keel's stair, and along the catwalk.
const comeFrom: Post[] = [
  { x: 51, y: keel, z: 1.6, yaw: toStern },
  { x: 14, y: undersideLevel, z: 0.85, yaw: toBow },
];
function turning(g: Game, m: MissionState, q: MissionGoal): boolean {
  const party = players(g).filter(standing),
    hand = party.some((p) => atWheel(m, p)),
    rate = hand ? jobRules.held : 1;
  m.tally.ram = Math.round(((m.tally.ram ?? 0) + rate / (jobRules.turn * 30)) * 1e5) / 1e5;
  q.until = g.tick + turnLeft(m, rate);
  if (m.tally.ram >= 1) {
    q.until = q.pull = undefined;
    m.tally.hit = g.tick;
    return true;
  }
  const theirs = enemies(g).some((p) => standing(p) && atWheel(m, p));
  q.pull = theirs && !hand ? (q.pull ?? 0) + 1 : Math.max(0, (q.pull ?? 0) - 2);
  if (q.pull >= jobRules.cutTicks) {
    q.done = false;
    q.progress = 0;
    q.until = q.pull = undefined;
    g.emit({ type: "mission", phase: "lost", goal: q.id, label: q.label });
    m.orders = "They cut the wheel free. Tie it again";
    return false;
  }
  if (g.tick < (m.tally.comes ?? 0)) return false;
  m.tally.comes = g.tick + onDifficulty(g, jobRules.comes);
  const coming = enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "pull").length,
    most = Math.round(onDifficulty(g, jobRules.most) + jobRules.mostEach * (players(g).length - 1));
  // Nearly there, they have seen what is coming and nobody else sets out.
  if (coming >= most || m.tally.ram > 0.9) return false;
  m.tally.side = 1 - (m.tally.side ?? 0);
  const clear = (at: Post) => party.every((p) => apart(p, at) > 9);
  const from = [comeFrom[m.tally.side], comeFrom[1 - m.tally.side]].find(clear);
  if (from) bringOn(g, m, from, { kind: "pull", goal: { x: q.x, y: q.y, z: q.z } });
  return false;
}

/** Once a tick until she burns. True on the tick the two airships meet. */
export function workJobs(g: Game, m: MissionState): boolean {
  const car = find(m, "car"),
    wheel = find(m, "wheel");
  if (car.until !== undefined && g.tick >= car.until) carGoes(g, m, car);
  workTasks(g, m);
  if (wheel.done && !m.tally.hit) return turning(g, m, wheel);
  // Let go, she comes round again to her old course.
  if (m.tally.ram) m.tally.ram = Math.max(0, m.tally.ram - jobRules.slack / 30);
  return false;
}
/** Nobody goes hunting for the players while the wheel is what matters. */
export const wheelTurning = (m: MissionState) => !!wheelOf(m)?.done;

/** The next step of the way to a job on another deck. */
export function wayToJob(q: MissionGoal, p: V3): V3 | undefined {
  if (q.id === "wheel") {
    if (p.y < keel - 0.6) return undefined;
    if (p.y < 3) return { x: 41.4, y: keel, z: -1.1 };
  }
  // Down the hatch at the stern.
  if (q.id === "radio" && p.y > keel - 0.6 && p.y < 3) return { x: -41.4, y: keel, z: 1.1 };
  return undefined;
}

export const jobView: Pick<MissionView, "prompt"> = {
  prompt(g, p) {
    const m = g.mission!,
      wheel = wheelOf(m);
    if (p.hp <= 0 || p.downed) return undefined;
    if (find(m, "car").until !== undefined && overSide(carOf(m), p)) return "<small><b>GET BACK INSIDE</b></small>";
    if (wheel?.done && wheel.until !== undefined && atWheel(m, p)) return "<small>YOU HAVE THE WHEEL · SHE TURNS FASTER</small>";
    return undefined;
  },
};

/** What a player with nobody at the keys does about a job that wants more than going there. */
export function jobBySelf(g: Game, m: MissionState, p: Soldier): Command | undefined {
  if (find(m, "car").until === undefined || p.z > -3.6 || p.y > 3 || p.y < keel - 1) return undefined;
  const { x0, x1 } = carOf(m);
  if (p.x < x0 - 0.5 || p.x > x1 + 0.5) return undefined;
  const dx = Math.max(-1, Math.min(1, ((x0 + x1) / 2 - p.x) * 2));
  return { ...idle(), x: Math.abs(dx) > 0.4 ? dx : 0, z: Math.abs(dx) > 0.9 ? 0 : 1, yaw: Math.PI, sprint: true, firstPerson: true };
}
