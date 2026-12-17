import assert from "node:assert/strict";
import test from "node:test";
import { blend, coverage, measured } from "./test-timings.mjs";

const root = "/repo";
const report = (...files) => ({
  testResults: files.map(([name, seconds]) => ({ name: `${root}/${name}`, startTime: 1000, endTime: 1000 + seconds * 1000 })),
});

test("reads seconds per repository-relative file from every shard report", () => {
  assert.deepEqual(measured([report(["src/a.test.ts", 2.5]), report(["src/coop/b.test.ts", 40])], root), {
    "src/a.test.ts": 2.5,
    "src/coop/b.test.ts": 40,
  });
});

test("finds files that ran in no shard or in two", () => {
  const reports = [report(["src/a.test.ts", 1], ["src/b.test.ts", 1]), report(["src/b.test.ts", 1])];
  const expected = ["src/a.test.ts", "src/b.test.ts", "src/c.test.ts"].map((file) => `${root}/${file}`);
  assert.deepEqual(coverage(reports, expected, root), { missing: ["src/c.test.ts"], twice: ["src/b.test.ts"] });
  assert.deepEqual(coverage([report(["src/a.test.ts", 1])], [`${root}/src/a.test.ts`], root), { missing: [], twice: [] });
});

test("moves a known file halfway to its fresh time, takes new files as measured, drops deleted ones", () => {
  assert.deepEqual(blend({ "src/b.test.ts": 190, "src/new.test.ts": 30.04 }, { "src/b.test.ts": 42.8, "src/gone.test.ts": 5 }), {
    "src/b.test.ts": 116.4,
    "src/new.test.ts": 30,
  });
});

test("with no base (a local full run) writes the measurements as they are", () => {
  assert.deepEqual(blend({ "src/z.test.ts": 1.26, "src/a.test.ts": 0 }), { "src/a.test.ts": 0, "src/z.test.ts": 1.3 });
  assert.deepEqual(Object.keys(blend({ "src/z.test.ts": 1, "src/a.test.ts": 1 })), ["src/a.test.ts", "src/z.test.ts"]);
});
