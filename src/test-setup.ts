import { afterAll, beforeAll, vi } from "vitest";
import { AppBase, AppOptions, NullGraphicsDevice } from "playcanvas";
import { buildPendingMaps } from "./lazy-map";

// Real transforms/cloning need an application registry even without WebGL.
// Keep a headless app per test file; never start its browser/render loop.
let app: AppBase;
let assertions: { mockRestore(): void };
beforeAll(() => {
  const report = console.error.bind(console);
  assertions = vi.spyOn(console, "error").mockImplementation((...details: unknown[]) => {
    if (String(details[0]).startsWith("ASSERT FAILED:")) throw new Error("PlayCanvas assertion: " + details.slice(1).join(" "));
    report(...details);
  });
  const device = new NullGraphicsDevice();
  app = new AppBase(device.canvas);
  const options = new AppOptions();
  options.graphicsDevice = device;
  options.devtools = false;
  app.init(options);
});
afterAll(() => {
  try {
    app?.destroy();
  } finally {
    assertions?.mockRestore();
  }
});
// Battlefields are built on first use (src/lazy-map.ts). Tests were written
// when importing a map built it, outside any test's time limit: build the
// ones this file imported before its tests start, as then. A file that checks
// laziness itself sets globalThis.keepMapsLazy.
beforeAll(() => {
  if (!(globalThis as { keepMapsLazy?: boolean }).keepMapsLazy) buildPendingMaps();
}, 300_000);
