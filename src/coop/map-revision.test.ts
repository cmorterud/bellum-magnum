import { describe, expect, it, vi } from "vitest";
import { loadCoopBattle } from "./maps";
import { coopMapRevision } from "./protocol";
import type { MapDefinition } from "../map";

// The last bit of a float, flipped: what Safari's Math.sin gives where V8's differs.
function nudged(value: number) {
  const bytes = new Float64Array([value]);
  new BigInt64Array(bytes.buffer)[0] += 1n;
  return bytes[0];
}
function nudgeAll(value: unknown): unknown {
  if (typeof value === "number") return Number.isFinite(value) && value !== 0 ? nudged(value) : value;
  if (Array.isArray(value)) return value.map(nudgeAll);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, nudgeAll(v)]));
  return value;
}

describe("coop map revision", () => {
  // Safari players were refused as "a different game version" (2026-12-19):
  // its maps differed from the Worker's in the last bits of their numbers.
  it("is the same in every engine, whatever their Math functions' last bits", { timeout: 60_000 }, async () => {
    const { map } = await loadCoopBattle("sawmill", "map");
    const copy = nudgeAll(JSON.parse(JSON.stringify(map))) as MapDefinition;
    expect(JSON.stringify(copy)).not.toBe(JSON.stringify(map));
    expect(coopMapRevision(copy)).toBe(coopMapRevision(map));
  });

  it("still changes with a real change to the map", { timeout: 60_000 }, async () => {
    const { map } = await loadCoopBattle("sawmill", "map");
    const copy = JSON.parse(JSON.stringify(map)) as MapDefinition;
    copy.sectors[0].x += 0.5;
    expect(coopMapRevision(copy)).not.toBe(coopMapRevision(map));
  });

  // The first room for Lights Out or Eye in the Sky on a fresh Worker laid its
  // mission on a map not built yet, and refused every player (2026-12-28).
  it.each([
    ["night-raid", "mission"],
    ["spring-offensive", "mission"],
    ["spring-offensive", "domination"],
    ["spring-offensive", "ctf"],
    ["spring-offensive", "orders"],
    ["spring-offensive", "hold"],
  ] as const)("is the same for the first battle on %s (%s) as for the next", { timeout: 60_000 }, async (id, mode) => {
    vi.resetModules();
    const fresh = await import("./maps");
    const first = await fresh.loadCoopBattle(id, mode),
      next = await fresh.loadCoopBattle(id, mode);
    expect(Object.keys(first.map)).toEqual(Object.keys(next.map));
    if (id === "night-raid") expect(coopMapRevision(first.map)).toBe(coopMapRevision(next.map));
  });
});
