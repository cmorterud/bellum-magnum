import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryRules, artilleryTargetReason, layUncertainty, rangedOn, rangingLeft, rangingRules, requestArtillery } from "./artillery";
import { groundHeight, industrialMap, type MapDefinition } from "./map";
import { requestGasStrike } from "./gas";

// Ranging fire through field glasses (src/field-glasses.ts): single rounds
// that show the battery's error, corrections, then fire for effect.
const open: MapDefinition = {
  ...industrialMap,
  width: 320,
  boxes: [],
  spawn: { blue: { x: -120, z: 0 }, red: { x: 120, z: 0 } },
  scoring: "eliminations",
};
function scene(seed = 12345) {
  const g = new Game(new WorldCollision(open), false, 5000, seed, undefined, { map: open });
  Object.assign(g.players[0], { x: -100, z: 0, y: groundHeight(-100, 0, g.map), protectedUntil: 0 });
  g.artillery.readyAt.red = 1e9;
  g.tick = artilleryRules.initialDelay;
  return g;
}
const mark = { x: -20, z: 0 };
const ranging = { ...mark, ranging: true };
function land(g: Game) {
  for (let i = 0; i < rangingRules.warning + 30; i++) g.step(idle());
}
const miss = (g: Game) => {
  const m = g.artillery.missions.at(-1)!;
  return Math.hypot(m.impacts[0].x - m.target.x, m.impacts[0].z - m.target.z);
};

describe("ranging fire", () => {
  it("fires one round without spending the charge, and the burst is remembered", () => {
    const g = scene(),
      p = g.players[0],
      ready = g.artillery.readyAt.blue;
    expect(requestArtillery(g, p, ranging)).toBe(true);
    const m = g.artillery.missions[0];
    expect(m.ranging).toBe(true);
    expect(m.impacts).toHaveLength(1);
    expect(m.firstImpactAt - g.tick).toBe(rangingRules.warning);
    expect(miss(g)).toBeLessThanOrEqual(rangingRules.error + 0.01);
    expect(g.artillery.readyAt.blue).toBe(ready);
    expect(g.events.find((e) => e.type === "artilleryCall")).toMatchObject({ ranging: true });
    expect(artilleryTargetReason(g, p, ranging)).toBe("Ranging round in the air");
    land(g);
    expect(g.artillery.missions).toHaveLength(0);
    expect(g.artillery.spotting?.blue?.burst).toBeDefined();
    expect(rangedOn(g, "blue", mark)).toBe(true);
    expect(rangedOn(g, "blue", { x: 20, z: 0 })).toBe(false);
  });
  it("closes in on the mark round by round", () => {
    let first = 0,
      third = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const g = scene(seed),
        p = g.players[0];
      requestArtillery(g, p, ranging);
      first += miss(g);
      land(g);
      requestArtillery(g, p, ranging);
      land(g);
      requestArtillery(g, p, ranging);
      third += miss(g);
      land(g);
    }
    expect(third).toBeLessThan(first * 0.4);
  });
  it("gives three rounds, then only fire for effect, which spends the charge and lands on the corrected lay", () => {
    const g = scene(),
      p = g.players[0];
    for (let i = 0; i < rangingRules.rounds; i++) {
      expect(requestArtillery(g, p, ranging)).toBe(true);
      land(g);
    }
    expect(rangingLeft(g, "blue")).toBe(0);
    expect(artilleryTargetReason(g, p, ranging)).toBe("No ranging rounds left: fire for effect");
    expect(layUncertainty(g, "blue", mark)).toBeLessThan(rangingRules.error / 2);
    expect(requestArtillery(g, p, mark)).toBe(true);
    const m = g.artillery.missions[0];
    expect(m.ranging).toBeUndefined();
    expect(m.impacts).toHaveLength(artilleryRules.shellCount);
    expect(g.artillery.readyAt.blue).toBe(g.tick + artilleryRules.cooldown);
    expect(g.artillery.spotting?.blue).toBeUndefined();
  });
  it("needs a ready battery, and the battery stands down if ranging never ends in fire for effect", () => {
    const g = scene(),
      p = g.players[0];
    g.tick = 10;
    expect(artilleryTargetReason(g, p, ranging)).toBe("Artillery is reloading");
    g.tick = artilleryRules.initialDelay;
    requestArtillery(g, p, ranging);
    const at = g.tick;
    while (g.tick < at + rangingRules.forget + 2) g.step(idle());
    expect(g.artillery.spotting?.blue).toBeUndefined();
    expect(g.artillery.readyAt.blue).toBeGreaterThan(g.tick);
  });
  it("reaches anything the glasses see, while a map sector stays within 70 m", () => {
    const g = scene(),
      p = g.players[0];
    const far = { x: 40, z: 0 };
    expect(artilleryTargetReason(g, p, far)).toBeNull();
    expect(artilleryTargetReason(g, p, { ...far, area: true })).toContain("70 m");
    expect(artilleryTargetReason(g, p, { ...far, area: true, ranging: true })).toBe("Range from the field glasses");
  });
  it("gives a bot's call a ranging round ahead of its salvo, without the bot ranging", () => {
    const g = scene(),
      bot = g.players[0];
    Object.assign(bot, { x: -60, y: groundHeight(-60, 0, g.map) });
    g.humanPlayerIds.length = 0;
    const draws = g.random.bind(g);
    let random = 0;
    g.random = () => (random++, draws());
    expect(requestArtillery(g, bot, { x: -10, z: 0, ranging: true })).toBe(true);
    // The round comes from the mission's own hash: the salvo draws what it always did.
    expect(random).toBe(artilleryRules.shellCount * 2);
    const m = g.artillery.missions[0];
    expect(m.ranging).toBeUndefined();
    expect(m.sighter).toBe(true);
    expect(m.impacts).toHaveLength(artilleryRules.shellCount + 1);
    const off = Math.hypot(m.impacts[0].x + 10, m.impacts[0].z);
    expect(off).toBeGreaterThan(rangingRules.error * 0.4 - 0.01);
    expect(off).toBeLessThanOrEqual(rangingRules.error + 0.01);
    // The salvo is laid as after one ranging round: 40% of that miss and a little more.
    expect(m.uncertainty).toBeGreaterThan(0);
    expect(m.uncertainty).toBeLessThanOrEqual(off * rangingRules.keep + rangingRules.settle + 0.01);
    expect(m.impactOffsets[0]).toBe(0);
    expect(Math.min(...m.impactOffsets.slice(1))).toBeGreaterThanOrEqual(rangingRules.botLead);
    // The ranging round lands alone first, then the salvo.
    const bursts: number[] = [];
    for (let i = 0; i < artilleryRules.warning + rangingRules.botLead + artilleryRules.barrageDuration + 60; i++) {
      g.step(idle());
      for (const e of g.events) if (e.type === "artilleryImpact" && e.mission === m.id) bursts.push(g.tick);
    }
    expect(bursts).toHaveLength(artilleryRules.shellCount + 1);
    expect(bursts[1] - bursts[0]).toBeGreaterThanOrEqual(rangingRules.botLead - 30);
  });
  it("lays gas through the glasses with what ranging taught the battery", () => {
    const g = scene(),
      p = g.players[0];
    requestArtillery(g, p, ranging);
    land(g);
    expect(requestGasStrike(g, p, mark)).toBe(true);
    expect(g.artillery.spotting?.blue).toBeUndefined();
    const cloud = g.gas.clouds.at(-1)!;
    expect(Math.hypot(cloud.x - mark.x, cloud.z - mark.z)).toBeLessThan(rangingRules.error);
  });
});
