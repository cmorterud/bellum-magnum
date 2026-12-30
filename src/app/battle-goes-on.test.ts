import { expect, test } from "vitest";
import { BattleFxCore } from "../battle-fx";
import { effectSeconds, overUnseen, unseenMs } from "./battle-goes-on";

test("a battle that is stopped stands still, and one that goes on behind the menu doesn't", () => {
  expect(effectSeconds(1 / 60, true, false)).toBe(0);
  expect(effectSeconds(1 / 60, true, true)).toBe(1 / 60);
  expect(effectSeconds(1 / 60, false, false)).toBe(1 / 60);
});

test("twenty seconds in the menu online leave no more smoke in the air than twenty of playing", () => {
  const after = (paused: boolean, online = true) => {
    const core = new BattleFxCore(() => 0, { quality: "low", night: false, earth: [0.3, 0.25, 0.2] });
    for (let frame = 0; frame < 20 * 10; frame++) {
      if (frame % 20 === 0) core.blast({ x: frame % 40, y: 0, z: 0 }, "field", frame);
      core.advance(effectSeconds(1 / 10, paused, online), { x: 0, z: 0 });
    }
    return [...core.fire, ...core.smoke].filter((p) => p.age < p.life).length;
  };
  const inMenu = after(true);
  expect(inMenu).toBe(after(false));
  // As it was: nothing cleared while the menu was open.
  expect(after(true, false)).toBeGreaterThan(inMenu * 1.5);
});

test("shots and bursts nobody can see are left out, and what lasts is not", () => {
  expect(overUnseen("artilleryImpact", unseenMs + 1)).toBe(true);
  expect(overUnseen("fire", unseenMs + 1)).toBe(true);
  expect(overUnseen("fire", 100)).toBe(false);
  for (const lasting of ["death", "respawn", "destruction", "weaponDrop", "moment"] as const)
    expect(overUnseen(lasting, 60_000)).toBe(false);
});
