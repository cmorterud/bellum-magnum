import { expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import { openEdges } from "./broken-boards";
import { springOffensiveMap } from "./spring-offensive-map";

it("tears a ruin's floors where the next bay has gone, and never through its outer walls", () => {
  const map = springOffensiveMap,
    decks = map.boxes.filter(
      (b) => b.architecture?.ruin && b.kind === "wood" && (b.architecture.part === "floor" || b.architecture.part === "ceiling"),
    );
  let torn = 0;
  for (const b of decks) {
    const open = openEdges(map, b),
      house = map.boxes.filter((q) => q.architecture?.building === b.architecture!.building && q.architecture.part === "wall"),
      east = Math.max(...house.map((q) => q.x + q.w / 2)),
      south = Math.max(...house.map((q) => q.z + q.d / 2));
    if (!open.some(Boolean)) continue;
    torn++;
    const whole = architectureGeometry(b, 0),
      broken = architectureGeometry(b, 0, { open }),
      count = (m: typeof whole) => m.reduce((n, s) => n + s.indices.length / 3, 0);
    expect(count(broken)).toBeGreaterThan(count(whole));
    expect(count(broken)).toBeLessThan(count(whole) + 1600);
    let x = 0,
      z = 0;
    for (const m of broken)
      for (let i = 0; i < m.positions.length; i += 3) {
        x = Math.max(x, m.positions[i]);
        z = Math.max(z, m.positions[i + 2]);
      }
    if (open[1]) expect(b.x + x, b.id).toBeLessThan(east + 0.1);
    if (open[3]) expect(b.z + z, b.id).toBeLessThan(south + 0.1);
  }
  expect(torn).toBeGreaterThan(10);
  expect(torn).toBeLessThan(decks.length);
});
