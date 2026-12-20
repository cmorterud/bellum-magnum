import { expect, it } from "vitest";
import { BattleFxCore, earthTint } from "./battle-fx";
import { earthFallSeconds, earthRainRules, earthRainStrength } from "./earth-rain";

const eye = { x: 0, y: 1.6, z: 0 };

it("brings earth down only from the close shell bursts, more the closer", () => {
  expect(earthRainStrength({ x: 4, y: 0, z: 0 }, eye, "field")).toBeGreaterThan(earthRainStrength({ x: 12, y: 0, z: 0 }, eye, "field"));
  expect(earthRainStrength({ x: earthRainRules.reach.field + 1, y: 0, z: 0 }, eye, "field")).toBe(0);
  expect(earthRainStrength({ x: 2, y: 0, z: 0 }, eye, "grenade")).toBe(0);
  // A heavy shell's earth comes down farther off than a field gun's.
  expect(earthRainStrength({ x: 20, y: 0, z: 0 }, eye, "heavy")).toBeGreaterThan(earthRainStrength({ x: 20, y: 0, z: 0 }, eye, "field"));
  expect(earthFallSeconds(6)).toBeGreaterThan(0.8);
  expect(earthFallSeconds(6)).toBeLessThan(1.3);
  expect(earthFallSeconds(9)).toBeGreaterThan(earthFallSeconds(6));
});

it("drops grit, clods and dust from above all round him, thickest on the burst's side, and the clods lie", () => {
  const c = new BattleFxCore(() => 0, { quality: "high", night: false, earth: earthTint("earth") });
  const burst = { x: 8, y: 0, z: 0 };
  c.earthRain(burst, eye, 1, 3.1);
  const pieces = c.smoke.filter((p) => p.life > 0);
  expect(pieces.length).toBeGreaterThan(80);
  // None of it shows at once: it waits for the column to rise.
  expect(pieces.every((p) => p.age < 0)).toBe(true);
  const falling = pieces.filter((p) => p.gravity > 0);
  expect(falling.every((p) => p.y > earthRainRules.lowest - 0.01)).toBe(true);
  const near = pieces.filter((p) => Math.hypot(p.x - eye.x, p.z - eye.z) <= earthRainRules.far + 1.5);
  expect(near.length).toBe(pieces.length);
  const burstSide = pieces.filter((p) => p.x > 0).length;
  expect(burstSide / pieces.length).toBeGreaterThan(0.6);
  // Nothing has landed at once; after three seconds the clods lie on the ground.
  for (let t = 0; t < 3; t += 1 / 30) c.advance(1 / 30, { x: 0, z: 0 });
  expect(c.smoke.some((p) => p.resting && p.age < p.life)).toBe(true);
});

it("throws less on Low", () => {
  const high = new BattleFxCore(() => 0, { quality: "high", night: false, earth: earthTint("earth") });
  const low = new BattleFxCore(() => 0, { quality: "low", night: false, earth: earthTint("earth") });
  high.earthRain({ x: 5, y: 0, z: 0 }, eye, 1, 1);
  low.earthRain({ x: 5, y: 0, z: 0 }, eye, 1, 1);
  expect(low.smoke.length).toBeLessThan(high.smoke.length * 0.6);
});
