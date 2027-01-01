import { describe, expect, it, test } from "vitest";
import { drop, deathImpulse, deathPose, deathStyle, deathStyleTicks, type DeathStyle } from "./death-style";

test("the way a soldier falls follows what killed him", () => {
  expect(deathStyle(undefined)).toBe("fall");
  expect(deathStyle({ kind: "bullet", zone: "chest", recentHits: 1 })).toBe("fall");
  expect(deathStyle({ kind: "bullet", zone: "head", automatic: true })).toBe("crumple");
  expect(deathStyle({ kind: "bullet", zone: "chest", automatic: true })).toBe("spin");
  expect(deathStyle({ kind: "bullet", zone: "stomach", recentHits: 3 })).toBe("spin");
  expect(deathStyle({ kind: "artillery" })).toBe("thrown");
  expect(deathStyle({ kind: "grenade", zone: "head" })).toBe("thrown");
  expect(deathStyle({ kind: "gas" })).toBe("sag");
  expect(deathStyle({ kind: "bleed" })).toBe("sag");
  // A wounded man finished by a light round goes down slowly.
  expect(deathStyle({ kind: "bullet", zone: "legs", hpBefore: 18, amount: 18 })).toBe("sag");
  expect(deathStyle({ kind: "collapse" })).toBe("crumple");
});

test("each death style goes down, is ready for the ragdoll on time, and a distant body lies flat", () => {
  const styles: DeathStyle[] = ["fall", "crumple", "spin", "thrown", "sag"];
  for (const style of styles) {
    const { fall, lie } = deathStyleTicks[style];
    const hit = { x: 2, z: 7 };
    expect(deathPose(style, fall - 1, hit).fallen).toBe(false);
    const down = deathPose(style, fall, hit);
    expect(down.fallen).toBe(true);
    expect(down.drop).toBeGreaterThan(0.3);
    const flat = deathPose(style, fall + lie, hit);
    expect(flat.lying).toBe(true);
    expect(Math.abs(flat.pitch)).toBeGreaterThan(70);
    for (let age = 0; age <= fall + lie; age++)
      for (const value of Object.values(deathPose(style, age, { x: 0, z: 0 })))
        if (typeof value === "number") expect(Number.isFinite(value)).toBe(true);
  }
});

test("styles read differently: a burst turns the body, a shell throws it back, a slow death kneels first", () => {
  const right = { x: 5, z: 3 };
  expect(Math.abs(deathPose("spin", deathStyleTicks.spin.fall, right).yaw)).toBeGreaterThan(90);
  expect(deathPose("fall", 16, right).yaw).toBe(0);
  // Thrown: off the ground early, then well back along the blast.
  expect(deathPose("thrown", 2, { x: 0, z: 7 }).drop).toBeLessThan(0);
  expect(deathPose("thrown", deathStyleTicks.thrown.fall, { x: 0, z: 7 }).back).toBeGreaterThan(0.5);
  // Sag: kneeling with the body still upright halfway through.
  const kneeling = deathPose("sag", deathStyleTicks.sag.fall * 0.55, right);
  expect(kneeling.knee).toBeLessThan(-90);
  expect(Math.abs(kneeling.pitch)).toBeLessThan(15);
  // Crumple: drops in place, deeper than the default fall, and never moves back.
  const crumple = deathPose("crumple", deathStyleTicks.crumple.fall, { x: 0, z: 7 });
  expect(crumple.back).toBe(0);
  expect(crumple.drop).toBeGreaterThan(deathPose("fall", 16, { x: 0, z: 7 }).drop);
});

test("the ragdoll takes over with a shove that suits the fall", () => {
  const hit = { x: 0, y: 0, z: 7 };
  expect(deathImpulse("thrown", hit, 0).z).toBeGreaterThan(7);
  expect(deathImpulse("thrown", hit, 0).y).toBeGreaterThan(0);
  expect(Math.abs(deathImpulse("crumple", hit, 0).z)).toBeLessThan(3);
  expect(Math.abs(deathImpulse("spin", hit, 0).x)).toBeGreaterThan(2);
  expect(deathImpulse("fall", hit, 0)).toEqual(hit);
});

test("dies to the bayonet doubled over the blade, to a charge driven back, and to a rifle butt spun away", () => {
  expect(deathStyle({ kind: "melee", weapon: "Bayonet" })).toBe("doubled");
  expect(deathStyle({ kind: "melee", weapon: "Bayonet charge" })).toBe("driven");
  expect(deathStyle({ kind: "melee", weapon: "Rifle butt" })).toBe("spin");
  const folded = deathPose("doubled", 8, { x: 0, z: 1 });
  expect(folded.pitch).toBeLessThan(-15);
  expect(folded.drop).toBeLessThan(0.2); // still on his feet, folded
  const down = deathPose("doubled", deathStyleTicks.doubled.fall, { x: 0, z: 1 });
  expect(down.drop).toBeGreaterThan(0.5);
  const driven = deathPose("driven", deathStyleTicks.driven.fall, { x: 0, z: 1 });
  expect(driven.back).toBeGreaterThan(0.5);
  expect(driven.pitch).toBeGreaterThan(20);
});

test("a falling man gathers speed until he lands, and never eases to a stop in the air", () => {
  const styles: DeathStyle[] = ["fall", "crumple", "spin", "thrown", "sag"];
  for (const style of styles) {
    const { fall } = deathStyleTicks[style],
      at = (age: number) => deathPose(style, age, { x: 0, z: 7 }).drop;
    // Metres a tick: still going down as fast as at any time before when the ragdoll takes him over.
    const last = at(fall) - at(fall - 1);
    expect(last * 30).toBeGreaterThan(0.6);
    expect(last).toBeGreaterThan(at(Math.round(fall * 0.7)) - at(Math.round(fall * 0.7) - 1) - 1e-6);
  }
  expect(drop(0.5)).toBeLessThan(0.35);
});

describe("killed at a run", () => {
  const shot = { kind: "bullet", zone: "chest", hpBefore: 20, amount: 20 } as const;
  it("goes on the way he was running, unless something stronger throws him", () => {
    expect(deathStyle(shot, 7)).toBe("pitched");
    expect(deathStyle(shot, 1)).not.toBe("pitched");
    expect(deathStyle(undefined, 7)).toBe("pitched");
  });
  it("pitches over along his way within a third of a second", () => {
    const { fall } = deathStyleTicks.pitched,
      end = deathPose("pitched", fall, { x: 0, z: -7 });
    expect(fall).toBeLessThanOrEqual(10);
    expect(Math.abs(end.pitch)).toBeGreaterThan(40);
  });
});
