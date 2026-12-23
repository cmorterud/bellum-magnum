import { test } from "node:test";
import assert from "node:assert/strict";
import { busyBetween, busyLine, cpuSeconds, look, readPrograms } from "./other-programs.mjs";

test("reads CPU time as a Mac and Linux write it", () => {
  assert.equal(cpuSeconds("75:01.50"), 4501.5);
  assert.equal(cpuSeconds("00:00:07"), 7);
  assert.equal(cpuSeconds("1-02:03:04"), 93784);
});

const before = readPrograms(`
    1     0   0:10.00 /sbin/launchd
   50     1   9:00.00 /System/WindowServer
  100     1   0:01.00 node
  101   100   0:05.00 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
  102   101   0:05.00 /Applications/x/Google Chrome Helper (GPU)
  200     1   2:00.00 /Applications/x/Google Chrome Helper (GPU)
  300     1   0:00.00 /usr/libexec/quiet
`);
const after = readPrograms(`
    1     0   0:10.10 /sbin/launchd
   50     1   9:30.00 /System/WindowServer
  100     1   0:02.00 node
  101   100   0:55.00 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
  102   101   0:45.00 /Applications/x/Google Chrome Helper (GPU)
  200     1   2:12.00 /Applications/x/Google Chrome Helper (GPU)
  300     1   0:00.10 /usr/libexec/quiet
  400     1   0:33.00 /System/Library/mds_stores
`);

test("counts other programs, a second Chrome among them, but not the profile's own", () => {
  const busy = busyBetween(before, after, 60, [100, 101]);
  assert.deepEqual(busy, {
    percent: 75,
    programs: [
      { name: "mds_stores", percent: 55 },
      { name: "Google Chrome Helper (GPU)", percent: 20 },
    ],
  });
  assert.match(busyLine(busy), /too low to compare/);
});

test("says so quietly when the machine was free", () => {
  assert.equal(busyLine({ percent: 4, programs: [{ name: "Terminal", percent: 4 }] }), "Other programs used 4% of one core (Terminal 4%).");
  assert.equal(busyLine(null), "");
});

test("sees this very program", async (t) => {
  const now = await look();
  if (!now) return t.skip("no ps here");
  assert.ok(now.programs.get(process.pid));
});
