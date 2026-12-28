// The other job of the Dawn Patrol in place of the train: an enemy airfield at
// first light, with a whole flight of scouts lined up on the grass beside their
// petrol. Once they know they are being raided the scouts take off one after
// another, and every one that gets away is in the big dogfight later. One that
// burned on the ground is not.
import { foeField, landHeight, parkedAt, petrol } from "../../flight/land";
import type { V3 } from "../../engine/vec";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { AirState, MissionState, Plane } from "../types";
import { advance, burst, flat, flying, newPlane, news } from "./planes";
import { patrolRules as R } from "./rules";
import { flyingCrews, foes } from "./state";

export const lineUp = (g: Game, n: number): Pick<AirState, "parked" | "petrol"> => ({
  parked: Array.from({ length: n }, () => onDifficulty(g, R.field.hp)),
  petrol: R.field.petrol,
});
/** A round or a bomb on one of them: they burn well. */
function hitParked(g: Game, m: MissionState, i: number, amount: number) {
  const { parked } = m.air!;
  if (!(parked[i] > 0) || amount <= 0) return;
  parked[i] = Math.max(0, parked[i] - amount);
  if (parked[i]) return;
  m.tally.burned = (m.tally.burned ?? 0) + 1;
  burst(g, "crash", parkedAt(i));
}
function hitPetrol(g: Game, m: MissionState, amount: number) {
  const a = m.air!;
  if (!(a.petrol > 0)) return;
  a.petrol = Math.max(0, a.petrol - amount);
  if (a.petrol) return;
  burst(g, "petrol", petrol);
  news(g, "petrol");
  a.parked.forEach((_, i) => hitParked(g, m, i, 160 * (1 - flat(parkedAt(i), petrol) / R.field.blaze)));
}
/** What a bomb does there. */
export function bombField(g: Game, m: MissionState, b: V3) {
  const a = m.air!;
  if (a.raid !== "field") return;
  a.parked.forEach((_, i) =>
    hitParked(g, m, i, 110 * (1 - flat(parkedAt(i), b) / R.bombReach) + 10 * Number(flat(parkedAt(i), b) < R.bombReach)),
  );
  if (flat(petrol, b) < R.bombReach) hitPetrol(g, m, R.field.petrol);
  if (flat(foeField, b) < foeField.radius) m.tally.alarm ??= g.tick;
}
/** Whether a round that has come down to the ground met something standing there. */
export function shotField(g: Game, m: MissionState, s: V3) {
  const a = m.air!;
  if (a.raid !== "field" || flat(foeField, s) > foeField.radius) return false;
  const i = a.parked.findIndex((hp, k) => hp > 0 && flat(parkedAt(k), s) < 4);
  if (i >= 0) hitParked(g, m, i, R.field.round);
  else if (flat(petrol, s) < 6) hitPetrol(g, m, R.field.round);
  else return false;
  m.tally.alarm ??= g.tick;
  return true;
}
/** One that stands there still, nearest to a place: what to go for. */
export function fieldMark(a: AirState, from: { x: number; z: number }) {
  if (a.raid !== "field") return undefined;
  return a.parked.flatMap((hp, i) => (hp > 0 ? [parkedAt(i)] : [])).sort((p, q) => flat(p, from) - flat(q, from))[0];
}
export const parkedLeft = (a: AirState) => a.parked.filter((hp) => hp > 0).length;
/** The raid, a tick at a time; true once none is left on the ground. */
export function runField(g: Game, m: MissionState) {
  const a = m.air!,
    t = m.tally,
    up = flyingCrews(m);
  if (!t.alarm) {
    // They hear them coming.
    if (!up.some(({ own }) => flat(own, foeField) < R.field.heard)) return false;
    t.alarm = g.tick;
  }
  if (!t.scrambled) {
    t.scrambled = g.tick + R.field.wakes;
    news(g, "scramble");
  }
  const next = a.parked.findIndex((hp) => hp > 0);
  if (next >= 0 && g.tick >= t.scrambled) {
    t.scrambled = g.tick + Math.round(onDifficulty(g, R.field.scramble) / (a.crews.length > 1 ? 1.2 : 1));
    const id = ++t.planes,
      p = newPlane(id, "theirs", "albatros", parkedAt(next), onDifficulty(g, R.meleeHp), g.tick);
    a.parked[next] = -1;
    t.away = (t.away ?? 0) + 1;
    t[`rolls${id}`] = 1;
    t[`speed${id}`] = 0;
    m.planes!.push(p);
  }
  if (next >= 0 || foes(m).some((p) => t[`rolls${p.id}`])) return false;
  if ((t.burned ?? 0) * 2 >= a.parked.length) t.field = t.away ? 1 : 2;
  return true;
}
/** One of them on his way over the grass and up, with no eyes for anything else. */
export function takeOff(m: MissionState, p: Plane, tick: number) {
  const s = `speed${p.id}`,
    r = `rolls${p.id}`,
    f = flying(p, m.tally[s], 1, m.tally[r] === 1);
  advance(p, f, { yaw: -Math.PI / 2, pitch: f.speed > 26 ? 0.24 : 0 }, "albatros", tick);
  m.tally[s] = f.speed;
  if (!f.ground) m.tally[r] = 2;
  if (p.y > landHeight(p.x, p.z) + 40) {
    delete m.tally[r];
    m.tally[`rest${p.id}`] = tick + R.field.climbs;
  }
}
