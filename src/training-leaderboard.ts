// The shared leaderboard of the Training Grounds' shoot house. The co-op Worker stores it
// (worker/leaderboard.ts); this module holds the rules both sides agree on,
// so the browser can refuse what the Worker would refuse before sending.
import { ticksPerSecond } from "./weapon-heat";
import { housePositions } from "./shoot-house-map";
import { isNameSeed } from "./name-seed";
import { BoardClient, playerPattern, type Board } from "./board-client";

export { leaderboardPlayer, leaderboardSize, type BoardReply } from "./board-client";

/** Bump when the course changes enough that old times stop being comparable. */
export const trainingCourseRevision = "2026-12-28";

export interface LeaderboardSubmission {
  revision: string;
  player: string;
  nameSeed: number;
  ticks: number;
  splits: number[];
}

const seconds = (s: number) => Math.round(s * ticksPerSecond);
// The quickest any man can physically get through each position at a sprint,
// with slack below a perfect run. Times under these come from an edited
// client, not a fast player.
const floors = [2.2, 1.6, 0.6, 1.2, 2.2, 1.6, 0.8, 1];
export const positionFloorTicks: readonly number[] = housePositions.map((_, i) => seconds(floors[i]));
export const courseFloorTicks = seconds(18);
export const courseCeilingTicks = seconds(60 * 60);

/** Why a run can't go on the board, or null when it can. */
export function submissionProblem(s: unknown): string | null {
  if (!s || typeof s !== "object") return "Not a submission";
  const { revision, player, nameSeed, ticks, splits } = s as Partial<LeaderboardSubmission>;
  if (revision !== trainingCourseRevision) return "This course has changed since the run";
  if (typeof player !== "string" || !playerPattern.test(player)) return "Missing player id";
  if (!isNameSeed(nameSeed)) return "Missing name";
  if (!Number.isInteger(ticks) || ticks! < courseFloorTicks || ticks! > courseCeilingTicks)
    return "That time is outside the possible range";
  if (!Array.isArray(splits) || splits.length !== housePositions.length || !splits.every(Number.isInteger))
    return "Every position needs a split";
  if (splits.at(-1) !== ticks) return "The splits don't add up to the time";
  let previous = 0;
  for (const [i, split] of splits.entries()) {
    if (split - previous < positionFloorTicks[i]) return `${housePositions[i].name} was faster than possible`;
    previous = split;
  }
  return null;
}

/** The shoot house's board. */
export const trainingBoard: Board = { path: `/leaderboard/training/${trainingCourseRevision}`, problem: submissionProblem };
export class LeaderboardClient extends BoardClient<LeaderboardSubmission> {
  constructor(base: string | undefined, fetcher?: typeof fetch) {
    super(trainingBoard, base, fetcher);
  }
}
