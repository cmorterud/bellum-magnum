import { expect, test } from "vitest";
import type * as pc from "playcanvas";
import { BattlePerformance } from "../battle-performance";
import { timeBatchRebuilds } from "./batch-timing";

test("a profile counts and times each batch made again, soldiers' apart from the world's", () => {
  let now = 0;
  const made: unknown[] = [],
    batcher = {
      getGroupById: (id: number) => ({ dynamic: id === 1 }),
      generate(groups?: number[]) {
        made.push(groups);
        now += 7;
      },
    } as unknown as pc.BatchManager;
  const performance = new BattlePerformance(() => now);
  timeBatchRebuilds(batcher, performance);
  batcher.generate([1]);
  expect(performance.summary().counters).toEqual({});
  performance.enabled = true;
  batcher.generate([1, 2]);
  batcher.generate([2]);
  expect(made).toEqual([[1], [1, 2], [2]]);
  const { counters, stages } = performance.summary();
  expect(counters).toEqual({ soldierBatchRebuilds: 1, worldBatchRebuilds: 1 });
  expect(stages.batchRebuild).toMatchObject({ count: 2, averageMs: 7 });
});
