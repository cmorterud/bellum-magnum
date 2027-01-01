import { afterEach, expect, it, vi } from "vitest";
import { buildNote, watchLoading } from "./loading-steps";

afterEach(() => {
  vi.unstubAllGlobals();
  performance.clearMarks();
  buildNote.text = "";
});

it("says when each step of this loading was done", () => {
  performance.mark("load:files", { startTime: 500 });
  const loading = watchLoading(1000);
  performance.mark("load:files", { startTime: 3100 });
  performance.mark("other", { startTime: 3200 });
  performance.mark("load:built", { startTime: 9000 });
  expect(loading.end()).toBe("files 2.1, built 8.0");
});

it("puts the longest the page stood still first", () => {
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      observe() {}
      disconnect() {}
      takeRecords = () => [
        { startTime: 4000, duration: 900 },
        { startTime: 5000, duration: 39_000 },
      ];
    },
  );
  const loading = watchLoading(1000);
  performance.mark("load:warm", { startTime: 44_500 });
  expect(loading.end()).toBe("stood still 39.0 from 4.0, warm 43.5");
});

it("does without in a browser that can't tell", () => {
  vi.stubGlobal("PerformanceObserver", undefined);
  expect(watchLoading(0).end()).toBe("");
});

it("says how much work the battlefield was, also where it was built before he pressed Play", () => {
  performance.mark("load:built", { startTime: 500 });
  buildNote.text = "build work 4.1, smaller battle 16";
  const loading = watchLoading(1000);
  performance.mark("load:ready", { startTime: 2000 });
  expect(loading.end()).toBe("build work 4.1, smaller battle 16, ready 1.0");
});
