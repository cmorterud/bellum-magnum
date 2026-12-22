import { expect, it } from "vitest";
import { coveredWayHome } from "./covered-ways";
import { sawmillMap, sawmillLane, sawmillPlaces } from "./sawmill-map";
import { groundHeight } from "./map";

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
