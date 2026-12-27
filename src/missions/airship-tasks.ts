// The lesser jobs of Burn the Airship, two of them in any one run
// (airship-deal.ts): her radio, a gas valve, the key an officer carries on his
// round, and her petrol, which burns in the keel and sends everyone round by
// another deck (galleryFire in src/airship-voyage.ts).
import type { Game } from "../simulation";
import { blast } from "./airship-fire";
import type { Deal, TaskId } from "./airship-deal";
import { bringOn } from "./crew";
import type { MissionGoal, MissionState, Post } from "./types";

export const taskRules = {
  radioTicks: 2.5 * 30,
  gasTicks: 3 * 30,
  fuelTicks: 2.5 * 30,
  keyTicks: 0.8 * 30,
  // From the petrol running to its catching.
  runs: 6 * 30,
  // With her radio gone, men are sent after the party this much less often.
  silence: 1.7,
  // How long the officer stands in one place.
  stands: 14 * 30,
};

type Words = Pick<MissionGoal, "label" | "verb" | "mark" | "said" | "ticks"> & Pick<Partial<MissionGoal>, "wait" | "reach">;
const words: Record<TaskId, Words & { order: string }> = {
  radio: {
    label: "Radio",
    verb: "SMASH THE RADIO",
    mark: "RADIO",
    said: "RADIO SMASHED · FEWER MEN WILL COME",
    ticks: taskRules.radioTicks,
    order: "smash the radio",
  },
  gas: {
    label: "Gas valve",
    verb: "OPEN THE VALVE",
    mark: "VALVE",
    said: "GAS OUT · SHE'S SINKING",
    ticks: taskRules.gasTicks,
    order: "open the gas valve",
  },
  // Nothing to hold while he is on his feet: he has to be shot first.
  key: {
    label: "Officer's key",
    verb: "TAKE THE KEY",
    mark: "OFFICER",
    said: "YOU HAVE THE KEY",
    ticks: taskRules.keyTicks,
    reach: -1,
    order: "take the officer's key",
  },
  fuel: {
    label: "Fuel tank",
    verb: "OPEN THE TAP",
    mark: "FUEL",
    wait: "GET AWAY",
    said: "PETROL RUNNING · GET AWAY",
    ticks: taskRules.fuelTicks,
    order: "burn the fuel",
  },
};
export const isTask = (id: string): id is TaskId => id in words;
export const taskOrder = (id: TaskId) => words[id].order;

export const tasks = (dealt: Deal): MissionGoal[] =>
  dealt.tasks.map(({ id, at }) => {
    const { order: _order, ...said } = words[id];
    return { id, reach: 1.7, progress: 0, open: true, done: false, ...said, x: at.x, y: at.y, z: at.z };
  });

const rounds = new WeakMap<MissionState, Post[]>();
/** The officer comes on with the watch. */
export function beginTasks(g: Game, m: MissionState, dealt: Deal) {
  if (!m.goals.some((q) => q.id === "key")) return;
  rounds.set(m, dealt.round);
  const man = bringOn(g, m, dealt.round[0], { kind: "post", at: dealt.round[0] });
  if (man) m.tally.officer = man.id;
}

/** One of them has been done with the hands. */
export function taskDone(g: Game, m: MissionState, q: MissionGoal) {
  m.tally[q.id] = g.tick;
  if (q.id === "radio") blast(g, q.x, q.y + 1.2, q.z - 0.9, 1.2);
  if (q.id === "fuel") {
    q.until = g.tick + taskRules.runs;
    m.tally.spill = Math.sign(q.x) * 18.2;
  }
}

/** Once a tick until the wheel is tied. */
export function workTasks(g: Game, m: MissionState) {
  const fuel = m.goals.find((q) => q.id === "fuel"),
    key = m.goals.find((q) => q.id === "key");
  if (fuel?.until !== undefined && g.tick >= fuel.until) {
    fuel.until = undefined;
    m.tally.blaze = g.tick;
    blast(g, m.tally.spill, 0.6, 0, 4);
  }
  if (!key || key.done || key.reach > 0) return;
  const man = g.players[m.tally.officer];
  if (man && man.hp > 0) {
    Object.assign(key, { x: man.x, y: man.y, z: man.z });
    const round = rounds.get(m),
      role = m.roles[man.id];
    if (round && role?.kind === "post" && man.target < 0 && g.tick % taskRules.stands === 0)
      role.at = round[(round.indexOf(role.at) + 1) % round.length];
    return;
  }
  // He is down: the key lies where he fell, or beside the fire if that has him.
  key.reach = 1.8;
  key.mark = "KEY";
  const { spill } = m.tally;
  if (m.tally.blaze && Math.abs(key.x - spill) < 4.5 && key.y < 2) Object.assign(key, { x: spill + (key.x < spill ? -5 : 5), z: 0 });
}
