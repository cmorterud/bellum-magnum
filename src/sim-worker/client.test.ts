import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SimWorkerClient, workerQuietMs } from "./client";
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
