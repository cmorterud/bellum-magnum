// The shared board of Last Trench: who has held out longest. The page and the
// Worker that keeps it (worker/leaderboard.ts) agree here on what can be true.
import { playerPattern, type Board } from "../board-client";
import { isNameSeed } from "../name-seed";
import { hordeRules } from "./plan";

/** Raise it when the rules change so much that old times can't be compared: the board begins again. */
export const hordeBoardRevision = "2027-01-02";
/** The most men on one side of a squad. */
const mostPlayers = 4;

export interface HordeRun {
  revision: string;
  player: string;
  nameSeed: number;
  /** How long he held out, from the first rush. */
  ticks: number;
  /** The rush that ended it, and how many players there were. */
  rush: number;
  players: number;
}

/** The shortest and the longest time in which a run can have ended in rush `n`. */
export function rushSpan(n: number): { from: number; to: number } {
  const { rush, rushMore, quiet, linger } = hordeRules,
    fought = (k: number) => k * rush + (rushMore * k * (k - 1)) / 2,
    before = n - 1;
  return {
    // The quiet after a rush is already told as the next one's.
    from: before ? fought(before) + (before - 1) * quiet : 0,
    to: fought(n) + n * (linger + quiet) + 60,
  };
}

/** Why a run can't go on the board, or null when it can. */
export function hordeRunProblem(s: unknown): string | null {
  if (!s || typeof s !== "object") return "Not a run";
  const { revision, player, nameSeed, ticks, rush, players } = s as Partial<HordeRun>;
  if (revision !== hordeBoardRevision) return "The battle has changed since this run";
  if (typeof player !== "string" || !playerPattern.test(player)) return "Missing player id";
  if (!isNameSeed(nameSeed)) return "Missing name";
  if (!Number.isInteger(players) || players! < 1 || players! > mostPlayers) return "That many can't play together";
  if (!Number.isInteger(rush) || rush! < 1 || rush! > 60) return "No such rush";
  const span = rushSpan(rush!);
  if (!Number.isInteger(ticks) || ticks! < Math.max(30, span.from) || ticks! > span.to) return "That time is outside the possible range";
  return null;
}

export const hordeBoard: Board = { path: `/leaderboard/last-trench/${hordeBoardRevision}`, problem: hordeRunProblem };
