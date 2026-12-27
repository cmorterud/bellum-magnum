import { expect, it } from "vitest";
import { brass, foley, foleyActions, impact, shot } from "./gun-synth";
import { shotVoices } from "./gun-voices";
import { brassDelay, gunReloadCues } from "./weapon-foley";
import { boltMotion, weaponProfile } from "./weapons";

it("gives every step of a crewed gun's reload one sound, in order, however the ticks fall", () => {
  for (const gun of [
    { weaponId: "Vickers" },
    { weaponId: "Hotchkiss M1914" },
    { weaponId: "Lewis Mk I" },
    { weaponId: "FK 96", field: {} },
  ]) {
    const all = gunReloadCues(gun, 0, 1);
    expect(all.length, gun.weaponId).toBeGreaterThanOrEqual(3);
    for (const action of all) expect(foleyActions).toContain(action);
    for (const steps of [7, 90, 211]) {
      const heard = Array.from({ length: steps }, (_, i) => gunReloadCues(gun, i / steps, (i + 1) / steps)).flat();
      expect(heard, `${gun.weaponId} in ${steps}`).toEqual(all);
    }
  }
  expect(gunReloadCues({ weaponId: "mortar", mortar: {} }, 0, 1)).toEqual([]);
});

it("lands a rifle's case only after its bolt has thrown it out", () => {
  const p = { weapon: "serviceRifle", weaponId: "SMLE Mk III", hp: 100, lastShotAt: 0, reloadAt: 0 } as const;
  const open = Array.from({ length: weaponProfile(p).shotTicks }, (_, t) => t).find((t) => (boltMotion(p, t)?.pull ?? 0) > 0.95)!;
  for (let round = 0; round < 5; round++) expect(brassDelay(p, round)).toBeGreaterThan(open / 30);
  expect(brassDelay({ weapon: "machineGun" }, 0)).toBeLessThan(0.4);
});

// Energy between two frequencies, as a share of the whole.
const share = (x: Float32Array, rate: number, low: number, high: number) => {
  const n = 4096,
    step = rate / n;
  let inside = 0,
    all = 0;
  for (let k = 1; k * step < 8000; k += 2) {
    let re = 0,
      im = 0;
    for (let i = 0; i < n; i++) {
      re += x[i] * Math.cos((2 * Math.PI * k * i) / n);
      im -= x[i] * Math.sin((2 * Math.PI * k * i) / n);
    }
    const power = re * re + im * im;
    all += power;
    if (k * step >= low && k * step < high) inside += power;
  }
  return inside / all;
};
it("carries a gun's weight where small speakers can play it", () => {
  for (const key of ["smle", "gewehr", "lewis", "mg08", "trenchGun", "webley"] as const) {
    const r = shot(shotVoices[key], "near", 1);
    expect(share(r.data, r.rate, 180, 1200), key).toBeGreaterThan(0.25);
    expect(share(r.data, r.rate, 10, 80), key).toBeLessThan(0.4);
  }
});

it("keeps the new handling sounds short and clean", () => {
  for (const action of ["pumpBack", "pumpHome", "shell", "dry", "raise", "belt", "crank", "breechOpen", "breechClose"]) {
    const r = foley(action, 1, 1);
    expect(foleyActions).toContain(action);
    expect(r.data.length / r.rate, action).toBeLessThan(0.5);
    expect(r.data.every(Number.isFinite), action).toBe(true);
  }
});

// The share of a sound's strength in its strongest note: a struck bar is nearly all one.
function note({ data, rate }: { data: Float32Array; rate: number }) {
  const n = 4096,
    x = data.subarray(0, n),
    power: number[] = [];
  for (let k = 0; (k * rate) / n < 8000; k++) {
    let re = 0,
      im = 0;
    for (let i = 0; i < x.length; i++) {
      re += x[i] * Math.cos((2 * Math.PI * k * i) / n);
      im += x[i] * Math.sin((2 * Math.PI * k * i) / n);
    }
    power.push(re * re + im * im);
  }
  const sum = (from: number, to: number) => power.slice(from, to).reduce((p, q) => p + q, 0);
  return Math.max(...power.map((_, k) => sum(k, k + Math.max(1, Math.round(k * 0.03))))) / sum(0, power.length);
}
it("sounds like steel in wood, not like a xylophone", () => {
  for (const action of ["boltOpen", "boltClose", "seat", "clipEject", "magazineIn", "rack", "shellCase", "dry"])
    expect(note(foley(action, 1, 1)), action).toBeLessThan(0.15);
  expect(note(impact("metal", 1)), "metal").toBeLessThan(0.15);
  expect(note(brass(false, 1)), "brass").toBeLessThan(0.15);
});
