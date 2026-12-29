import * as pc from "playcanvas";
import { expect, test } from "vitest";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { FirstPersonRig } from "./shared";
import { wingHands } from "./wing-hands";

test("on the wing his hands hold its edge, come off it for the gun when he fires, and take hold again", () => {
  const root = new pc.Entity(),
    part = () => new pc.Entity();
  const rig = {
    root,
    rifle: part(),
    grenade: part(),
    reloadMagazine: part(),
    arms: [{ shoulder: part() }, { shoulder: part() }],
  } as unknown as FirstPersonRig;
  const mission = { stage: "ride", tally: { ride: 0 } as Record<string, number> },
    self = { activeGame: { mission }, map: { mission: { seats: 4 } } } as unknown as Renderer,
    p = { id: 0, teamIndex: 0, hp: 100, lastShotAt: -1000, reloadAt: 0 } as Soldier;
  let held: pc.Vec3[] = [];
  const draw = (tick: number) => {
    held = [];
    return wingHands(self, rig, p, tick, (_s, _r, _i, pose, at) => {
      expect(pose).toBe("plant");
      held.push(at);
    });
  };
  expect(draw(300).on).toBe(true);
  // One hand each side of the other, within his arms' reach, and the gun out of the picture.
  expect(held).toHaveLength(2);
  for (const at of held) expect(at.length()).toBeLessThan(0.6);
  expect(rig.rifle.getLocalPosition().y).toBeLessThan(-1);
  p.lastShotAt = 301;
  draw(301);
  const up = draw(307);
  expect(up.on).toBe(false);
  expect(up.lower).toBe(0);
  expect(draw(370).on).toBe(false);
  draw(377);
  expect(draw(400).on).toBe(true);
  // Off the wing he has his gun as ever.
  mission.tally.off0 = 401;
  expect(draw(402)).toEqual({ on: false, lower: 0, over: 0 });
});
