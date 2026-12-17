import { describe, expect, it } from "vitest";
import {
  cloudBanks,
  cloudRules,
  fallRules,
  raidFighters,
  raidFlak,
  raidGunfire,
  raidRounds,
  raidRules,
  sisterFireSites,
  sisterPoses,
} from "./zeppelin-raid";
import { hullRadius, zeppelinHull, zeppelinMap } from "./zeppelin-map";
import { airshipModel, hullSkin, longitudinals, lowerSkin, tailSurfaces, upperSkin } from "./zeppelin-geometry";
import { puffPixels } from "./zeppelin-raid-view";

const offAxis = (p: { x: number; y: number; z: number }) => Math.hypot(p.y - zeppelinHull.axis, p.z) - hullRadius(p.x);

describe("French scouts round the Zeppelin", () => {
  it("make passes all match, never through the hull, the same for every client", () => {
    let seen = 0,
      closest = Infinity;
    for (let t = 0; t < 900; t += 0.25) {
      for (const p of raidFighters(t)) {
        seen++;
        closest = Math.min(closest, offAxis(p));
        expect(offAxis(p)).toBeGreaterThan(raidRules.clearance - 1);
      }
    }
    expect(seen).toBeGreaterThan(500);
    // Some passes come close enough to see the pilot.
    expect(closest).toBeLessThan(25);
    expect(raidFighters(123.4)).toEqual(raidFighters(123.4));
  });
  it("fire tracer at the hull in bursts; no round is drawn inside the skin", () => {
    let rounds = 0,
      shots = 0;
    for (let t = 0; t < 600; t += 0.1) {
      for (const r of raidRounds(t)) {
        rounds++;
        expect(offAxis(r)).toBeGreaterThan(0.2);
        expect(Math.hypot(r.dx, r.dy, r.dz)).toBeCloseTo(1, 5);
      }
      shots += raidGunfire(t, t + 0.1).length;
    }
    expect(rounds).toBeGreaterThan(200);
    expect(shots).toBeGreaterThan(100);
  });
});

describe("Archie through the match", () => {
  it("starts after the opening barrage, keeps going, and bursts well clear of the hull", () => {
    const standTo = 360,
      bursts = raidFlak(0, 30 * 600, standTo);
    expect(bursts.length).toBeGreaterThan(40);
    expect(Math.min(...bursts.map((b) => b.tick))).toBeGreaterThan(standTo);
    for (const b of bursts) expect(offAxis(b)).toBeGreaterThanOrEqual(raidRules.flakClearance - 0.01);
    expect(raidFlak(3000, 4000, standTo)).toEqual(bursts.filter((b) => b.tick >= 3000 && b.tick <= 4000));
  });
});

describe("the raid's other airships", () => {
  it("hold station until L 44 is hit, which burns stern first, stands on its tail and falls out of sight", () => {
    const before = sisterPoses(fallRules.hit - 1);
    expect(before.map((p) => p.name)).toEqual(["L 45", "L 44", "L 50", "L 52"]);
    for (const p of before) {
      expect(p.fire).toBe(0);
      expect(p.visible).toBe(true);
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(150);
    }
    expect(sisterFireSites(before[1])).toEqual([]);
    const early = sisterPoses(fallRules.hit + 2)[1],
      sites = sisterFireSites(early);
    expect(sites.length).toBeGreaterThan(0);
    // Only the stern has caught yet.
    expect(Math.max(...sites.map((s) => s.x))).toBeLessThan(early.x);
    const tipped = sisterPoses(fallRules.hit + 30)[1];
    expect(tipped.pitch).toBeGreaterThan(0.8);
    expect(tipped.y).toBeLessThan(early.y - 100);
    expect(sisterFireSites(tipped).length).toBe(11);
    const gone = sisterPoses(fallRules.hit + 90)[1];
    expect(gone.visible).toBe(false);
    // The others never burn.
    for (const p of sisterPoses(fallRules.hit + 30)) if (p.name !== "L 44") expect(p.fire).toBe(0);
  });
});

describe("cloud streaming past", () => {
  it("moves aft at the ship's way, wraps round, and never touches the hull", () => {
    const a = cloudBanks(10),
      b = cloudBanks(11);
    expect(a).toHaveLength(cloudRules.banks);
    let moved = 0;
    for (let i = 0; i < a.length; i++) if (Math.abs(b[i].x - a[i].x - -cloudRules.speed) < 1e-6) moved++;
    expect(moved).toBeGreaterThan(cloudRules.banks - 3);
    for (let t = 0; t < 600; t += 7)
      for (const c of cloudBanks(t)) {
        expect(Math.abs(c.x)).toBeLessThanOrEqual(cloudRules.loop / 2);
        const level = Math.abs(c.y - zeppelinHull.axis) < c.size * 0.6 + zeppelinHull.radius;
        if (level) expect(Math.abs(c.z) - c.size).toBeGreaterThan(cloudRules.inner - 1);
      }
    const puff = puffPixels(16);
    expect(puff[(8 * 16 + 8) * 4 + 3]).toBeGreaterThan(200);
    expect(puff[3]).toBe(0);
  });
});

describe("the 1917 airship's shapes", () => {
  const layout = zeppelinMap.zeppelin!;
  it("paints the skin in two parts that together are the whole skin", () => {
    const whole = hullSkin(layout).indices.length,
      top = upperSkin(layout).indices.length,
      under = lowerSkin(layout).indices.length;
    expect(top + under).toBe(whole);
    expect(under).toBeGreaterThan(top);
  });
  it("builds girder ridges, a cruciform tail and the sister ship model from valid triangles", () => {
    const tail = tailSurfaces(layout);
    for (const m of [longitudinals(layout), tail.fins, tail.controls, airshipModel(layout)]) {
      expect(m.indices.length % 3).toBe(0);
      expect(m.indices.length).toBeGreaterThan(0);
      expect(Math.max(...m.indices)).toBeLessThan(m.positions.length / 3);
      expect(m.normals.length).toBe(m.positions.length);
      expect(m.positions.every(Number.isFinite)).toBe(true);
    }
    // The tail sits on the stern, outside the walkways (x < -55).
    const xs = tail.fins.positions.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs)).toBeLessThan(-55);
    const model = airshipModel(layout);
    expect(model.colors.length / 4).toBe(model.positions.length / 3);
  });
});
