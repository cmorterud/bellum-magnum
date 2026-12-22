import { describe, expect, it } from "vitest";
import { cloakMesh, cloakSheet, underCloak, type CloakDetail } from "./cloak-geometry";
import { cloakArmies, cloakArmyFor, cloakFade, cloakLooks } from "./cloak-look";
import { backKit, factionKit, type KitFaction } from "./soldier-kit";

const triangles = (army: (typeof cloakArmies)[number], detail: CloakDetail) => cloakMesh(army, detail).indices.length / 3;

describe("trench cloak shape", () => {
  it("gives every army a sound mesh at every distance", () => {
    for (const army of cloakArmies)
      for (const detail of ["near", "mid", "far"] as const) {
        const m = cloakMesh(army, detail),
          n = m.positions.length / 3;
        expect(m.normals.length).toBe(n * 3);
        expect(m.uvs.length).toBe(n * 2);
        expect(m.colors.length).toBe(n * 4);
        expect(m.skin.length).toBe(n * 4);
        expect(Math.max(...m.indices)).toBeLessThan(n);
        for (const list of [m.positions, m.normals, m.uvs, m.colors, m.skin]) expect(list.every(Number.isFinite)).toBe(true);
        expect(m.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
      }
  });

  it("stays cheap: a man's cloak near by, at a few steps and as a stand-in", () => {
    for (const army of cloakArmies) {
      expect(triangles(army, "near")).toBeLessThan(2400);
      expect(triangles(army, "mid")).toBeLessThan(700);
      expect(triangles(army, "far")).toBeLessThan(120);
    }
  });

  it("falls clear of the back and leaves the front open", () => {
    for (const army of cloakArmies) {
      const look = cloakLooks[army];
      // Clear of the small of the back in the deepest fold, right down to the hem.
      for (let v = 0.45; v <= 1; v += 0.05)
        for (let u = -0.3; u <= 0.3; u += 0.05) expect(cloakSheet(look, u, v).at[2]).toBeGreaterThan(0.14);
      // The edges stop at his sides, so his arms and rifle are in front of the cloth.
      for (const u of [-1, 1]) expect(cloakSheet(look, u, 0.7).at[2]).toBeGreaterThan(-0.05);
    }
  });

  it("covers the kit on the small of the back and leaves what shows from the front", () => {
    for (const army of ["british", "german", "french", "anzac", "ottoman"] as KitFaction[]) {
      const hidden = factionKit(army, "#777777", "#555555").filter(underCloak);
      for (const kit of hidden) expect(kit.name).toMatch(/spade|back ammunition pouch|scabbard|canteen|bread bag/);
      expect(
        factionKit(army, "#777777", "#555555")
          .filter((k) => k.name === "ammunition pouch")
          .some(underCloak),
      ).toBe(false);
      // The packs it replaces sit where it hangs.
      expect(backKit(army, "#777777").length).toBeGreaterThan(0);
    }
  });

  it("has a cloak for any army, each man's a little different", () => {
    expect(cloakArmyFor("german")).toBe("german");
    expect(cloakArmyFor(undefined)).toBe("training");
    expect(cloakArmyFor("trainingRed")).toBe("training");
    const fades = Array.from({ length: 64 }, (_, i) => cloakFade(i));
    expect(Math.min(...fades)).toBeGreaterThanOrEqual(0.92);
    expect(Math.max(...fades)).toBeLessThanOrEqual(1.08);
    expect(new Set(fades.map((f) => f.toFixed(3))).size).toBeGreaterThan(30);
  });
});
