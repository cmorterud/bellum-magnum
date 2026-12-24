import { expect, it } from "vitest";
import { blastLooks, BattleFxCore } from "./battle-fx";
import { BurstLights, burstGlow, burstLightRules } from "./burst-light";

const eye = { x: 0, y: 2, z: 0 };

it("flashes, then dies with the fireball", () => {
  const ages = Array.from({ length: 12 }, (_, i) => burstGlow(i / 10));
  expect(ages[0]).toBe(1);
  for (let i = 1; i < ages.length; i++) expect(ages[i]).toBeLessThanOrEqual(ages[i - 1]);
  // Most of the flash is over in a fifth of a second; the fire still glows then.
  expect(burstGlow(0.2)).toBeLessThan(0.5);
  expect(burstGlow(0.4)).toBeGreaterThan(0.1);
  expect(burstGlow(burstLightRules.life - 0.001)).toBeLessThan(0.01);
  expect(burstGlow(burstLightRules.life)).toBe(0);
});

it("lights as far as its shell is heavy, turns from white to orange, and ends", () => {
  const core = new BattleFxCore(() => 0, { quality: "high", night: false, earth: [0.3, 0.25, 0.2] });
  core.blast({ x: 5, y: 0, z: 0 }, "heavy", 1);
  core.blast({ x: 5, y: 0, z: 9 }, "grenade", 2);
  const [first, second] = core.lights.lights(eye);
  expect(first.reach).toBeCloseTo(blastLooks.heavy.flash * burstLightRules.reach + burstLightRules.reachMore);
  expect(second.reach).toBeLessThan(first.reach / 2);
  expect(first.y).toBeGreaterThan(1);
  core.lights.advance(0.3);
  const [later] = core.lights.lights(eye);
  expect(later.r).toBeLessThan(first.r);
  expect(later.b / later.r).toBeLessThan(first.b / first.r / 2);
  core.lights.advance(burstLightRules.life);
  expect(core.lights.lights(eye)).toEqual([]);
});

it("puts what counts most for the man watching first, and forgets the oldest of a barrage", () => {
  const lights = new BurstLights();
  for (let i = 0; i < burstLightRules.most + 4; i++) lights.add({ x: 300 - i * 10, y: 0, z: 0 }, 8);
  const seen = lights.lights(eye);
  expect(seen).toHaveLength(burstLightRules.most);
  expect(seen[0].x).toBe(300 - (burstLightRules.most + 3) * 10);
});

it("throws none for a player who asked for fewer flashes", () => {
  const lights = new BurstLights();
  lights.add(eye, 8);
  lights.calm = true;
  expect(lights.lights(eye)).toEqual([]);
  lights.add(eye, 8);
  lights.calm = false;
  expect(lights.lights(eye)).toHaveLength(1);
});

it("leaves night fields to the lights they have", () => {
  const lights = new BurstLights(true);
  lights.add(eye, 8);
  expect(lights.lights(eye)).toEqual([]);
});
