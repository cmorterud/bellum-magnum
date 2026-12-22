import { afterEach, expect, it, vi } from "vitest";
import { battlefields } from "../battlefields";
import { Game } from "../simulation";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { blendLook } from "../soldier-look";
import { CoopClient, applyCoopSnapshot } from "./client";
import { loadCoopMap } from "./maps";
import { allCopies, coopSeats, coopSetup, encodeState, wireEvents } from "./protocol";
import { CoopRoom } from "./room";
import { type StepTicks, stepsPerSecond } from "../engine/tick";

class FakeSocket {
  static OPEN = 1;
  static last?: FakeSocket;
  readyState = 1;
  bufferedAmount = 0;
  private listeners = new Map<string, ((event: { data?: string }) => void)[]>();
  constructor() {
    FakeSocket.last = this;
  }
  addEventListener(type: string, listener: (event: { data?: string }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  emit(type: string, data?: string) {
    for (const listener of this.listeners.get(type) ?? []) listener({ data });
  }
  send() {}
  close() {
    this.readyState = 3;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Rooms stepping by whole ticks (30 Hz) and by halves (60 Hz).
const rates: StepTicks[] = [1, 0.5];

/**
 * Spring Offensive with tanks, watched for 10 s through the real CoopClient
 * at 120 frames a second over a 50 ms link. Each frame records the clock the
 * scene animates by (as the renderer works it out) and where a moving tank
 * is drawn, from the tank's previous pose as the page holds it.
 */
async function watch(stepTicks: StepTicks) {
  const stepMs = 1000 / stepsPerSecond(stepTicks);
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  vi.stubGlobal("WebSocket", FakeSocket);
  const setup = coopSetup("spring-offensive", true, false);
  const room = new CoopRoom(["rifleman"], 480, setup, await loadCoopMap(setup.map), 0, stepTicks);
  const map = battlefields.find((b) => b.id === setup.map)!;
  const game = new Game(new WorldCollision(map), true, room.game.duration, 12345, undefined, {
    map,
    humanPlayerIds: coopSeats,
    teamSize: room.game.teamSize,
    tanks: true,
  });
  game.localPlayerId = 0;
  const client = new CoopClient(
    new URL("wss://example.test/coop/t"),
    "rifleman",
    {
      waiting() {},
      rematch() {},
      reconnecting() {},
      error(message) {
        throw new Error(message);
      },
      state({ state, local }) {
        applyCoopSnapshot(game, state, local);
      },
    },
    map,
    setup,
  );
  const socket = FakeSocket.last!;
  socket.emit("message", JSON.stringify({ type: "waiting", seat: 0, token: "t", ack: 0 }));
  const toPage: { at: number; data: string }[] = [];
  let first = true;
  const publish = () => {
    const { snapshot, wire } = room.publish();
    toPage.push({
      at: clock + 50,
      data: JSON.stringify({
        type: "state",
        round: 1,
        state: JSON.parse(encodeState(room.wireFor(wire, 0))),
        events: wireEvents(room.takeEvents()),
        connected: [true, false, false, false],
        pings: [null, null, null, null],
        local: room.localSnapshot(0),
        ack: room.ack(0),
        ...(first ? { copies: JSON.parse(encodeState(allCopies(snapshot!))), history: [] } : {}),
      }),
    });
    first = false;
  };
  publish();
  const frameMs = 1000 / 120;
  let serverDue = 0;
  const clocks: number[] = [],
    tank: { id: number; x: number; z: number }[] = [];
  for (let frame = 0; frame < 120 * 10; frame++) {
    clock += frameMs;
    serverDue += frameMs;
    while (serverDue >= stepMs) {
      serverDue -= stepMs;
      room.step(clock);
      publish();
    }
    while (toPage.length && toPage[0].at <= clock) socket.emit("message", toPage.shift()!.data);
    client.input({ ...idle() });
    const alpha = client.alpha(clock);
    if (frame < 120) continue;
    clocks.push(game.tick - client.span * (1 - alpha));
    const t = game.tanks.list.find((t) => t.state !== "wreck" && Math.hypot(t.x - t.previous.x, t.z - t.previous.z) > 0.02 * stepTicks);
    tank.push(
      t
        ? { id: t.id, x: t.previous.x + (t.x - t.previous.x) * alpha, z: t.previous.z + (t.z - t.previous.z) * alpha }
        : { id: -1, x: 0, z: 0 },
    );
  }
  return { clocks, tank };
}

it.each(rates)(
  "animates the co-op scene on an even clock and drives tanks without a jump at each snapshot (step %s)",
  async (rate) => {
    const { clocks, tank } = await watch(rate);
    // 30 ticks a second over 120 frames: a quarter tick a frame. Before, the
    // clock ran at an eighth of a tick a frame and jumped 1.1 ticks at every
    // snapshot, so every animation stuttered 15 times a second.
    const steps = clocks.slice(1).map((c, i) => c - clocks[i]);
    expect(Math.max(...steps)).toBeLessThan(0.3);
    expect(Math.min(...steps)).toBeGreaterThan(0.2);
    const moves = tank.slice(1).flatMap((p, i) => (p.id >= 0 && p.id === tank[i].id ? [Math.hypot(p.x - tank[i].x, p.z - tank[i].z)] : []));
    expect(moves.length).toBeGreaterThan(300);
    const sorted = [...moves].sort((a, b) => a - b),
      median = sorted[sorted.length >> 1];
    // Before, the hull crept 5 mm a frame and leapt 42 mm at each snapshot.
    expect(sorted[Math.floor(sorted.length * 0.99)]).toBeLessThan(median * 1.6);
  },
  60_000,
);

it("turns a remote soldier the short way between snapshots and snaps after a respawn", () => {
  const p = { x: 0, y: 0, z: 0, yaw: -3, pitch: 0.2, hp: 100 } as Parameters<typeof blendLook>[1];
  const was = { x: 0, y: 0, z: 0, yaw: 3, pitch: 0, hp: 100 };
  const half = blendLook(was, p, 0.5);
  // 3 to -3 radians is 0.28 the short way across ±π, not 6 the long way.
  expect(Math.abs(Math.atan2(Math.sin(half.yaw - Math.PI), Math.cos(half.yaw - Math.PI)))).toBeLessThan(0.01);
  expect(half.pitch).toBeCloseTo(0.1);
  expect(blendLook(was, p, 1).yaw).toBeCloseTo(-3);
  expect(blendLook({ ...was, x: 30 }, p, 0.5)).toBe(p);
  expect(blendLook({ ...was, hp: 0 }, p, 0.5)).toBe(p);
});
