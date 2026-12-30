import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SimWorkerClient, workerQuietMs } from "./client";
import { idle } from "../command";
import type { SoldierSnapshot } from "../coop/soldier-snapshot";
import { SoldierPacker } from "./packed-soldiers";
import type { SimBattle, WorkerMessage } from "./protocol";

let worker: { onmessage?: (e: { data: WorkerMessage }) => void };
beforeEach(() => {
  vi.stubGlobal(
    "Worker",
    class {
      constructor() {
        worker = this as typeof worker;
      }
      postMessage() {}
      terminate() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

/** The page looks at every frame. */
const watched = (client: SimWorkerClient, from: number, ms: number) => {
  let trouble: string | undefined;
  for (let at = 0; at <= ms && !trouble; at += 500) trouble = client.trouble(from + at);
  return trouble;
};
const started = () => {
  const client = new SimWorkerClient();
  void client.start({ stepTicks: 1 } as SimBattle);
  return client;
};

it("gives up on a worker that never takes the battle up", () => {
  const client = started();
  const now = performance.now();
  expect(watched(client, now, workerQuietMs.start - 1000)).toBeUndefined();
  expect(watched(client, now, workerQuietMs.start + 1000)).toMatch(/no battle/);
});

it("waits for a slow worker that is building the battle, but not for good", () => {
  const client = started();
  worker.onmessage!({ data: { type: "building" } });
  const now = performance.now();
  expect(watched(client, now, workerQuietMs.start + 1000)).toBeUndefined();
  expect(watched(client, now, workerQuietMs.build + 1000)).toMatch(/no battle/);
});

it("doesn't blame the worker for the page's own standstill", () => {
  const client = started();
  worker.onmessage!({ data: { type: "ready", ok: true } as WorkerMessage });
  client.input(idle(), false);
  client.flush();
  const now = performance.now();
  expect(watched(client, now, 1000)).toBeUndefined();
  // A laptop slept for an hour, or one frame took 20 s; the answers come right after.
  expect(client.trouble(now + 3_600_000)).toBeUndefined();
  expect(client.trouble(now + 3_620_000)).toBeUndefined();
  // Still nothing while the page looks on: it has given out.
  expect(watched(client, now + 3_620_000, workerQuietMs.ticks + 1000)).toMatch(/no ticks back/);
});

it("takes nothing from a battle it has left for a new one", () => {
  let packer = new SoldierPacker();
  const client = started(),
    say = (data: object) => worker.onmessage!({ data: data as WorkerMessage }),
    result = (tick: number) =>
      say({
        type: "result",
        events: [[]],
        tick,
        snapshot: { tick, players: packer.pack([{ id: 0, x: tick, hp: 80 } as unknown as SoldierSnapshot]) },
      });
  result(900);
  expect([client.inFlight, client.next(900)]).toEqual([0, undefined]);
  say({ type: "ready", ok: true });
  client.input(idle(), false);
  client.flush();
  packer = new SoldierPacker();
  result(1);
  expect(client.inFlight).toBe(0);
  expect(client.next(1)?.snapshot?.players).toMatchObject([{ id: 0, x: 1, hp: 80 }]);
});
