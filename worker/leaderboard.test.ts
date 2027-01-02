import { DatabaseSync } from "node:sqlite";
import { expect, it, vi } from "vitest";
import type { BoardReply } from "../src/board-client";
import { hordeBoard, hordeBoardRevision, hordeRunProblem, rushSpan, type HordeRun } from "../src/horde/board";
import { boardName } from "../src/soldier-name";
import { leaderboardRequest, TrainingBoard } from "./leaderboard";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      readonly ctx: unknown,
      readonly env: unknown,
    ) {}
  },
}));

/** A Worker with its boards in memory, and how many objects it has opened. */
function worker() {
  const open = new Map<string, TrainingBoard>();
  const env = {
    TRAINING_BOARD: {
      getByName(name: string) {
        if (!open.has(name)) {
          const db = new DatabaseSync(":memory:");
          const exec = (query: string, ...values: (string | number | null)[]) => {
            const rows = db.prepare(query).all(...values);
            return { toArray: () => rows.map((row) => ({ ...row })), one: () => ({ ...rows[0] }) };
          };
          const storage = { sql: { exec }, getAlarm: async () => null, setAlarm: async () => {}, deleteAlarm: async () => {} };
          open.set(name, new TrainingBoard({ storage } as never, env as never));
        }
        return open.get(name)!;
      },
    },
  };
  const ask = async (path: string, run?: unknown, from = "1") =>
    (await leaderboardRequest(
      new Request(`https://x${path}`, {
        method: run ? "POST" : "GET",
        headers: { Origin: "http://127.0.0.1:5173", "CF-Connecting-IP": from },
        ...(run ? { body: JSON.stringify(run) } : {}),
      }),
      env as never,
    ))!;
  return { ask, open };
}
const run = (player: string, seconds: number, rush: number, players = 1): HordeRun => ({
  revision: hordeBoardRevision,
  player: player.padEnd(20, "x"),
  nameSeed: player.charCodeAt(0),
  ticks: seconds * 30,
  rush,
  players,
});

it("keeps the longest run of each player in Last Trench, the longest first", async () => {
  const { ask, open } = worker();
  expect(await (await ask(hordeBoard.path)).json()).toEqual({ entries: [] });
  await ask(hordeBoard.path, run("a", 130, 3));
  const second = (await (await ask(hordeBoard.path, run("b", 200, 3, 2))).json()) as BoardReply;
  expect(second.entries.map((e) => [e.name, e.ticks, e.splits])).toEqual([
    [boardName("b".charCodeAt(0)), 6000, [3, 2]],
    [boardName("a".charCodeAt(0)), 3900, [3, 1]],
  ]);
  expect(second).toMatchObject({ rank: 1, best: 6000 });
  // Straight after another he waits; a minute later a shorter run leaves his longest as it was.
  expect((await ask(hordeBoard.path, run("a", 140, 3))).status).toBe(429);
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 60_000);
  try {
    expect(await (await ask(hordeBoard.path, run("b", 150, 3))).json()).toMatchObject({ rank: 1, best: 6000 });
    expect(await (await ask(hordeBoard.path, run("a", 210, 3))).json()).toMatchObject({ rank: 1, best: 6300 });
  } finally {
    clock.mockRestore();
  }
  // A board of its own, and no others to be had.
  expect([...open.keys()]).toEqual([`last-trench ${hordeBoardRevision}`]);
  expect((await ask("/leaderboard/last-trench/2020-01-01")).status).toBe(404);
  expect((await ask("/leaderboard/toString")).status).toBe(404);
});

it("refuses a run that can't have been", async () => {
  const { ask } = worker();
  expect((await ask(hordeBoard.path, run("a", 3000, 3))).status).toBe(422);
  expect(hordeRunProblem(run("a", 130, 3))).toBeNull();
  for (const wrong of [
    run("a", 50, 3),
    run("a", 3000, 3),
    { ...run("a", 130, 3), players: 9 },
    { ...run("a", 130, 3), player: "x" },
    { ...run("a", 130, 3), nameSeed: "Pte Atkins" },
    { ...run("a", 130, 3), revision: "old" },
    null,
  ])
    expect(hordeRunProblem(wrong)).toBeTruthy();
  // One rush follows another: no gap between what two of them allow.
  for (let n = 1; n < 40; n++) expect(rushSpan(n + 1).from).toBeLessThan(rushSpan(n).to);
});
