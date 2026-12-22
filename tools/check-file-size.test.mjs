import assert from "node:assert/strict";
import { test } from "node:test";
import { sizeProblems } from "./check-file-size.mjs";

test("a new file may not pass the limit, nor a long one its own number", () => {
  const own = { "src/long.ts": 1500 };
  assert.deepEqual(sizeProblems({ "src/a.ts": 1000, "src/long.ts": 1500 }, own, 1000), []);
  assert.match(sizeProblems({ "src/a.ts": 1001, "src/long.ts": 1500 }, own, 1000)[0], /src\/a\.ts has 1001 lines/);
  assert.match(sizeProblems({ "src/long.ts": 1501 }, own, 1000)[0], /allowed 1500/);
});

test("a number follows a file that shrank, and leaves with one that is gone", () => {
  const own = { "src/long.ts": 1500 };
  assert.match(sizeProblems({ "src/long.ts": 1200 }, own, 1000)[0], /lower its number/);
  assert.match(sizeProblems({}, own, 1000)[0], /is gone/);
});
