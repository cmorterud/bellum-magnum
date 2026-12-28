// The ammunition train of the Dawn Patrol, running for a tunnel: two machine
// guns on the wagon at its tail, the wagons, and the engine at its head. What
// stands behind a wreck is cut off and rolls to a stop. If most of it gets into
// the tunnel there is one more, shorter train, and that is the last.
import { trainFrom, tunnelAt } from "../../flight/land";
import { toward } from "../../flight/model";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { AirState, MissionState } from "../types";
import { apart, burst, enemy, lead, news, shoot } from "./planes";
import { nearest } from "./foes";
import { carAt, flyingCrews, wagonsLeft } from "./state";
import { patrolRules as R } from "./rules";

const { length } = R.train;
/** A train at the south end of the line, under steam: its guns first, its engine last. */
export function makeUpTrain(g: Game, cars: number): Pick<AirState, "train" | "line"> {
  const hp = Array.from({ length: cars }, (_, i) =>
    onDifficulty(g, i === 0 ? R.train.gunHp : i === cars - 1 ? R.train.engineHp : R.train.wagonHp),
  );
  return {
    train: hp,
    line: { at: hp.map((_, i) => trainFrom - (cars - 1 - i) * length), speed: hp.map(() => R.train.speed) },
  };
}
/** A round or a bomb on one of its wagons. */
export function hitWagon(g: Game, m: MissionState, i: number, amount: number) {
  const a = m.air!;
  if (a.train[i] <= 0) return;
  // The driver knows now.
  m.tally.hurry = 1;
  a.train[i] = Math.max(0, a.train[i] - amount);
  if (a.train[i] > 0) return;
  const at = carAt(a, i);
  if (i === 0) {
    burst(g, "crash", at);
    news(g, "gunWagon");
    return;
  }
  burst(g, "wagon", at);
  // Shells go up, and what they do to the next wagon comes a moment later.
  if (i < a.train.length - 1) m.tally[`chain${i}`] = g.tick + 12 + Math.floor(g.random() * 14);
}
/** Its running and its guns, a tick at a time; true once there is no train left to go after. */
export function runTrain(g: Game, m: MissionState) {
  const a = m.air!,
    t = m.tally,
    { at, speed } = a.line,
    head = a.train.length - 1;
  for (let i = 0; i <= head; i++)
    if (t[`chain${i}`] && g.tick >= t[`chain${i}`]) {
      delete t[`chain${i}`];
      for (const j of [i - 1, i + 1]) if (j >= 0 && j <= head && a.train[j] > 0) hitWagon(g, m, j, onDifficulty(g, R.train.chain));
    }
  // The engine pulls what still hangs on it; the rest rolls out.
  let pulled = true;
  for (let i = head; i >= 0; i--) {
    if (a.train[i] === 0) pulled = false;
    const most = pulled ? (t.hurry ? onDifficulty(g, R.train.hurried) : R.train.speed) : 0,
      change = (pulled ? R.train.gathers : a.train[i] === 0 ? R.train.wreckStops : R.train.rollsOut) / 30;
    speed[i] = speed[i] < most ? Math.min(most, speed[i] + change) : Math.max(most, speed[i] - change);
    at[i] += speed[i] / 30;
    if (i < head && at[i] > at[i + 1] - length) {
      at[i] = at[i + 1] - length;
      speed[i] = Math.min(speed[i], speed[i + 1]);
    }
    if (a.train[i] > 0 && at[i] > tunnelAt + length / 2) {
      a.train[i] = -1;
      if (i > 0 && i < head) t.away = (t.away ?? 0) + 1;
    }
  }
  tailGuns(g, m);
  if (wagonsLeft(a) || Object.keys(t).some((key) => key.startsWith("chain"))) return false;
  // Most of it blown up will do.
  const got = (t.away ?? 0) * 2 < head - 1;
  if (got || t.second) {
    if (got) t.train = t.second ? 1 : 2;
    return true;
  }
  t.second = 1;
  delete t.away;
  delete t.hurry;
  Object.assign(a, makeUpTrain(g, R.train.second + (a.crews.length > 1 ? R.pair.second : 0)));
  for (const c of a.crews) c.bombs = R.bombs;
  news(g, "trainAway");
  return false;
}
/** The two guns at its tail: long bursts at whatever comes near, by turns. */
function tailGuns(g: Game, m: MissionState) {
  const a = m.air!,
    up = flyingCrews(m).filter(({ c }) => !c.ground);
  if (a.train[0] <= 0 || !up.length || g.tick % 3 || g.tick % 100 > 62) return;
  const q = carAt(a, 0),
    from = { x: q.x, y: q.y + 3.2, z: q.z },
    { own } = nearest(up, from);
  if (apart(from, own) > R.train.gunReach) return;
  shoot(g, from, toward(from, lead(from, { vx: 0, vy: 0, vz: 0 }, own)), 0.026, undefined, onDifficulty(g, R.train.gunRound), enemy);
}
