// The main jobs of Burn the Airship: a charge that tears an engine car off
// her side, the levers that let her own bombs go, and the wheel in the control
// car, that turns her into the next airship (the fight for it is in airship-wheel.ts). src/render/airship-jobs.ts draws
// what comes of them.
import { idle, type Command } from "../command";
import { shipsOwn } from "../airship-wreck";
import type { Box } from "../map";
import type { V3 } from "../engine/vec";
import type { Game } from "../simulation";
import type { Soldier } from "../sim-types";
import { undersideLevel } from "../zeppelin-underside";
import { wayTo } from "../stairways";
import { zeppelinLevels, zeppelinMap } from "../zeppelin-map";
import { blast, dropAway, kill } from "./airship-fire";
import type { Deal } from "./airship-deal";
import { atWheel, heldUp, inCar, rake, raking, troubleOver, turning, wheelOf, wheelRules, wheelTied } from "./airship-wheel";
import { isTask, taskDone, taskOrder, tasks, workTasks } from "./airship-tasks";
import { apart, bringOn, onDifficulty, players } from "./crew";
import { hearten } from "./flow";
import type { MissionGoal, MissionState, MissionView, Post } from "./types";

const { keel } = zeppelinLevels;
const toStern = -Math.PI / 2;

export const jobRules = {
  plantTicks: 3.5 * 30,
  // From the charge being set to the car going, and how far out over the side a man goes with it.
  fuseTicks: 9 * 30,
  out: 5,
  leverTicks: 2 * 30,
  // Tying the wheel over.
  lashTicks: 2.5 * 30,
  // Men in the control car when the party first comes for it.
  helm: { recruit: 1, regular: 1, veteran: 1 },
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
/** Whether he is out where the engine car takes him with it. */
const overSide = (c: LooseCar, p: V3) => p.z < -jobRules.out && p.y > keel - 1 && p.y < 3 && p.x > c.x0 - 0.3 && p.x < c.x1 + 0.3;
/** A job has been done with the hands: what follows from it. */
export function jobDone(g: Game, m: MissionState, q: MissionGoal) {
  if (q.id === "car") {
    q.until = g.tick + jobRules.fuseTicks;
    m.orders = "Get back inside before the engine car goes";
  } else if (q.id === "wheel") {
    // Once: they could let it be cut and tie it again for the sake of their breath.
    if (m.tally.act === undefined) hearten(g);
    wheelTied(g, m, q);
  } else if (q.urgent) {
    hearten(g);
    troubleOver(g, m);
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
export function ready(g: Game, m: MissionState) {
  const wheel = find(m, "wheel");
  if (wheel.open || !m.tally.lurch || !m.tally.leap || m.goals.some((q) => isTask(q.id) && !q.done)) return;
  wheel.open = true;
  // The men at the helm, brought on only now: nobody has had to look at them till then.
  for (const at of helm.slice(0, onDifficulty(g, jobRules.helm)))
    if (players(g).every((p) => apart(p, at) > 9)) bringOn(g, m, at, { kind: "post", at });
  m.orders = "Go down to the control car and take the wheel";
  g.emit({ type: "mission", phase: "stage", stage: "wheel" });
}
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

/** It went in the go before this one. */
export function carWent(g: Game, m: MissionState, then: number) {
  m.tally.lurch = then;
  dropAway(g, (id) => carOf(m).parts.test(id));
}

/** Once a tick until she burns. True on the tick the two airships meet. */
export function workJobs(g: Game, m: MissionState): boolean {
  const car = find(m, "car"),
    wheel = find(m, "wheel");
  if (car.until !== undefined && g.tick >= car.until) carGoes(g, m, car);
  workTasks(g, m);
  rake(g, m);
  if (wheel.done && !m.tally.hit) return turning(g, m, wheel);
  // Let go, she comes round again to her old course.
  if (m.tally.ram) m.tally.ram = Math.max(0, m.tally.ram - wheelRules.slack / 30);
  return false;
}
/** Nobody goes hunting for the players while the wheel is what matters. */
export const wheelTurning = (m: MissionState) => !!wheelOf(m)?.done;

/** The next step of the way to a job on another deck: everybody comes down on top of her, with every job below. */
export function wayToJob(q: MissionGoal, p: V3): (V3 & { up?: boolean }) | undefined {
  if (q.id === "wheel") {
    if (p.y < keel - 0.6) return undefined;
    if (p.y < 3) return { x: 41.4, y: keel, z: -1.1 };
  }
  // Up out of the control car: along the catwalk to the engine car's stair, or by the keel's.
  if (q.urgent && p.y < keel - 0.6) return q.z > 5 ? { x: 44.6, y: undersideLevel, z: 9.1 } : { x: 48, y: undersideLevel, z: -1.1 };
  // Down the hatch at the stern.
  if (q.id === "radio" && p.y > keel - 0.6 && p.y < 3) return { x: -41.4, y: keel, z: 1.1 };
  return wayTo(zeppelinMap, p, q).stair;
}

export const jobView: Pick<MissionView, "prompt"> = {
  prompt(g, p) {
    const m = g.mission!,
      wheel = wheelOf(m);
    if (p.hp <= 0 || p.downed) return undefined;
    if (find(m, "car").until !== undefined && overSide(carOf(m), p)) return "<small><b>GET BACK INSIDE</b></small>";
    if (raking(m, g.tick) && inCar(p) && !p.crouched && !p.prone) return "<small><b>GET DOWN</b></small>";
    if (wheel?.done && wheel.until !== undefined && atWheel(m, p) && !heldUp(m))
      return "<small>YOU HAVE THE WHEEL · SHE TURNS FASTER</small>";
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
