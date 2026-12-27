// What is still up in the Dawn Patrol, read from its state: for the mission and for the screen.
import { railAt } from "../../flight/land";
import type { AirState, FlightCrew, MissionState, Plane } from "../types";

type Sky = Pick<MissionState, "planes">;
export const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
/** The players' machines in the squadron: the first crew's, and the second's. */
export const crewPlanes = [1, 3];
/** The machine a crew flies; none while they have none left. */
export const planeOf = (m: Sky, c: Pick<FlightCrew, "id"> | undefined) =>
  c && (m.planes ?? []).find((p) => p.id === c.id && p.side === "ours");
/** The crew a soldier flies with. */
export const crewOf = (m: Pick<MissionState, "air"> | null | undefined, soldier: number) =>
  m?.air?.crews.find((c) => c.pilot === soldier || c.gunner === soldier);
/** Crews with a machine that still answers to them, each with it. */
export const flyingCrews = (m: MissionState): { c: FlightCrew; own: Plane }[] =>
  m.air!.crews.flatMap((c) => {
    const own = c.out || c.lostAt !== undefined ? undefined : planeOf(m, c);
    return own ? [{ c, own }] : [];
  });
/** The players' machine the others go by: the first still flying, or falling when none is. */
export const ours = (m: MissionState) => (flyingCrews(m)[0]?.own ?? m.planes!.find((p) => p.side === "ours"))!;
/** The machine a soldier sees out of: his own, or the other crew's while his has none. */
export function seenFrom(m: MissionState, soldier: number) {
  const c = crewOf(m, soldier),
    own = planeOf(m, c);
  if (c && own) return { c, own };
  const other = flyingCrews(m)[0] ?? m.air!.crews.map((q) => ({ c: q, own: planeOf(m, q)! })).find((q) => q.own);
  return other as typeof other | undefined;
}
export const foes = (m: Sky) => (m.planes ?? []).filter((p) => p.side === "theirs" && p.down === undefined);
/** The rest of the squadron still flying; the lowest number leads. */
export const mates = (m: Sky) => (m.planes ?? []).filter((p) => p.side === "friends" && p.down === undefined);
export const balloonsUp = (a: AirState) => a.balloons.filter((b) => b.burnt === undefined);
/** The wagons of shells between its guns and its engine that can still be blown up. */
export const wagonsLeft = (a: AirState) => a.train.filter((hp, i) => hp > 0 && i > 0 && i < a.train.length - 1).length;
/** Where one of the train's wagons is, and the way it stands; `late` is the part of a tick since. */
export const carAt = (a: AirState, i: number, late = 0) => railAt(a.line.at[i] + (a.line.speed[i] * late) / 30);
/** The wagon to go for: the guns at the tail while they shoot, then the middle of what is left. */
export function trainMark(a: AirState) {
  if (a.train[0] > 0) return 0;
  const left = a.train.flatMap((hp, i) => (hp > 0 && i < a.train.length - 1 ? [i] : []));
  return left.length ? left[left.length >> 1] : undefined;
}
