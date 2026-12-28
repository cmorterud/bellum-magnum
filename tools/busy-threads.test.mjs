import assert from "node:assert/strict";
import { test } from "node:test";
import { threadLines } from "./busy-threads.mjs";

test("names the functions a thread spends its time in, and leaves idle ones out", () => {
  const at = (functionName) => ({ functionName, url: "http://x/assets/bake.js", lineNumber: 0, columnNumber: 9 });
  const chunk = (id, tid, cpuProfile, timeDeltas) => ({
    name: "ProfileChunk",
    pid: 1,
    tid,
    id,
    args: { data: { cpuProfile, timeDeltas } },
  });
  const events = [
    { name: "thread_name", pid: 1, tid: 2, args: { name: "DedicatedWorker thread" } },
    { name: "Profile", pid: 1, tid: 2, id: "0x1", args: {} },
    { name: "Profile", pid: 1, tid: 3, id: "0x2", args: {} },
    chunk(
      "0x1",
      9,
      {
        nodes: [
          { id: 1, callFrame: at("draw") },
          { id: 2, parent: 1, callFrame: at("noise") },
        ],
        samples: [2, 2, 1],
      },
      [40_000, 40_000, 5000],
    ),
    chunk("0x1", 9, { samples: [2] }, [20_000]),
    chunk("0x2", 9, { nodes: [{ id: 1, callFrame: { ...at("(idle)"), url: "" } }], samples: [1] }, [900_000]),
  ];
  assert.deepEqual(threadLines(events), [
    "DedicatedWorker thread 1:2",
    "  100 ms noise bake.js:1:10 < draw bake.js:1:10",
    "  5 ms draw bake.js:1:10",
  ]);
});
