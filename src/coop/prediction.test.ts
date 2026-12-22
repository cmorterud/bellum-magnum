import { groundHeight } from "../map";
import { expect, it } from "vitest";
import type { Soldier } from "../sim-types";
import { idle, type Command } from "../command";
import { loadCoopMap } from "./maps";
import { walkStep } from "./prediction";
import { coopSetup, type Input } from "./protocol";
import { CoopRoom } from "./room";
import { type StepTicks, stepsPerSecond } from "../engine/tick";

// A deterministic stand-in for Math.random.
function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

type Lag = { jitterMs: number; stallEveryMs: number; stallMs: number; serverBurstEveryMs: number };

// Rooms stepping by whole ticks (30 Hz) and by halves (60 Hz).
const rates: StepTicks[] = [1, 0.5];

/**
 * A guest sprints round in circles for ten seconds over a laggy connection:
 * inputs and snapshots take 40 ms plus up to `jitterMs` each way, the page
 * stalls for `stallMs` now and then (and sends the inputs it owed after it),
 * and the room's timer sometimes runs two ticks at once. At each snapshot the
 * page walks its pending inputs on from the server's soldier, as
 * CoopClient.predict does, and compares that with where the previous
 * snapshot's walk had put the soldier. Returns those corrections in metres.
 */
async function corrections(stepTicks: StepTicks, lag: Lag) {
  const setup = coopSetup("spring-offensive", false, false);
  const room = new CoopRoom(["rifleman", "marksman"], 480, setup, await loadCoopMap(setup.map), 0, stepTicks);
  room.game.commandOverride = () => idle();
  const g = room.game,
    guest = g.players[1];
  // Everyone else far out of the way.
  for (const p of g.players)
    if (p !== guest) {
      p.x += 500;
      p.z += 500;
    }
  // Circling on open ground, clear of the village's walls and the trenches.
  Object.assign(guest, { x: -58, z: 0 });
  guest.y = groundHeight(guest.x, guest.z, g.map);
  const rand = random(7);
  const tickMs = 1000 / stepsPerSecond(stepTicks);
  const inputs: { at: number; input: Input }[] = [];
  const snapshots: { at: number; soldier: Soldier; ack: number; tick: number }[] = [];
  let sequence = 0,
    sendAt = 0,
    lastArrival = 0,
    serverAt = 0,
    nextStall = lag.stallEveryMs,
    nextBurst = lag.serverBurstEveryMs;
  const sent: Input[] = [];
  const command = (n: number): Command => {
    const yaw = n * stepTicks * 0.04;
    return { ...idle(), x: Math.sin(yaw), z: -Math.cos(yaw), sprint: true, yaw, firstPerson: true };
  };
  const deliver = (at: number) => (lastArrival = Math.max(lastArrival, at + 40 + rand() * lag.jitterMs));
  // The page's inputs, one per step of its clock, a stall's owed ones together.
  while (sendAt < 10_000) {
    if (sendAt >= nextStall) {
      sendAt += lag.stallMs;
      nextStall += lag.stallEveryMs;
    }
    const owed = Math.floor(sendAt / tickMs) - sequence;
    for (let i = 0; i < owed; i++) {
      const input: Input = { type: "input", sequence: ++sequence, command: command(sequence) };
      sent.push(input);
      inputs.push({ at: deliver(sendAt), input });
    }
    sendAt += tickMs;
  }
  lastArrival = 0;
  // The room's timer, delivering what has arrived before each callback.
  let next = 0;
  while (serverAt < 10_000) {
    let late = 0;
    if (serverAt >= nextBurst) {
      late = tickMs;
      nextBurst += lag.serverBurstEveryMs;
    }
    serverAt += tickMs + late;
    while (next < inputs.length && inputs[next].at <= serverAt) room.input(1, inputs[next++].input, inputs[next - 1].at);
    const due = Math.floor(serverAt / tickMs) - g.tick / stepTicks;
    for (let i = 0; i < due; i++) {
      room.step(serverAt);
      snapshots.push({ at: deliver(serverAt), soldier: structuredClone(guest), ack: room.ack(1), tick: g.tick });
    }
  }
  // The page at each snapshot: its walk from the new one against the old one's.
  const walk = (s: (typeof snapshots)[number], through: number) => {
    const p = structuredClone(s.soldier),
      movement = { tick: s.tick, dt: stepTicks, map: g.map, collision: g.collision, rain: false, rainSince: 0 };
    for (const input of sent) if (input.sequence > s.ack && input.sequence <= through) walkStep(movement, p, input.command);
    return p;
  };
  const out: number[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    const s = snapshots[i];
    // The inputs the page had sent by the time the snapshot arrived.
    const through = inputs.filter(({ input }) => input.sequence <= Math.floor(s.at / tickMs)).length;
    if (through <= s.ack) continue;
    const now = walk(s, through),
      before = walk(snapshots[i - 1], through);
    out.push(Math.hypot(now.x - before.x, now.z - before.z));
  }
  return out;
}

const summary = (c: number[]) => {
  const sorted = [...c].sort((a, b) => a - b);
  return { max: sorted[sorted.length - 1], p95: sorted[Math.floor(sorted.length * 0.95)], over5cm: c.filter((d) => d > 0.05).length };
};

it.each(rates)(
  "keeps the page's walk and the server's in step on a steady connection (step %s)",
  async (rate) => {
    const c = await corrections(rate, { jitterMs: 5, stallEveryMs: Infinity, stallMs: 0, serverBurstEveryMs: Infinity });
    const s = summary(c);
    expect(s.max).toBeLessThan(0.01);
  },
  15_000,
);

// Before the room held a late input's step and walked folded inputs, this
// run had 53 corrections over 5 cm in ten seconds, p95 0.44 m.
it.each(rates)("keeps corrections to a few centimetres through jitter, page stalls and doubled server steps (step %s)", async (rate) => {
  const s = summary(await corrections(rate, { jitterMs: 60, stallEveryMs: 1500, stallMs: 130, serverBurstEveryMs: 900 }));
  expect(s.p95).toBeLessThan(0.02);
  expect(s.over5cm).toBeLessThanOrEqual(3);
});
