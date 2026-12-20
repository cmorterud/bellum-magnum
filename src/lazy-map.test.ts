import { describe, expect, it } from "vitest";
import { builtMaps, lazyMap, mapPending, onceWork, prepareMap } from "./lazy-map";
import type { MapDefinition } from "./map";
import { finish } from "./engine/sliced-work";
// This file checks what stays unbuilt (src/test-setup.ts).
(globalThis as { keepMapsLazy?: boolean }).keepMapsLazy = true;

const plain = (): MapDefinition => ({
  id: "verdun",
  name: "Test",
  width: 10,
  depth: 20,
  navSpacing: 4,
  spawn: { blue: { x: 0, z: 0 }, red: { x: 1, z: 0 } },
  sectors: [],
  boxes: [],
});

describe("lazyMap", () => {
  it("builds once, on the first field that is not in its head", () => {
    let builds = 0;
    const map = lazyMap({ id: "verdun", name: "Test" }, () => {
      builds++;
      return plain();
    });
    expect(map.id).toBe("verdun");
    expect(map.name).toBe("Test");
    expect(builds).toBe(0);
    expect(mapPending(map)).toBe(true);
    expect(map.width).toBe(10);
    expect(map.depth).toBe(20);
    expect(builds).toBe(1);
    expect(mapPending(map)).toBe(false);
    expect(builtMaps()).toContain("verdun");
  });
  it("keeps fields a build leaves out absent, and copies through spreads", () => {
    const map = lazyMap({ id: "verdun", name: "Test" }, plain);
    const copy = { ...map, name: "Copy" };
    expect(copy.width).toBe(10);
    expect(copy.name).toBe("Copy");
    expect("terrain" in map).toBe(false);
    expect(Object.keys(map).sort()).toEqual(Object.keys(plain()).sort());
  });
  it("writes the same JSON built or not, in the built map's key order", () => {
    const reversed = () => Object.fromEntries(Object.entries(plain()).reverse()) as unknown as MapDefinition;
    const unbuilt = lazyMap({ id: "verdun", name: "Test" }, reversed),
      built = lazyMap({ id: "verdun", name: "Test" }, reversed);
    void built.width;
    expect(JSON.stringify(unbuilt)).toBe(JSON.stringify(built));
    expect(JSON.stringify(unbuilt)).toBe(JSON.stringify(Object.assign({ id: "verdun", name: "Test" }, reversed())));
    expect(Object.keys(built)).not.toContain("toJSON");
  });
  it("takes writes before and after the build", () => {
    const map = lazyMap({ id: "verdun", name: "Test" }, plain);
    map.homesHeld = true;
    expect(map.homesHeld).toBe(true);
    expect(map.width).toBe(10);
  });
  it("refuses a head that does not match the built map", () => {
    const map = lazyMap({ id: "verdun", name: "Wrong" }, plain);
    expect(() => map.width).toThrow(/head/);
  });
});

describe("sliced builds", () => {
  const sliced = (log: string[]) =>
    function* () {
      log.push("start");
      yield "half";
      log.push("end");
      return plain();
    };
  it("prepareMap builds a job in slices, then reads are plain", async () => {
    const log: string[] = [];
    const map = lazyMap({ id: "verdun", name: "Test" }, sliced(log));
    await prepareMap(map, { budgetMs: 0 });
    expect(log).toEqual(["start", "end"]);
    expect(mapPending(map)).toBe(false);
    expect(map.width).toBe(10);
  });
  it("a read part-way through finishes the same run", async () => {
    const log: string[] = [];
    const map = lazyMap({ id: "verdun", name: "Test" }, sliced(log));
    const preparing = prepareMap(map, { budgetMs: 0, pause: () => Promise.resolve() });
    expect(map.depth).toBe(20);
    await preparing;
    expect(log).toEqual(["start", "end"]);
  });
  it("onceWork runs its job once for every caller", () => {
    let runs = 0;
    const shared = onceWork(function* () {
      runs++;
      yield;
      return 7;
    });
    const a = shared();
    a.next();
    expect(finish(shared())).toBe(7);
    expect(a.next()).toEqual({ done: true, value: 7 });
    expect(finish(shared())).toBe(7);
    expect(runs).toBe(1);
  });
});

describe("the briefing", () => {
  it("lays out no battlefield to list them", async () => {
    const { battlefields } = await import("./battlefields");
    const { battlefieldCard } = await import("./battlefield-info");
    const { modeNames } = await import("./fronts-map");
    const { armyFields, armyIds } = await import("./armies");
    for (const army of armyIds) armyFields(army).map((map) => map.name);
    const { teamSizeLine } = await import("./battlefield-info");
    for (const map of battlefields) {
      battlefieldCard(map, `?map=${map.id}`);
      teamSizeLine(map);
      modeNames(map);
    }
    const heavy = ["trenches", "night-raid", "village", "verdun", "spring-offensive", "gallipoli", "headland"];
    expect(battlefields.filter((m) => heavy.includes(m.id) && !mapPending(m)).map((m) => m.id)).toEqual([]);
  });
});
