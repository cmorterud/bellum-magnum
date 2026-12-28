// Where a party that fails aboard the airship starts again: on her back, the
// ride in behind them, or with the jobs done and her side torn open, on the
// bomb bay's edge of the hole with only the wheel still to take.
import type { Game } from "../simulation";
import { zeppelinLevels } from "../zeppelin-map";
import { tornBefore } from "./airship-crash";
import { carWent, ready, firstOrders } from "./airship-jobs";
import { enemies, placeAt, players, sendAway } from "./crew";
import { open, reached } from "./flow";
import type { MissionState, MissionStep, Post } from "./types";

const { keel } = zeppelinLevels;
/** By the catwalk through the bomb bay, facing the bow. */
const bay: Post[] = [
  { x: 9, y: keel, z: 0.5, yaw: Math.PI / 2 },
  { x: 7.6, y: keel, z: -0.6, yaw: Math.PI / 2 },
  { x: 6.2, y: keel, z: 0.5, yaw: Math.PI / 2 },
  { x: 4.8, y: keel, z: -0.6, yaw: Math.PI / 2 },
];
/** Long enough ago that whatever it did to her is over. */
const longAgo = 120 * 30;

function onBoard(g: Game, m: MissionState, at: readonly Post[]) {
  m.tally.ride = g.tick - longAgo;
  for (const p of players(g)) {
    p.aloft = undefined;
    placeAt(g, p, at[p.teamIndex % at.length]);
    p.protectedUntil = g.tick + 90;
  }
}

export const airshipSteps: MissionStep[] = [
  {
    id: "aboard",
    label: "the top of the airship",
    set(g, m) {
      onBoard(g, m, g.map.mission!.start);
      m.orders = firstOrders;
      open(g, m, "jobs");
      reached(g, m, "aboard");
    },
  },
  {
    id: "wheel",
    label: "the hole in the deck",
    set(g, m) {
      for (const p of enemies(g)) sendAway(p);
      onBoard(g, m, bay);
      const then = g.tick - longAgo;
      for (const q of m.goals)
        if (q.id !== "wheel") {
          q.done = true;
          if (q.id === "radio" || q.id === "gas") m.tally[q.id] = then;
        }
      Object.assign(m.tally, { racks1: then, racks2: then, leap: then });
      carWent(g, m, then);
      open(g, m, "jobs");
      ready(g, m);
      tornBefore(g, m, then);
      reached(g, m, "wheel");
    },
  },
];
