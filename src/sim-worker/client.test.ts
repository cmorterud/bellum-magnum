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

const started = () => {
  const client = new SimWorkerClient();
  void client.start({ stepTicks: 1 } as SimBattle);
  return client;
};

it("gives up on a worker that never takes the battle up", () => {
  const client = started();
  const now = performance.now();
  expect(client.trouble(now + workerQuietMs.start - 1000)).toBeUndefined();
  expect(client.trouble(now + workerQuietMs.start + 1000)).toMatch(/no battle/);
});

it("waits for a slow worker that is building the battle, but not for good", () => {
  const client = started();
  worker.onmessage!({ data: { type: "building" } });
  const now = performance.now();
  expect(client.trouble(now + workerQuietMs.start + 1000)).toBeUndefined();
  expect(client.trouble(now + workerQuietMs.build + 1000)).toMatch(/no battle/);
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
