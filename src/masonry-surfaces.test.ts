import { expect, it } from "vitest";
import { architecturePixels } from "./architecture-surfaces";
import { brickTexel, concreteTexel, fortStoneTexel, stoneTexel } from "./masonry-surfaces";
import { plainSurface } from "./plain-surfaces";

const walls = { brickTexel, stoneTexel, fortStoneTexel, concreteTexel };

it("draws walls whose picture meets itself on every side", () => {
  for (const [name, at] of Object.entries(walls))
    for (let i = 0; i < 40; i++) {
      const along = (i + 0.37) / 40;
      for (const [u, v] of [
        [0.003, along],
        [along, 0.003],
      ]) {
        const here = at(u, v),
          across = at(u + (u === 0.003 ? 1 : 0), v + (v === 0.003 ? 1 : 0));
        expect(Math.abs(here.h - across.h), `${name} at ${u}, ${v}`).toBeLessThan(0.02);
        for (const c of [0, 1, 2]) expect(Math.abs(here.rgb[c] - across.rgb[c]), `${name} at ${u}, ${v}`).toBeLessThan(0.02);
      }
    }
});

it("keeps the shade in the joints, and the colour that stands in for it from afar", () => {
  for (const kind of ["brick", "stone", "fort-concrete"] as const) {
    const { diffuse } = architecturePixels(kind, 256),
      plain = plainSurface(kind)!.diffuse;
    let sum = 0,
      dark = 0;
    for (let i = 0; i < diffuse.length; i += 4) {
      sum += diffuse[i];
      if (diffuse[i] < plain[0] * 0.7) dark++;
    }
    expect(Math.abs(sum / (diffuse.length / 4) - plain[0]), kind).toBeLessThan(9);
    if (kind !== "fort-concrete") expect(dark / (diffuse.length / 4), kind).toBeGreaterThan(0.05);
  }
});
