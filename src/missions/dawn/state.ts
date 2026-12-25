// What is still up in the Dawn Patrol, read from its state: for the mission and for the screen.
import type { AirState, MissionState } from "../types";

export const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
export const ours = (m: MissionState) => m.planes!.find((p) => p.side === "ours")!;
export const foes = (m: Pick<MissionState, "planes">) => (m.planes ?? []).filter((p) => p.side === "theirs" && p.down === undefined);
/** The rest of the squadron still flying; the lowest number leads. */
export const mates = (m: Pick<MissionState, "planes">) => (m.planes ?? []).filter((p) => p.side === "friends" && p.down === undefined);
export const balloonsUp = (a: AirState) => a.balloons.filter((b) => b.burnt === undefined);
export const wagonsLeft = (a: AirState) => a.train.filter((hp) => hp > 0).length;
