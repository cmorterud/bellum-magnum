// What every shared board of times has in common: who posts, by a random id kept
// in his browser, and the page's way to read a board and post to it. The Worker
// keeps them (worker/leaderboard.ts). The name on a board comes from the
// player's name seed, written out by the Worker (boardName,
// src/soldier-name.ts): nobody types a name that anyone else reads.
import { saveKeys } from "./save-store";

export const leaderboardSize = 20;
export const playerPattern = /^[A-Za-z0-9_-]{16,64}$/;

export interface LeaderboardEntry {
  name: string;
  ticks: number;
  splits: number[];
  at: string;
}
export interface BoardReply {
  entries: LeaderboardEntry[];
  rank?: number;
  best?: number;
}
/** One board: where it is, and why a run can't go on it. */
export interface Board {
  path: string;
  problem: (run: unknown) => string | null;
}

/** The anonymous id that keeps one row per browser on a board. */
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

export class BoardClient<Run> {
  constructor(
    private readonly board: Board,
    private readonly base: string | undefined,
    private readonly fetcher: typeof fetch = (...a) => fetch(...a),
  ) {}
  get available() {
    return !!this.base;
  }
  private async ask(url: URL, init: RequestInit): Promise<BoardReply> {
    const response = await this.fetcher(url, init);
    if (!response.ok) throw Error((await response.text()) || `Leaderboard error ${response.status}`);
    return response.json();
  }
  private url(player?: string) {
    if (!this.base) throw Error("No leaderboard server");
    const url = new URL(this.board.path, this.base);
    if (player) url.searchParams.set("player", player);
    return url;
  }
  async top(player?: string): Promise<BoardReply> {
    return this.ask(this.url(player), { headers: { Accept: "application/json" } });
  }
  async submit(run: Run): Promise<BoardReply> {
    const url = this.url(),
      problem = this.board.problem(run);
    if (problem) throw Error(problem);
    return this.ask(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(run) });
  }
}
