import assert from "node:assert/strict";
import test from "node:test";
import { lateFrames, longFrames, longWaits } from "./long-frames.mjs";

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

test("says what Chrome did between two frames of the page", () => {
  const events = [
    meta("process_name", 1, 0, "Renderer"),
    meta("thread_name", 1, 10, "CrRendererMain"),
    meta("process_name", 2, 0, "GPU Process"),
    meta("thread_name", 2, 20, "CrGpuMain"),
    span("FireAnimationFrame", 1, 10, 1_000_000, 10_000),
    span("FireAnimationFrame", 1, 10, 1_020_000, 5_000),
    span("FireAnimationFrame", 1, 10, 1_225_000, 5_000),
    // Too little of the wait to matter.
    span("Layout", 1, 10, 1_030_000, 3_000),
    span("RunTask", 2, 20, 1_000_000, 200_000),
    span("RunTask", 2, 20, 1_210_000, 10_000),
    span("Link", 2, 20, 1_050_000, 100_000),
  ];
  assert.deepEqual(longWaits(events), [
    { atSecond: 0, ms: 200, threads: ["GPU Process CrGpuMain busy 185: RunTask 175, Link 100"], path: [] },
  ]);
  assert.deepEqual(longWaits([]), []);
});

test("says what the late frames did more of than the others", () => {
  const call = (id, functionName, parent) => ({ id, parent, callFrame: { functionName, url: "main.js", lineNumber: id } }),
    frame = (ts) => span("FireAnimationFrame", 1, 10, ts, 5_000),
    events = [
      meta("process_name", 1, 0, "Renderer"),
      meta("thread_name", 1, 10, "CrRendererMain"),
      // The first is left out with the opening; the second is late, the third in time, the fourth late but idle.
      ...[0, 10_000_000, 10_040_000, 10_056_000, 10_096_000].map(frame),
      { name: "Profile", ph: "P", id: "7", pid: 1, tid: 10, args: { data: { startTime: 0 } } },
      {
        name: "ProfileChunk",
        ph: "P",
        id: "7",
        pid: 1,
        tid: 11,
        args: {
          data: {
            cpuProfile: {
              nodes: [
                call(1, "(root)"),
                call(2, "frame", 1),
                call(3, "debris", 2),
                { id: 4, parent: 1, callFrame: { functionName: "(idle)" } },
              ],
              samples: [2, 2, 3, 2, 4, 2, 2, 4],
            },
            timeDeltas: [0, 10_000_000, 10_000, 20_000, 10_000, 6_000, 10_000, 4_000],
          },
        },
      },
    ];
  const said = lateFrames(events);
  assert.equal(said.frames, 3);
  assert.equal(said.late, 2);
  assert.equal(said.idle, 1);
  assert.deepEqual(said.more, ["frame:3 22 (10)", "debris:4 10 (0)"]);
  assert.equal(lateFrames([]), undefined);
});
