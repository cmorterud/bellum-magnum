// What is still up in the Dawn Patrol, read from its state: for the mission and for the screen.
import { railAt } from "../../flight/land";
import type { AirState, MissionState } from "../types";

export const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
export const ours = (m: MissionState) => m.planes!.find((p) => p.side === "ours")!;
export const foes = (m: Pick<MissionState, "planes">) => (m.planes ?? []).filter((p) => p.side === "theirs" && p.down === undefined);
/** The rest of the squadron still flying; the lowest number leads. */
export const mates = (m: Pick<MissionState, "planes">) => (m.planes ?? []).filter((p) => p.side === "friends" && p.down === undefined);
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
