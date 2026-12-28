import assert from "node:assert/strict";
import test from "node:test";
import { longFrames } from "./long-frames.mjs";

const meta = (name, pid, tid, value) => ({ ph: "M", name, pid, tid, args: { name: value } }),
  span = (name, pid, tid, ts, dur) => ({ ph: "X", name, pid, tid, ts, dur });

test("says which code, collection and graphics work a long frame went to", () => {
  const call = (id, functionName, parent) => ({ id, parent, callFrame: { functionName, url: "main.js", lineNumber: id } }),
    events = [
      meta("process_name", 1, 0, "Renderer"),
      meta("thread_name", 1, 10, "CrRendererMain"),
      meta("process_name", 2, 0, "GPU Process"),
      meta("thread_name", 2, 20, "CrGpuMain"),
      span("FireAnimationFrame", 1, 10, 1_000_000, 10_000),
      span("FireAnimationFrame", 1, 10, 3_000_000, 100_000),
      span("MajorGC", 1, 10, 3_050_000, 40_000),
      // Half of it falls after the frame.
      span("Present", 2, 20, 3_090_000, 20_000),
      span("Present", 2, 20, 1_000_000, 90_000),
      { name: "Profile", ph: "P", id: "7", pid: 1, tid: 10, args: { data: { startTime: 3_000_000 } } },
      {
        name: "ProfileChunk",
        ph: "P",
        id: "7",
        pid: 1,
        tid: 11,
        args: {
          data: {
            cpuProfile: { nodes: [call(1, "(root)"), call(2, "frame", 1), call(3, "debris", 2), call(4, "hud", 2)], samples: [4, 3, 3] },
            timeDeltas: [0, 20_000, 50_000],
          },
        },
      },
    ];
  assert.deepEqual(longFrames(events), [
    { atSecond: 2, ms: 100, collectionMs: 40, path: ["frame:3 70", "debris:4 50"], gpu: ["Present 10"] },
  ]);
});
