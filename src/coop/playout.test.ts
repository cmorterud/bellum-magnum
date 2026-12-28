import { describe, expect, it } from "vitest";
import { connectionText, linkQuality, mates } from "./hud";
import { bridgeTicks, maxPlayoutDelayMs, Playout } from "./playout";
import { readClientMessage } from "./protocol";

const tickMs = 1000 / 30;
// A room stepping by whole ticks: one snapshot a tick.
const snapshotTicks = 1,
  snapshotMs = snapshotTicks * tickMs;

// Deterministic jitter, so the test doesn't depend on Math.random.
function noise(i: number) {
  return (((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1;
}

function play(jitter: number, seconds = 6) {
  const playout = new Playout();
  const arrivals: [number, number][] = [];
  for (let tick = 0; tick < seconds * 30; tick += snapshotTicks) arrivals.push([tick, 40 + tick * tickMs + noise(tick) * jitter]);
  arrivals.sort((a, b) => a[1] - b[1]);
  const shown: number[] = [];
  let next = 0,
    newest = -1;
  for (let now = 0; now < seconds * 1000; now += 1000 / 60) {
    while (next < arrivals.length && arrivals[next][1] <= now) {
      newest = Math.max(newest, arrivals[next][0]);
      playout.arrive(...arrivals[next++]);
    }
    const tick = playout.tick(now);
    if (Number.isFinite(tick)) {
      // A late snapshot is bridged for one gap at most (CoopClient.lead).
      expect(tick).toBeLessThanOrEqual(newest + bridgeTicks);
      shown.push(tick);
    }
  }
  // Frames that had to hold still because the next snapshot had not arrived.
  const late = shown.slice(120);
  const held = late.filter((tick, i) => i > 0 && tick === late[i - 1]).length;
  return { playout, held, shown: late };
}

describe("snapshot playout", () => {
  it("draws one snapshot gap behind on a steady connection", () => {
    const { playout, held } = play(0);
    expect(playout.delayMs).toBeGreaterThan(snapshotMs);
    expect(playout.delayMs).toBeLessThan(snapshotMs + 14);
    expect(held).toBe(0);
  });

  it("widens the delay to cover jitter and keeps motion moving", () => {
    const { playout, held, shown } = play(90);
    expect(playout.jitterMs).toBeGreaterThan(60);
    expect(playout.delayMs).toBeGreaterThan(snapshotMs + 60);
    expect(playout.delayMs).toBeLessThanOrEqual(maxPlayoutDelayMs);
    expect(held).toBeLessThan(shown.length * 0.02);
    // Each frame advances about half a tick at 60 fps; never a jump.
    const steps = shown.slice(1).map((tick, i) => tick - shown[i]);
    expect(Math.max(...steps)).toBeLessThan(1);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
  });

  it("runs one snapshot gap past a late snapshot, then holds through a long stall", () => {
    const playout = new Playout();
    for (let tick = 0; tick <= 60; tick += snapshotTicks) playout.arrive(tick, tick * tickMs);
    expect(playout.tick(60 * tickMs)).toBeLessThan(60);
    // Just late: the clock carries on past the newest snapshot.
    expect(playout.tick(60 * tickMs + 110)).toBeGreaterThan(60);
    expect(playout.tick(60 * tickMs + 400)).toBe(60 + bridgeTicks);
    // The late snapshot lands; the clock goes on from where it was.
    playout.arrive(60 + snapshotTicks, 60 * tickMs + 410);
    const after = playout.tick(60 * tickMs + 420);
    expect(after).toBeGreaterThanOrEqual(60 + bridgeTicks - 0.01);
  });
});

describe("connection report", () => {
  it("reads the teammate's ping from input and ignores a malformed one", () => {
    const command = { x: 0, z: 0, yaw: 0, pitch: 0 };
    const read = (ping: unknown) => readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: 1, command, ping }));
    expect(read(87)).toMatchObject({ ping: 87 });
    expect(read(-4)).not.toHaveProperty("ping");
    expect(read("fast")).not.toHaveProperty("ping");
    expect(read(1.5)).not.toHaveProperty("ping");
  });

  it("rates both links and warns about the worse one", () => {
    expect(linkQuality(60, 10)).toBe("good");
    expect(linkQuality(180, 10)).toBe("fair");
    expect(linkQuality(60, 120)).toBe("poor");
    expect(linkQuality(60, 0, 900)).toBe("poor");
    const base = { latencyMs: 55, jitterMs: 8, bufferMs: 75, silentMs: 30, pageHeld: false, waiting: 3 };
    const one = (ping: number | null, connected = true) => mates(0, [0, 1], [true, connected], [null, ping]);
    expect(connectionText(base, one(70))).toEqual({ line: "You 55 ms · Teammate 70 ms", warning: "", quality: "good" });
    expect(connectionText(base, one(320))).toMatchObject({ warning: "Teammate's connection is slow", quality: "poor" });
    expect(connectionText({ ...base, jitterMs: 110 }, one(70))).toMatchObject({ warning: "Your connection is uneven" });
    // Held up on this page, by a battle being built or a long frame: not the connection's doing.
    expect(connectionText({ ...base, jitterMs: 110, pageHeld: true }, one(70))).toMatchObject({ warning: "", quality: "good" });
    expect(connectionText({ ...base, silentMs: 1200 }, one(70)).warning).toBe("No updates for 1.2 s");
    expect(connectionText(base, one(null, false))).toMatchObject({ line: "You 55 ms · Teammate offline", warning: "" });
  });

  it("names each player in a fuller room and warns about the slow one", () => {
    const base = { latencyMs: 55, jitterMs: 8, bufferMs: 75, silentMs: 30, pageHeld: false, waiting: 3 };
    const others = mates(1, [0, 1, 3], [true, true, false, true], [40, 55, null, 300]);
    expect(others.map((m) => m.name)).toEqual(["Player 1", "Player 4"]);
    expect(connectionText(base, others)).toEqual({
      line: "You 55 ms · Player 1 40 ms · Player 4 300 ms",
      warning: "Player 4's connection is slow",
      quality: "poor",
    });
    expect(mates(0, [0], [true], [null])).toEqual([]);
  });
});
