import { describe, expect, it } from "vitest";
import { craterDepth } from "./crater-cover";
import { ctfMap } from "./ctf";
import { blocked, dist, groundHeight, playArea } from "./map";
import { routesJoin } from "./navigation";
import { dominationMap, phaseSpawn } from "./offensive";
import { ordersMap, supportsOrders } from "./orders";
import { wideFlagsOf } from "./wide-flags";
import { deeperBy, longYpresRear, ypresRear } from "./ypres-layout";
import { longYpresMap as long, ypresMap } from "./ypres-map";
import { rearRules } from "./ypres-rear";

const flag = (map: typeof long, id: string) => map.sectors.find((s) => s.id === id)!;

describe("the longer Ypres", () => {
  it("is what the trial link plays, and leaves today's as it is", () => {
    expect(wideFlagsOf(ypresMap)).toBe(long);
    expect(deeperBy(ypresRear)).toEqual({ farms: 0, railway: 0, villages: 0 });
    expect(ypresMap.boxes.some((b) => /^rear-(wall|tree|stump)-/.test(b.id ?? ""))).toBe(false);
  });
  it("puts all its new ground behind the lines", () => {
    const more = 2 * (longYpresRear - ypresRear);
    expect(playArea(long)).toMatchObject({ width: playArea(ypresMap).width + more, depth: playArea(ypresMap).depth });
    for (const id of ["K", "C", "D"]) expect(flag(long, id)).toMatchObject({ x: flag(ypresMap, id).x, z: flag(ypresMap, id).z });
    expect(long.terrain!.trenchLines).toEqual(ypresMap.terrain!.trenchLines);
    // The front pair, the farms, and the village: each a good way behind the last.
    for (const [a, b] of [
      ["D", "F"],
      ["C", "E"],
      ["E", "G"],
      ["F", "G"],
    ])
      expect(dist(flag(long, a), flag(long, b)), `${a} to ${b}`).toBeGreaterThan(dist(flag(ypresMap, a), flag(ypresMap, b)) + 7);
  });
  it("has every building today's has, at its own distance", () => {
    const names = (map: typeof long) => map.landmarks!.map((l) => l.id + l.name).sort();
    expect(names(long)).toEqual(names(ypresMap));
    expect(long.pillboxes!.map((b) => b.id)).toEqual(ypresMap.pillboxes!.map((b) => b.id));
  });
  it("gives a man somewhere to get down on the way", () => {
    const holes = long.terrain!.craters.filter((c) => Math.abs(c.x) > rearRules.from);
    expect(holes.length).toBeGreaterThan(24);
    const deep = holes.filter((c) => craterDepth(long, c, c.radius) > 0.35);
    expect(deep.length).toBeGreaterThan(holes.length * 0.7);
    // The sunken road, against the field either side of it.
    expect(groundHeight(112, 14, long) - groundHeight(112, 6.5, long)).toBeGreaterThan(0.6);
  });
  it("lets both sides walk to every flag from wherever they come back, in every mode", () => {
    const even = dominationMap(long),
      fields = [long, even, ctfMap(long), ...(supportsOrders(long) ? [ordersMap(even)] : [])];
    for (const map of fields) {
      const starts = map.offensive
        ? // The British first come up in their trenches, not at the point itself.
          [map.spawn.blue, ...map.offensive.phases.flatMap((_, i) => [phaseSpawn(map, i, i ? "blue" : "red"), phaseSpawn(map, i, "red")])]
        : Object.values(map.spawn);
      for (const s of map.sectors) expect(blocked(s.x, s.z, 0.4, map), s.name).toBe(false);
      for (const at of starts) expect(routesJoin(at, map.sectors, map), `${at.x},${at.z}`).toBe(true);
    }
  }, 120_000);
});
