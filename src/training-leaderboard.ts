// The shared Training Grounds leaderboard. The co-op Worker stores it
// (worker/leaderboard.ts); this module holds the rules both sides agree on,
// so the browser can refuse what the Worker would refuse before sending.
import { ticksPerSecond } from "./weapon-heat";
import { trainingStations } from "./training-map";
import { saveKeys } from "./save-store";

/** Bump when the course changes enough that old times stop being comparable. */
export const trainingCourseRevision = "2026-12-05";
export const leaderboardSize = 20;

export interface LeaderboardEntry {
  name: string;
  ticks: number;
  splits: number[];
  at: string;
}
export interface LeaderboardSubmission {
  revision: string;
  player: string;
  name: string;
  ticks: number;
  splits: number[];
}

const seconds = (s: number) => Math.round(s * ticksPerSecond);
// The quickest any trainee can physically clear each station's own drills,
// plus the road leg into it, with generous slack below a perfect run. Times
// under these come from an edited client, not a fast player.
export const stationFloorTicks: readonly number[] = trainingStations.map((s) =>
  seconds(
    (
      {
        movement: 12,
        weapons: 20,
        grenades: 6,
        bayonet: 6,
        artillery: 10,
        destruction: 12,
        gas: 15,
        tank: 15,
        squad: 6,
        finale: 15,
      } as Record<string, number>
    )[s.id] ?? 5,
  ),
);
export const courseFloorTicks = Math.max(
  seconds(180),
  stationFloorTicks.reduce((a, b) => a + b, 0),
);
export const courseCeilingTicks = seconds(2 * 60 * 60);

export const namePattern = /^[A-Za-z0-9][A-Za-z0-9 _.-]{1,14}[A-Za-z0-9._-]$/;
export const playerPattern = /^[A-Za-z0-9_-]{16,64}$/;

export function cleanName(name: string) {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 16);
}

/** Why a run can't go on the board, or null when it can. */
export function submissionProblem(s: unknown): string | null {
  if (!s || typeof s !== "object") return "Not a submission";
  const { revision, player, name, ticks, splits } = s as Partial<LeaderboardSubmission>;
  if (revision !== trainingCourseRevision) return "This course has changed since the run";
  if (typeof player !== "string" || !playerPattern.test(player)) return "Missing player id";
  if (typeof name !== "string" || cleanName(name) !== name || !namePattern.test(name))
    return "Names are 3 to 16 letters, digits, spaces, dots, dashes or underscores";
  if (!Number.isInteger(ticks) || ticks! < courseFloorTicks || ticks! > courseCeilingTicks)
    return "That time is outside the possible range";
  if (!Array.isArray(splits) || splits.length !== trainingStations.length || !splits.every(Number.isInteger))
    return "Every station needs a split";
  if (splits.at(-1) !== ticks) return "The splits don't add up to the time";
  let previous = 0;
  for (const [i, split] of splits.entries()) {
    if (split - previous < stationFloorTicks[i]) return `${trainingStations[i].name} was faster than possible`;
    previous = split;
  }
  return null;
}

/** The anonymous id that keeps one row per browser on the board. */
export function leaderboardPlayer(storage?: Pick<Storage, "getItem" | "setItem">) {
  const key = saveKeys.leaderboardPlayer;
  try {
    const saved = storage?.getItem(key);
    if (saved && playerPattern.test(saved)) return saved;
  } catch {
    /* Storage can be blocked. */
  }
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  const id = Array.from(bytes, (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b & 63]).join("");
  try {
    storage?.setItem(key, id);
  } catch {
    /* Storage can be blocked. */
  }
  return id;
}

export interface BoardReply {
  entries: LeaderboardEntry[];
  rank?: number;
  best?: number;
}

export class LeaderboardClient {
  constructor(
    private base: string | undefined,
    private fetcher: typeof fetch = (...a) => fetch(...a),
  ) {}
  get available() {
    return !!this.base;
  }
  private url(player?: string) {
    const url = new URL(`/leaderboard/training/${trainingCourseRevision}`, this.base);
    if (player) url.searchParams.set("player", player);
    return url;
  }
  async top(player?: string): Promise<BoardReply> {
    if (!this.base) throw Error("No leaderboard server");
    const response = await this.fetcher(this.url(player), { headers: { Accept: "application/json" } });
    if (!response.ok) throw Error((await response.text()) || `Leaderboard error ${response.status}`);
    return response.json();
  }
  async submit(entry: LeaderboardSubmission): Promise<BoardReply> {
    if (!this.base) throw Error("No leaderboard server");
    const problem = submissionProblem(entry);
    if (problem) throw Error(problem);
    const response = await this.fetcher(this.url(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    });
    if (!response.ok) throw Error((await response.text()) || `Leaderboard error ${response.status}`);
    return response.json();
  }
}
