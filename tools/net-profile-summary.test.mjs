import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeProfile, markdown, spread } from "./net-profile-summary.mjs";

// A minute of a guest's match: 60 FPS, snapshots every 66 ms except one
// 600 ms stall, and a room that dropped to 20 ticks in one second.
function sample(role = "guest") {
  const frames = [],
    arrivals = [],
    shown = [],
    inputs = [],
    server = [];
  for (let i = 0; i < 3600; i++) frames.push([i * 16.7, 16.7, 1 + Math.floor(i / 2), 6]);
  let t = 0,
    tick = 2;
  for (let i = 0; i < 900; i++) {
    const gap = i === 450 ? 600 : 66.7;
    t += gap;
    tick += i === 450 ? 18 : 2;
    arrivals.push([t, tick, 22000, 1.5, i ? gap : 0, 0, 72, 8, 95]);
    shown.push([t + 70, tick, 2.5, 70]);
  }
  for (let s = 0; s < 60; s++) {
    inputs.push([s, 30, 5400, 0, 0]);
    server.push({
      t: s * 1000,
      windowMs: 1000,
      ticks: s === 30 ? 20 : 30,
      publishes: 15,
      behindMax: s === 30 ? 6 : 0,
      burstMax: s === 30 ? 4 : 1,
      timerGapMaxMs: s === 30 ? 300 : 40,
      lateTimers: s === 30 ? 1 : 0,
      snapshotBytes: { mean: 22000, max: 23000 },
      historyBytes: 0,
      inputs: [30, 30],
      folded: [0, 0],
      backlogMax: [1, 2],
      bufferedMax: [0, 0],
      soldiers: 64,
      projectiles: 3,
      events: 10,
    });
  }
  return {
    format: "sector-control-coop-profile",
    version: 1,
    role,
    seat: role === "host" ? 0 : 1,
    build: "abc1234",
    protocol: 11,
    setup: { map: "spring-offensive", tanks: true, rain: false, side: "blue" },
    teamSize: 32,
    quality: "high",
    startedAt: "2026-12-06T04:30:00.000Z",
    seconds: 60,
    machine: {
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      webgl: { renderer: "Apple M3" },
    },
    frames: { columns: ["t", "intervalMs", "tick", "gpuMs"], rows: frames },
    perf: { stages: { presentation: { averageMs: 5, p95Ms: 8, maxMs: 20 } } },
    arrivals: { columns: ["t", "tick", "bytes", "parseMs", "gapMs", "queued", "delayMs", "jitterMs", "latencyMs"], rows: arrivals },
    shown: { columns: ["t", "tick", "applyMs", "waitedMs"], rows: shown },
    inputs: { columns: ["second", "sent", "bytes", "heldBack", "bufferedMax"], rows: inputs },
    server,
    marks: [{ t: 30000, label: "connection lost" }],
  };
}

test("percentiles ignore missing values", () => {
  assert.deepEqual(spread([3, 1, 2, -1, NaN]), { mean: 2, p50: 2, p95: 3, p99: 3, max: 3 });
  assert.equal(spread([]), null);
});

test("summarises a profile and names what made it laggy", () => {
  const r = summarizeProfile(sample());
  assert.equal(r.role, "guest");
  assert.equal(r.browser, "Chrome 143 on macOS");
  assert.equal(r.frames.fps, 59.9);
  assert.equal(r.network.snapshots, 900);
  assert.equal(r.network.skipped, 8);
  assert.equal(r.network.stalls, 1);
  assert.equal(r.network.worstStalls[0].ms, 600);
  assert.equal(r.network.latencyMs.p50, 95);
  assert.equal(r.server.ticksPerSecondMin, 20);
  assert.equal(r.server.behindMaxTicks, 6);
  assert.equal(r.inputs.perSecond, 30);
  assert.equal(r.timeline.length, 6);
  const text = r.findings.join("\n");
  assert.match(text, /room fell behind: as few as 20 ticks/);
  assert.match(text, /1 gap over 250 ms between snapshots; the longest 600 ms/);
  assert.match(text, /connection lost at 30 s/);
  assert.doesNotMatch(text, /Frame rate/);
});

test("holds a room at 60 steps a second to 60", () => {
  const file = sample();
  for (const row of file.server) Object.assign(row, { dueTicks: 60, ticks: 60, behindMax: 0 });
  assert.doesNotMatch(summarizeProfile(file).findings.join("\n"), /room fell behind/);
  file.server[30].ticks = 45;
  assert.match(summarizeProfile(file).findings.join("\n"), /as few as 45 ticks in a second \(60 due\)/);
});

test("puts host and guest side by side and compares with an earlier run", () => {
  const host = summarizeProfile(sample("host")),
    guest = summarizeProfile(sample("guest"));
  const before = { results: [{ ...guest, frames: { ...guest.frames, fps: 30 } }] };
  const md = markdown([host, guest], before);
  assert.match(md, /\| \| host \(seat 1\) \| guest \(seat 2\) \|/);
  assert.match(md, /\| Room ticks a second mean \(min\) \| 29\.8 \(20\) \| 29\.8 \(20\) \|/);
  assert.match(md, /\| guest \| 30 → 59\.9 \|/);
  assert.match(md, /## guest \(seat 2\)/);
});

test("refuses a file that is not a co-op profile", () => {
  assert.throws(() => summarizeProfile({ format: "other" }), /Not a Bellum Magnum co-op profile/);
});

test("a profile recorded with drawing off says so instead of blaming the frame rate", () => {
  const file = sample("host");
  file.quality = "low (drawing off)";
  file.frames.rows = file.frames.rows.map(([t, , tick, gpu], i) => [i * 400, 400, tick, gpu]);
  const r = summarizeProfile(file);
  assert.ok(!r.findings.some((f) => f.startsWith("Frame rate")));
  assert.match(markdown([r]), /\| FPS \| [\d.]+ \(drawing off\) \|/);
});
