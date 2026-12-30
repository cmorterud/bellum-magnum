import { describe, expect, it } from "vitest";
import { battleModes } from "./battle-modes";
import { everyField } from "./battlefields";
import { wideSpringOffensiveMap } from "./spring-offensive-map";
import { longYpresMap } from "./ypres-map";
import { blocked, dist, groundHeight } from "./map";
import { routesJoin } from "./navigation";

const fields = [...everyField, wideSpringOffensiveMap, longYpresMap]
  .flatMap((f) => battleModes(f).slice(0, 1))
  .filter(({ map }) => map.offensive?.jobPlaces);

describe.each(fields.map(({ map }) => [map.id, map] as const))("%s", (_, map) => {
  const { jobPlaces, guns } = map.offensive!;
  it("has a way to every place a squad may be sent to, and room to stand there", () => {
    for (const at of [...jobPlaces!, ...Object.values(guns ?? {})]) {
      const where = `${at.x},${at.z}`;
      expect(blocked(at.x, at.z, 0.4, map), where).toBe(false);
      expect(routesJoin(at, map.sectors, map), where).toBe(true);
    }
    // Level enough for three men to lie there.
    for (const at of jobPlaces!) {
      const y = groundHeight(at.x, at.z, map),
        level = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].filter((dz) => Math.abs(groundHeight(at.x + dx, at.z + dz, map) - y) < 0.6));
      expect(level.length, `${at.x},${at.z}`).toBeGreaterThanOrEqual(4);
    }
  });
  it("spreads them over the field", () => {
    for (const [i, at] of jobPlaces!.entries()) expect(jobPlaces!.slice(i + 1).every((b) => dist(at, b) > 8)).toBe(true);
    // Every flag has one not far behind it.
    for (const s of map.sectors)
      expect(
        jobPlaces!.some((at) => dist(at, s) < 45),
        s.id,
      ).toBe(true);
  });
});
