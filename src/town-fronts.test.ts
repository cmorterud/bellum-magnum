import { expect, it } from "vitest";
import { architectureGeometry } from "./architecture-geometry";
import type { Box } from "./map";
import { letteringStrokes, letteringWidth } from "./sign-letters";
import { villageMap } from "./village-map";

const walls = villageMap.boxes.filter((b) => b.architecture?.part === "wall");

it("dresses every house front within reach of the wall that stops the bullets", () => {
  const fronts = walls.filter((b) => b.architecture!.facade && !b.architecture!.facade.arched);
  expect(fronts.length).toBeGreaterThan(100);
  for (const b of fronts) {
    const alongX = b.w > b.d,
      reach = alongX ? 2 : 0,
      half = Math.min(b.w, b.d) / 2;
    let low = 0,
      high = 0,
      count = 0;
    for (const m of architectureGeometry(b, 0)) {
      count += m.indices.length / 3;
      for (let i = 0; i < m.positions.length; i += 3) {
        const out = Math.abs(m.positions[i + reach]) - half;
        if (m.positions[i + 1] + b.h / 2 < 1.8) low = Math.max(low, out);
        else high = Math.max(high, out);
      }
    }
    // Below a man's head nothing stands out that would look like cover.
    expect(low, b.id).toBeLessThan(0.35);
    expect(high, b.id).toBeLessThan(1.4);
    expect(count, b.id).toBeLessThan(4500);
  }
});
it("takes a window or a stretch of wallpaper away with the hole blown through it", () => {
  const front = walls.find((b) => b.architecture!.facade && !b.architecture!.facade.back && !b.architecture!.facade.arched)!,
    glass = (b: Box) => architectureGeometry(b, 0).find((m) => m.surface === "glass")!.indices.length;
  const length = Math.max(front.w, front.d);
  const holed: Box = {
    ...front,
    architecture: { ...front.architecture!, holes: [{ u: length / 3, v: front.h * 0.75, r: 1, s: 5 }] },
  };
  expect(glass(holed)).toBeLessThan(glass(front));
});
it("letters every sign on the maps, and keeps an unknown character as a space", () => {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&.'-") expect(letteringStrokes(c).length, c).toBeGreaterThan(0);
  expect(letteringStrokes(" ")).toHaveLength(0);
  expect(letteringWidth("MONS CAFE")).toBeGreaterThan(letteringWidth("MONS"));
});
