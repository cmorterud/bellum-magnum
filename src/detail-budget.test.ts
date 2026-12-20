import { describe, expect, it } from "vitest";
import { blobGrowth, castReach, contactBlobRules } from "./engine/render/contact-blobs";
import { modelDetailRules, nearCascades, nearShadowForest, soldierPartCastsShadow, standInKeeps, viewDistanceScale } from "./detail-budget";
import { standInRules } from "./soldier-standins";

describe("detail budget", () => {
  it("keeps full soldiers in the near two cascades and small kit out of shadows", () => {
    expect(nearCascades).toBe(3);
    expect(soldierPartCastsShadow("brass cartridge and 4 more")).toBe(false);
    expect(soldierPartCastsShadow("team armband")).toBe(false);
    expect(soldierPartCastsShadow("mud")).toBe(false);
    expect(soldierPartCastsShadow("upper body")).toBe(true);
    expect(soldierPartCastsShadow("receiver and 6 more")).toBe(true);
    expect(soldierPartCastsShadow("thigh")).toBe(true);
    expect(nearShadowForest.has("limbs")).toBe(true);
    expect(nearShadowForest.has("crown")).toBe(false);
    expect(nearShadowForest.has("trunk")).toBe(false);
  });

  it("leaves weapon detail out of stand-ins but keeps the rifle and kit", () => {
    expect(standInKeeps("bolt body and 2 more")).toBe(false);
    expect(standInKeeps("brass cartridge")).toBe(false);
    expect(standInKeeps("receiver and 6 more")).toBe(true);
    expect(standInKeeps("wooden stock and 3 more")).toBe(true);
    expect(standInKeeps("team armband")).toBe(true);
  });

  it("switches the torso to its far model before the stand-ins take over", () => {
    expect(modelDetailRules.leave).toBeLessThan(modelDetailRules.enter);
    expect(modelDetailRules.enter).toBeLessThan(standInRules.leave);
    expect(viewDistanceScale(70)).toBeCloseTo(1);
    expect(100 * viewDistanceScale(12)).toBeLessThan(modelDetailRules.enter);
  });
});

describe("contact blob cast", () => {
  it("grows over a caster's own band", () => {
    expect(blobGrowth(30, 120, 35, 40)).toBe(0);
    expect(blobGrowth(37.5, 120, 35, 40)).toBeCloseTo(0.5);
    expect(blobGrowth(45, 120, 35, 40)).toBe(1);
  });

  it("stretches away from a low sun, capped, and not under a high one", () => {
    const low = castReach(1.7, { x: 0.96, y: -0.28, z: 0 });
    expect(low.reach).toBe(contactBlobRules.maxReach);
    expect(low.heading).toBeCloseTo(Math.PI / 2);
    const high = castReach(1.7, { x: 0.5, y: -0.866, z: 0 });
    expect(high.reach).toBeCloseTo(1.7 * Math.tan(Math.PI / 6), 2);
    expect(castReach(1.7, { x: 0, y: -1, z: 0 }).reach).toBe(0);
    expect(castReach(1.7, { x: 0.9, y: 0.1, z: 0.4 }).reach).toBe(0);
  });
});
