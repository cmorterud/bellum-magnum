import { afterEach, expect, test, vi } from "vitest";
import type { Changed, ChoiceStore } from "./choices";

// What the website prepares while it is read, and when it says that it is done (src/site/battle-ahead.ts waits for that).
class FakeWorker extends EventTarget {
  static all: FakeWorker[] = [];
  onmessage?: (e: { data: unknown }) => void;
  constructor() {
    super();
    FakeWorker.all.push(this);
  }
  sent: { type?: string }[] = [];
  postMessage(message: { type?: string }) {
    this.sent.push(message);
  }
  terminate() {}
  says(data: unknown) {
    this.onmessage?.({ data });
    this.dispatchEvent(Object.assign(new Event("message"), { data }));
  }
}
vi.mock("./lay-out", () => ({ layOut: vi.fn(async () => {}) }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("it is done once every worker has said so, and not for a map picked since", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal("caches", {});
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("navigator", { hardwareConcurrency: 8, deviceMemory: 8 });
  const { drawAhead, drawnAhead, onDrawnAhead } = await import("./draw-ahead"),
    done = vi.fn();
  let pick = (_: ReadonlySet<Changed>) => {};
  const choices = {
    now: { field: { id: "railhead" }, mode: "default" },
    listen: (heard: typeof pick) => {
      pick = heard;
    },
  } as unknown as ChoiceStore;
  onDrawnAhead(done);
  await drawAhead(choices);
  const finish = () => {
    const [programs, ...rest] = FakeWorker.all.splice(0),
      artists = rest.filter((worker) => worker.sent[0]?.type === "ahead"),
      surveyor = rest.find((worker) => worker.sent[0]?.type === "survey")!;
    expect(artists).toHaveLength(3);
    surveyor.says({ type: "surveyed", field: {}, patches: [] });
    for (const artist of artists) artist.says("drawn");
    expect(drawnAhead()).toBe(false);
    programs.says("made");
    expect(drawnAhead()).toBe(true);
  };
  finish();
  expect(done).toHaveBeenCalledTimes(1);
  pick(new Set<Changed>(["field"]));
  expect(drawnAhead()).toBe(false);
  vi.advanceTimersByTime(2000);
  finish();
  expect(done).toHaveBeenCalledTimes(2);
});
