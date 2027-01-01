import { expect, it } from "vitest";
import { weaponStats } from "./weapon-stats";
import { boltMotion, weaponProfile } from "./weapons";
import { actionOpened, keepsCase } from "./spent-case";
import { WeaponFx } from "./weapon-fx";
import type { V3 } from "./engine/vec";

const rifle = (weaponId: string) => ({ weapon: "serviceRifle" as const, weaponId, hp: 100, ammo: 3, lastShotAt: 100, reloadAt: 0 });
const from = (ticks: number, done: (tick: number) => boolean) => Array.from({ length: ticks * 4 }, (_, i) => 100 + i / 4).find(done)!;

it("throws a bolt-action rifle's case as the bolt comes back, and never before it is drawn", () => {
  const rifles = weaponStats.filter((w) => ["rifle", "carbine", "scoped", "antiTank"].includes(w.role));
  expect(rifles.length).toBeGreaterThan(3);
  for (const { name } of rifles) {
    const p = rifle(name),
      shot = weaponProfile(p).shotTicks;
    const thrown = from(shot, (t) => actionOpened(p, 100, t));
    expect(boltMotion(p, thrown)!.pull, name).toBeGreaterThan(0.8);
    expect(boltMotion(p, thrown)!.pull, name).toBeLessThan(1);
    expect(thrown - 100, name).toBeGreaterThan(shot / 3);
    // A long frame that misses the moment still finds it thrown.
    expect(actionOpened(p, 100, 100 + shot * 5), name).toBe(true);
  }
});

it("waits for the reload's own draw of the bolt when he reloads straight after the shot", () => {
  const p = rifle("SMLE Mk III"),
    ticks = weaponProfile(p).reloadTicks;
  const loading = { ...p, reloadAt: 103 + ticks };
  expect(actionOpened(loading, 100, 103 + ticks * 0.05)).toBe(false);
  expect(actionOpened(loading, 100, 103 + ticks * 0.25)).toBe(true);
});

it("leaves the case in hand-worked guns as they fire, and throws it at once from the others", () => {
  const fired = (weapon: "serviceRifle" | "shotgun" | "rifle" | "machineGun" | "smg" | "pistol", mounted = false) => {
    const fx = Object.assign(Object.create(WeaponFx.prototype), {
      ...{ flashes: [], particles: [], casings: [] as V3[], lights: [], nextParticle: 0, nextCasing: 0, heatCarry: new Map() },
      ...{ options: { quality: "high" }, stats: { shots: 0 }, random: () => 0.5, ground: () => -50 },
    }) as Pick<WeaponFx, "shot" | "throwCase"> & { casings: V3[] };
    const at = { x: 0, y: 1.5, z: 0 },
      dir = { x: 0, y: 0, z: -1 },
      right = { x: 1, y: 0, z: 0 };
    fx.shot({ at, dir, right, weapon, mounted, heat: 0, seed: 1, near: false });
    const atOnce = fx.casings.length;
    if (keepsCase(weapon, mounted)) fx.throwCase({ weapon }, at, dir, right);
    expect(fx.casings, weapon).toHaveLength(1);
    return atOnce;
  };
  expect(fired("serviceRifle")).toBe(0);
  expect(fired("shotgun")).toBe(0);
  for (const weapon of ["rifle", "machineGun", "smg", "pistol"] as const) expect(fired(weapon), weapon).toBe(1);
  expect(fired("serviceRifle", true)).toBe(1);
});
