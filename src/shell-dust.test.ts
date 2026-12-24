import { describe, expect, it } from "vitest";
import { artilleryRules, layMission } from "./artillery";
import { BattleFxCore } from "./battle-fx";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { testYard, type MapDefinition } from "./map";
import { dustDensity, dustShare, shellDustRules } from "./shell-dust";
import { Game } from "./simulation";
import { smokeBlocks } from "./smoke";

const field: MapDefinition = {
  ...testYard,
  boxes: [],
  spawn: { blue: { x: -40, z: 0 }, red: { x: 40, z: 0 } },
};
const eye = (x: number, z: number, y = 1.6) => ({ x, y, z });
const sight = (burstTicksAgo: number, map = field) => ({
  tick: 1000,
  map,
  smokeClouds: [],
  artillery: { reports: [{ mission: 1, at: { x: 0, z: 0 }, tick: 1000 - burstTicksAgo }] },
});

describe("shell dust", () => {
  it("hides what is behind it, from both sides alike, for about three seconds", () => {
    expect(smokeBlocks(sight(20), eye(-20, 0), eye(20, 0))).toBe(true);
    expect(smokeBlocks(sight(20), eye(20, 0), eye(-20, 0))).toBe(true);
    expect(smokeBlocks(sight(0), eye(-20, 0), eye(20, 0))).toBe(false);
    expect(smokeBlocks(sight(shellDustRules.lifetime), eye(-20, 0), eye(20, 0))).toBe(false);
    expect(shellDustRules.lifetime / 30).toBe(3);
    expect(dustDensity(-5)).toBe(0);
  });

  it("is low and local", () => {
    // Past its side, over the top, and short of it.
    expect(smokeBlocks(sight(20), eye(-20, 5), eye(20, 5))).toBe(false);
    expect(smokeBlocks(sight(20), eye(-20, 0, 4), eye(20, 0, 4))).toBe(false);
    expect(smokeBlocks(sight(20), eye(-20, 0), eye(-6, 0))).toBe(false);
    // Two men in it at arm's length still see each other.
    expect(smokeBlocks(sight(20), eye(-0.5, 0), eye(0.5, 0))).toBe(false);
  });

  it("is thinner on ground sodden by rain", () => {
    const wet = { ...field, id: "trenches" as const };
    expect(dustShare(wet)).toBeLessThan(dustShare(field));
    // Near its edge the wet one can be seen through.
    expect(smokeBlocks(sight(20), eye(-20, 3.9), eye(20, 3.9))).toBe(true);
    expect(smokeBlocks(sight(20, wet), eye(-20, 3.9), eye(20, 3.9))).toBe(false);
  });

  it("rises from each shell of a strike and is gone soon after the last", () => {
    const g = new Game(new WorldCollision(field), false, 5000, 1, undefined, { map: field, ambientArtillery: false });
    layMission(g, { actor: 0, team: "blue", target: { x: 0, z: 0 }, radius: 0.1 });
    const over = () => smokeBlocks(g, eye(-20, 0), eye(20, 0));
    let seen = 0;
    for (let i = 0; i < artilleryRules.warning; i++) {
      g.step(idle());
      if (over()) seen++;
    }
    expect(seen).toBe(0);
    for (let i = 0; i < artilleryRules.barrageDuration; i++) {
      g.step(idle());
      if (over()) seen++;
    }
    expect(seen).toBeGreaterThan(90);
    for (let i = 0; i < shellDustRules.lifetime + 30; i++) g.step(idle());
    expect(over()).toBe(false);
  });

  it("is drawn inside the shape that hides, and cleared with it", () => {
    const fx = new BattleFxCore(() => 0, { quality: "high", night: false, earth: [0.3, 0.25, 0.2] });
    fx.shellDust({ x: 0, y: 0, z: 0 }, 1, 5);
    const dry = fx.smoke.length;
    expect(dry).toBeLessThanOrEqual(12);
    for (let i = 0; i < 45; i++) fx.advance(1 / 30, { x: 0, z: 0 });
    for (const p of fx.smoke) {
      expect(Math.hypot(p.x, p.z)).toBeLessThan(shellDustRules.radius);
      expect(p.y).toBeLessThan(shellDustRules.height + 0.6);
    }
    for (let i = 0; i < 50; i++) fx.advance(1 / 30, { x: 0, z: 0 });
    expect(fx.smoke.filter((p) => p.age < p.life)).toHaveLength(0);
    const wet = new BattleFxCore(() => 0, { quality: "high", night: false, earth: [0.3, 0.25, 0.2] });
    wet.shellDust({ x: 0, y: 0, z: 0 }, 0.6, 5);
    expect(wet.smoke.length).toBeLessThan(dry);
  });
});
