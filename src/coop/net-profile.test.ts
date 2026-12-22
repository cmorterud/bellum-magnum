import { expect, it } from "vitest";
import { CoopRoom } from "./room";
import { readClientMessage } from "./protocol";
import { NetProfileRecorder, netProfileFormat, netProfileName } from "./net-profile";
import { RoomStatsWindow, summarizeWindows } from "./room-stats";
import { idle } from "../command";

it("records snapshots, the time each reached the screen and inputs per second", () => {
  let now = 1000;
  const marks: string[] = [];
  const frames = {
    start() {},
    mark: (label: string) => {
      marks.push(label);
    },
    info: () => ({ renderer: "Test GPU" }) as never,
    stop: () => ({ columns: ["t", "intervalMs", "tick"] as never, rows: [[1100, 16.666, 3]], passes: [null], marks: [], shaders: [] }),
  };
  const recorder = new NetProfileRecorder(frames, () => now);
  recorder.arrival(1000, 2, 500, 1, 0, 70, 0, 40);
  expect(recorder.recording).toBe(false);
  recorder.start();
  recorder.arrival(1050, 10, 21000, 1.234, 0, 71.7, 4, 82.25);
  recorder.arrival(1120, 12, 22000, 1, 1, 72, 6, undefined, { ticks: 30 } as never);
  recorder.shown(1150, 10, 3.333);
  recorder.input(1060, 180, 0);
  recorder.input(1900, 0, 9000);
  recorder.input(2100, 181, 0);
  now = 4000;
  recorder.mark("tab hidden");
  const file = recorder.finish(
    {
      build: "abc1234",
      protocol: 11,
      seat: 1,
      setup: { map: "spring-offensive", tanks: true, rain: false, side: "blue", difficulty: "regular", mode: "map" },
      teamSize: 32,
      quality: "high",
    },
    { stages: {} },
  );
  expect(recorder.recording).toBe(false);
  expect(file).toMatchObject({ format: netProfileFormat, role: "guest", seat: 1, seconds: 3, teamSize: 32 });
  expect(file.arrivals.rows).toEqual([
    [50, 10, 21000, 1.23, 0, 0, 71.7, 4, 82.3],
    [120, 12, 22000, 1, 70, 1, 72, 6, -1],
  ]);
  expect(file.server).toEqual([{ t: 120, ticks: 30 }]);
  expect(file.shown.rows).toEqual([[150, 10, 3.33, 100]]);
  expect(file.inputs.rows).toEqual([
    [0, 1, 180, 1, 9000],
    [1, 1, 181, 0, 0],
  ]);
  expect(file.frames!.rows).toEqual([[100, 16.67, 3]]);
  expect(file.marks).toEqual([{ t: 3000, label: "tab hidden" }]);
  expect(marks).toEqual(["tab hidden"]);
  expect(netProfileName({ ...file, startedAt: "2026-12-06T04:31:09.000Z" })).toBe(
    "sector-control-coop-guest-spring-offensive-20261206-0431.json",
  );
  // Timings and machine only: nothing that names the room or the player.
  expect(JSON.stringify(file)).not.toMatch(/token|room|coop=|resume/i);
});

it("lets a recording client ask the room for its stats without changing other input", () => {
  const base = { type: "input", round: 1, sequence: 5, command: idle() };
  expect(readClientMessage(JSON.stringify({ ...base, profile: true }))).toMatchObject({ profile: true });
  expect(readClientMessage(JSON.stringify({ ...base, profile: "yes" }))).not.toHaveProperty("profile");
  expect(readClientMessage(JSON.stringify(base))).not.toHaveProperty("profile");
});

it("sums a second of the room's ticks, snapshots and each seat's inputs, then starts over", () => {
  const room = new CoopRoom(["rifleman", "rifleman"]);
  const stats = new RoomStatsWindow(0);
  stats.timer(0, 1, 0);
  stats.timer(33, 1, 0);
  stats.timer(140, 4, 2);
  stats.publish(20000, 3);
  stats.publish(24000, 1, 5000);
  stats.buffered(1, 4096);
  for (let sequence = 1; sequence <= 10; sequence++) room.input(0, { type: "input", sequence, command: idle() }, 100);
  room.input(1, { type: "input", sequence: 1, command: idle() }, 100);
  expect(stats.due(999)).toBe(false);
  expect(stats.due(1000)).toBe(true);
  const first = stats.take(1000, [room.inputCounts(0), room.inputCounts(1)], 64, 7);
  expect(first).toMatchObject({
    windowMs: 1000,
    ticks: 6,
    publishes: 2,
    behindMax: 2,
    burstMax: 4,
    timerGapMaxMs: 107,
    lateTimers: 1,
    snapshotBytes: { mean: 22000, max: 24000 },
    historyBytes: 5000,
    inputs: [10, 1],
    folded: [2, 0],
    backlogMax: [9, 1],
    bufferedMax: [0, 4096, 0, 0],
    soldiers: 64,
    projectiles: 7,
    events: 4,
  });
  room.input(0, { type: "input", sequence: 11, command: idle() }, 1100);
  const second = stats.take(2000, [room.inputCounts(0), room.inputCounts(1)], 64, 0);
  expect(second).toMatchObject({ ticks: 0, publishes: 0, inputs: [1, 0], folded: [1, 0], bufferedMax: [0, 0, 0, 0] });
});

it("sums a stretch of room windows for the stats endpoint and the Worker log", () => {
  const base = {
    windowMs: 1000,
    dueTicks: 30,
    publishes: 15,
    behindMax: 0,
    burstMax: 1,
    timerGapMaxMs: 40,
    lateTimers: 0,
    snapshotBytes: { mean: 20000, max: 21000 },
    historyBytes: 0,
    inputs: [30, 30] as [number, number],
    folded: [0, 0] as [number, number],
    backlogMax: [1, 2] as [number, number],
    bufferedMax: [0, 0] as [number, number],
    soldiers: 64,
    projectiles: 0,
    events: 0,
  };
  expect(summarizeWindows([])).toBeNull();
  expect(
    summarizeWindows([
      { ...base, ticks: 30 },
      { ...base, ticks: 24, behindMax: 5, folded: [3, 0] },
    ]),
  ).toMatchObject({
    seconds: 2,
    ticksPerSecond: { mean: 27, min: 24, due: 30 },
    behindMaxTicks: 5,
    snapshotsPerSecond: 15,
    snapshotBytes: { mean: 20000, max: 21000 },
    kbOutPerSecondPerPlayer: 293,
    inputsPerSecond: [30, 30, 0, 0],
    folded: [3, 0, 0, 0],
    soldiers: 64,
  });
});
