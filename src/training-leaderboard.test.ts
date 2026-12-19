import { describe, it, expect } from "vitest";
import {
  LeaderboardClient,
  courseFloorTicks,
  leaderboardPlayer,
  stationFloorTicks,
  submissionProblem,
  trainingCourseRevision,
  type LeaderboardSubmission,
} from "./training-leaderboard";
import { trainingStations } from "./training-map";
import { onlineBoardHTML, trialResultHTML } from "./training-debrief";
import { trialMedals } from "./training-trial";

const run = (legSeconds = 60): LeaderboardSubmission => {
  const splits = trainingStations.map((_, i) => (i + 1) * legSeconds * 30);
  return { revision: trainingCourseRevision, player: "abcdefghijklmnopqrstuv", nameSeed: 4127, ticks: splits.at(-1)!, splits };
};

describe("training leaderboard rules", () => {
  it("accepts a plausible run and refuses impossible or malformed ones", () => {
    expect(submissionProblem(run())).toBeNull();
    expect(submissionProblem({ ...run(), revision: "2020-01-01" })).toMatch(/changed/);
    expect(submissionProblem({ ...run(), player: "x" })).toMatch(/player/);
    // The board writes the name from the seed; a typed name is no longer taken.
    for (const nameSeed of [undefined, -1, 1.5, 2 ** 31, "Pte Atkins"])
      expect(submissionProblem({ ...run(), nameSeed }), String(nameSeed)).toMatch(/Missing name/);
    expect(submissionProblem({ ...run(), ticks: run().ticks + 1 })).toMatch(/add up/);
    expect(submissionProblem({ ...run(), splits: run().splits.slice(1) })).toMatch(/split/);
    const fast = run(1);
    expect(submissionProblem(fast)).toMatch(/outside|faster/);
    // One station cleared impossibly quickly in an otherwise slow run.
    const cut = run();
    cut.splits[6] = cut.splits[5] + stationFloorTicks[6] - 1;
    expect(submissionProblem(cut)).toMatch(/Gas drill was faster than possible/);
    expect(submissionProblem({ ...run(), ticks: 3.5e5, splits: [...run().splits.slice(0, -1), 3.5e5] })).toMatch(/outside/);
    expect(courseFloorTicks).toBeLessThan(trialMedals[0].ticks / 2);
  });
  it("keeps one anonymous player id per browser", () => {
    const data = new Map<string, string>(),
      store = {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => {
          data.set(k, v);
        },
      };
    const id = leaderboardPlayer(store);
    expect(id).toMatch(/^[A-Za-z0-9_-]{18}$/);
    expect(leaderboardPlayer(store)).toBe(id);
  });
  it("talks to the Worker's revision path and refuses bad runs before sending", async () => {
    const calls: [string, RequestInit | undefined][] = [];
    const fetcher = (async (url: URL, init?: RequestInit) => {
      calls.push([String(url), init]);
      return Response.json({ entries: [], rank: 1, best: 1800 });
    }) as unknown as typeof fetch;
    const client = new LeaderboardClient("https://board.example", fetcher);
    await client.top("abcdefghijklmnopqrstuv");
    expect(calls[0][0]).toBe(`https://board.example/leaderboard/training/${trainingCourseRevision}?player=abcdefghijklmnopqrstuv`);
    await expect(client.submit({ ...run(), nameSeed: -1 })).rejects.toThrow(/Missing name/);
    expect(calls).toHaveLength(1);
    expect(await client.submit(run())).toMatchObject({ rank: 1 });
    expect(calls[1][1]?.method).toBe("POST");
    expect(new LeaderboardClient(undefined).available).toBe(false);
  });
  it("renders the medal, splits against the previous best and both boards", () => {
    const r = run(50),
      previous = run(55).splits;
    const html = trialResultHTML(
      { ticks: r.ticks, splits: r.splits },
      { times: [{ ticks: r.ticks, at: "2026-12-05T10:00:00Z" }], rank: 0, best: true, previousBest: 55 * 300 },
      previous,
      true,
      "Pte <b>",
    );
    expect(html).toContain("GOLD");
    expect(html).toContain("New best");
    expect(html).toContain("−5.0");
    expect(html).toContain('id="leaderboard-form"');
    expect(html).toContain("Pte &lt;b&gt;");
    expect(trialResultHTML({ ticks: r.ticks, splits: r.splits }, { times: [], best: false }, undefined, false)).not.toContain(
      "leaderboard-form",
    );
    expect(onlineBoardHTML({ entries: [] })).toContain("No times posted");
    expect(onlineBoardHTML({ entries: [{ name: "A<i>", ticks: 9000, splits: [], at: "" }], rank: 4, best: 9500 })).toMatch(
      /A&lt;i&gt;[\s\S]*#4 overall/,
    );
  });
});
