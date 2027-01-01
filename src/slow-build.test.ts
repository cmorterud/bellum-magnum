import { expect, it } from "vitest";
import { fields } from "./site/catalogue";
import { builtFast, foundSlowProcessor, lighterAddress, slowBuildMs, slowProcessor } from "./slow-build";

const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
  firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0",
  limit = slowBuildMs["spring-offensive"],
  given = new URLSearchParams("map=spring-offensive&style=comic&play=1&given=1");

it("sends a newcomer on a slow processor to Railhead, with what else the address asked for", () => {
  expect(lighterAddress(given, limit, chrome)?.toString()).toBe("map=railhead&style=comic&play=1&given=slow");
  expect(lighterAddress(given, limit - 1, chrome)).toBeUndefined();
});

it("never sends him on twice, nor from a map he picked", () => {
  expect(lighterAddress(lighterAddress(given, limit, chrome)!, 60_000, chrome)).toBeUndefined();
  expect(lighterAddress(new URLSearchParams("map=spring-offensive&play=1"), 60_000, chrome)).toBeUndefined();
});

it("does not go by Firefox's time", () => {
  expect(lighterAddress(given, 60_000, firefox)).toBeUndefined();
});

it("names real battlefields", () => {
  for (const id of Object.keys(slowBuildMs)) expect(fields.map((f) => f.id)).toContain(id);
});

it("remembers a slow processor until a big map is built fast", () => {
  const kept = new Map<string, string>(),
    store = { get: (key: string) => kept.get(key) ?? null, set: (key: string, value: string) => (kept.set(key, value), true) };
  expect(slowProcessor(store)).toBe(false);
  builtFast("spring-offensive", 100, chrome, store);
  expect(kept.size).toBe(0);
  foundSlowProcessor(store);
  // Neither a small map, nor a slow build, nor Firefox's time says otherwise.
  builtFast("railhead", 100, chrome, store);
  builtFast("spring-offensive", limit, chrome, store);
  builtFast("spring-offensive", 100, firefox, store);
  expect(slowProcessor(store)).toBe(true);
  builtFast("spring-offensive", limit - 1, chrome, store);
  expect(slowProcessor(store)).toBe(false);
});
