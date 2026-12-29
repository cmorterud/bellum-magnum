import { expect, it } from "vitest";
import { comicComposeGLSL } from "./comic-look";
import { printComposeGLSL } from "./print-look";
import { nearestVeils, smokeVeil } from "./smoke-veil";

const cloud = (x: number) => ({ x, y: 0, z: 0, radius: 6, height: 3, density: 1 });

it("draws no keyline, sun or far ink through smoke", () => {
  expect(printComposeGLSL).toContain("edge *= clear.x;");
  expect(printComposeGLSL).toContain("bmPrintFar(depth)) * clear.y");
});

it("draws no sun over a shell's smoke, in either look", () => {
  for (const page of [printComposeGLSL, comicComposeGLSL]) expect(page).toMatch(/bmPrintDisc\(.*clear\.y \* \(1\.0 - bmSunHidden\(/);
});

it("keeps the clouds nearest the eye when more hang than the shaders take", () => {
  const many = Array.from({ length: smokeVeil.most + 5 }, (_, i) => cloud(100 - i * 5));
  const kept = nearestVeils(many, { x: 0, y: 0, z: 0 });
  expect(kept).toHaveLength(smokeVeil.most);
  expect(Math.max(...kept.map((c) => Math.abs(c.x)))).toBeLessThan(100 - 4 * 5);
  const few = [cloud(1)];
  expect(nearestVeils(few, { x: 0, y: 0, z: 0 })).toBe(few);
});
