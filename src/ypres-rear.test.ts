import { describe, expect, it } from "vitest";
import { craterDepth } from "./crater-cover";
import { ctfMap } from "./ctf";
import { blocked, dist, groundHeight, playArea } from "./map";
import { routesJoin } from "./navigation";
import { dominationMap, phaseSpawn } from "./offensive";
import { ordersMap, supportsOrders } from "./orders";
import { layYpres, straightYpres } from "./trench-map";
import { ypresBend } from "./ypres-bend";
import { deeperBy, straightRear, ypresRear } from "./ypres-layout";
import { trenchMap, ypresMap } from "./ypres-map";
import { rearRules } from "./ypres-rear";

const flag = (map: typeof ypresMap, id: string) => map.sectors.find((s) => s.id === id)!;

describe("the ground behind the lines at Ypres", () => {
  it("is what the straight ground of Lights Out does without", () => {
    expect(deeperBy(straightRear)).toEqual({ farms: 0, railway: 0, villages: 0 });
    expect(straightYpres.boxes.some((b) => /^rear-(wall|tree|stump)-/.test(b.id ?? ""))).toBe(false);
    const more = 2 * (ypresRear - straightRear);
    expect(playArea(ypresMap)).toMatchObject({ width: playArea(straightYpres).width + more, depth: playArea(straightYpres).depth });
  });
  it("moves the farms and villages back and leaves the front alone", () => {
    const laying = layYpres(ypresBend, straightRear);
    let step = laying.next();
    while (!step.done) step = laying.next();
    const { trenchMap: short, frontFlags } = step.value,
      stood = (id: string) => frontFlags.find((s) => s.id === id)!;
    for (const id of ["C", "D"]) expect(flag(ypresMap, id)).toMatchObject({ x: stood(id).x, z: stood(id).z });
    expect(trenchMap.terrain!.trenchLines).toEqual(short.terrain!.trenchLines);
    const names = (map: typeof ypresMap) => map.landmarks!.map((l) => l.id + l.name).sort();
    expect(names(trenchMap)).toEqual(names(short));
    expect(trenchMap.pillboxes!.map((b) => b.id)).toEqual(short.pillboxes!.map((b) => b.id));
    // The front pair, the farms, and the village: each a good way behind the last.
    for (const [a, b] of [
      ["D", "F"],
      ["C", "E"],
      ["E", "G"],
      ["F", "G"],
    ])
      expect(dist(flag(ypresMap, a), flag(ypresMap, b)), `${a} to ${b}`).toBeGreaterThan(45);
  });
  it("gives a man somewhere to get down on the way", () => {
    const holes = ypresMap.terrain!.craters.filter((c) => Math.abs(c.x) > rearRules.from);
    expect(holes.length).toBeGreaterThan(24);
    const deep = holes.filter((c) => craterDepth(ypresMap, c, c.radius) > 0.35);
    expect(deep.length).toBeGreaterThan(holes.length * 0.7);
    // The sunken road, against the field either side of it.
    expect(groundHeight(112, 14, ypresMap) - groundHeight(112, 6.5, ypresMap)).toBeGreaterThan(0.6);
  });
  it("lets both sides walk to every flag from wherever they come back, in every mode", () => {
    const even = dominationMap(ypresMap),
      fields = [ypresMap, even, ctfMap(ypresMap), ...(supportsOrders(ypresMap) ? [ordersMap(even)] : [])];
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
