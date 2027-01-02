import { expect, it } from "vitest";
import { coveredWayHome } from "./covered-ways";
import { sawmillMap, sawmillLane, sawmillPlaces } from "./sawmill-map";
import { groundHeight, type MapDefinition } from "./map";
import { pathfind } from "./navigation";
import { ypresMap } from "./ypres-map";
import { verdunOffensiveMap } from "./verdun-map";
import { gallipoliMap } from "./gallipoli-map";
import { fortVauxMap } from "./fort-vaux-map";
import { coveredApproach } from "./ai/section";
import { phaseSpawn } from "./offensive";

const home = { blue: sawmillPlaces.flag, red: { x: -sawmillPlaces.flag.x, z: -sawmillPlaces.flag.z } };

it("brings a carrier home along his own side's lane, bend by bend, and then straight to the stand", () => {
  for (const team of ["blue", "red"] as const) {
    let p = { ...home[team === "blue" ? "red" : "blue"] },
      walked = 0;
    const bends: string[] = [];
    for (let i = 0; i < 1000; i++) {
      const goal = coveredWayHome(sawmillMap, team, p, home[team]) ?? home[team],
        d = Math.hypot(goal.x - p.x, goal.z - p.z);
      const key = `${goal.x},${goal.z}`;
      if (bends.at(-1) !== key) bends.push(key);
      if (d < 1) break;
      p = { x: p.x + (goal.x - p.x) / d, z: p.z + (goal.z - p.z) / d };
      walked++;
      // The north lane is Blue's way home, the south lane Red's.
      if (Math.abs(p.x) < 60) expect(Math.sign(p.z)).toBe(team === "blue" ? -1 : 1);
    }
    expect(Math.hypot(p.x - home[team].x, p.z - home[team].z)).toBeLessThan(1.5);
    // Never doubling back to a bend, and not much further than the straight line.
    expect(new Set(bends).size).toBe(bends.length);
    expect(walked).toBeLessThan(282 * 1.4);
  }
});

it("goes straight home from too far off the lane, and on maps without one", () => {
  expect(coveredWayHome(sawmillMap, "blue", { x: -60, z: 30 }, home.blue)).toBeUndefined();
  expect(coveredWayHome({ spawn: sawmillMap.spawn }, "blue", home.red, home.blue)).toBeUndefined();
});

it("sinks the lane below the valley floor beside it for most of its length", () => {
  let deep = 0,
    all = 0;
  for (let i = 1; i < sawmillLane.length; i++)
    for (let t = 0; t < 1; t += 0.1) {
      const a = sawmillLane[i - 1],
        b = sawmillLane[i],
        x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t;
      all++;
      if (groundHeight(x, z + 7, sawmillMap) - groundHeight(x, z, sawmillMap) > 1.1) deep++;
    }
  expect(deep / all).toBeGreaterThan(0.7);
});

// The flags an attack used to break at, since every man came at them from straight in
// front: a way round each has to be there, and be one a squad would take (2027-01-02).
const roundFlags: [string, MapDefinition, string[]][] = [
  ["Ypres", ypresMap, ["E", "F", "G"]],
  ["Verdun", verdunOffensiveMap, ["C", "D", "E", "F"]],
  ["Gallipoli", gallipoliMap, ["F", "G", "H"]],
  ["Fort Vaux", fortVauxMap, ["A", "C"]],
];
it.each(roundFlags)(
  "gives the attack on %s a way round the flags it used to break at",
  (_, map, flags) => {
    const attacker = map.offensive!.attacker;
    for (const id of flags) {
      const flag = map.sectors.find((s) => s.id === id)!,
        phase = map.offensive!.phases.findIndex((p) => p.flags.includes(id)),
        from = phaseSpawn(map, phase, attacker);
      // From one end or the other of the line the attack comes back along.
      const line = [-60, -40, -20, 0, 20, 40, 60].filter((z) => coveredApproach(map.coveredWays!, { x: from.x, z }, flag));
      expect(line.length, id).toBeGreaterThan(0);
    }
    // It can be walked from end to end, without leaving it for the open.
    for (const way of map.coveredWays!) {
      let length = 0;
      for (let i = 1; i < way.length; i++) length += Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z);
      let walked = 0,
        at = way[0];
      for (const p of pathfind(way[0], way.at(-1)!, map)) {
        walked += Math.hypot(p.x - at.x, p.z - at.z);
        at = p;
      }
      expect(Math.hypot(at.x - way.at(-1)!.x, at.z - way.at(-1)!.z)).toBeLessThan(3);
      expect(walked).toBeLessThan(length * 1.35);
    }
  },
  120_000,
);

it.each(roundFlags.slice(0, 3))("hides a walking man along most of the ways round on %s", (_, map) => {
  for (const [n, way] of map.coveredWays!.entries()) {
    // The ledge round the Nek at Gallipoli has a cliff above it and a drop below.
    const ledge = map === gallipoliMap && !n;
    let hidden = 0,
      all = 0;
    for (let i = 1; i < way.length; i++) {
      const a = way[i - 1],
        b = way[i],
        length = Math.hypot(b.x - a.x, b.z - a.z);
      for (let d = 0; d < length; d += 3) {
        const x = a.x + ((b.x - a.x) * d) / length,
          z = a.z + ((b.z - a.z) * d) / length,
          here = groundHeight(x, z, map),
          bank = (side: number) =>
            Math.max(
              ...[4, 7, 10, 13].map((o) => groundHeight(x - ((b.z - a.z) / length) * o * side, z + ((b.x - a.x) / length) * o * side, map)),
            ) - here;
        all++;
        if ((ledge ? Math.max : Math.min)(bank(1), bank(-1)) > 1.2) hidden++;
      }
    }
    expect(hidden / all, `${way[0].x},${way[0].z}`).toBeGreaterThan(0.6);
  }
});
