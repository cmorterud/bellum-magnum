import { expect, test } from "vitest";
import { modelScene } from "../../tools/model-scene";
import { idle } from "../command";
import { testYard, type MapDefinition } from "../map";
import { recordedSteps } from "../recorded-steps";
import { recordedStrides } from "../recorded-strides";
import { standingSteps, type RecordedMoves } from "./recorded-motion";

const moves: RecordedMoves = { strides: recordedStrides, steps: standingSteps(recordedSteps) };

const flat: MapDefinition = { ...testYard, boxes: [], width: 400, depth: 400 };

/** Runs a man straight ahead and measures his boots as they are drawn. */
function run(speed: number, clips: RecordedMoves | undefined, change: { sprint?: boolean; crouched?: boolean } = {}) {
  const { r, p, destroy } = modelScene("german");
  try {
    r.map = flat;
    r.recordedMoves = clips;
    const rig = r.soldiers[0];
    p.command = { ...idle(), z: -1, sprint: !!change.sprint };
    p.crouched = !!change.crouched;
    const dt = 1 / 60;
    let landings = 0,
      highest = 0,
      slid = 0,
      down = 0,
      loose = 0,
      leap = 0,
      was: { x: number; y: number; z: number; stance: boolean }[] = [];
    for (let i = 0; i < 300; i++) {
      const z = -i * speed * dt;
      r.people[0].setPosition(0, 0, z);
      r.animateSoldier(p, 0, z, dt, 100 + i / 2);
      const now = rig.legs.map((leg: any, side: number) => {
        const at = leg.ankle.getPosition();
        return { x: at.x, y: at.y, z: at.z, stance: !!rig.feet?.[side]?.stance };
      });
      if (i > 90)
        now.forEach((foot: any, side: number) => {
          const before = was[side];
          highest = Math.max(highest, foot.y);
          if (foot.stance && !before.stance) landings++;
          leap = Math.max(leap, Math.hypot(foot.z - before.z, foot.y - before.y));
          if (foot.stance) {
            down++;
            const contact = rig.feet[side];
            // The boot sole's place: only a boot flat on the ground has to stand still.
            if (before.stance && foot.y < 0.13) slid += Math.abs(foot.z - before.z);
            loose = Math.max(loose, contact.y - 0.1125);
          }
        });
      was = now;
    }
    return {
      landings: landings / (209 * dt),
      highest,
      slid: slid / Math.max(1, landings),
      down: down / 418,
      loose,
      leap,
      weight: rig.recorded?.weight,
    };
  } finally {
    destroy();
  }
}

test("a recorded run steps slower and folds the back leg higher, with the boots still planted", () => {
  for (const [speed, sprint] of [
    [4.5, false],
    [7, true],
  ] as const) {
    const drawn = run(speed, undefined, { sprint }),
      recorded = run(speed, moves, { sprint });
    expect(recorded.weight).toBeGreaterThan(0.95);
    // People run at about three steps a second, not four.
    expect(recorded.landings).toBeLessThan(drawn.landings * 0.85);
    expect(recorded.highest).toBeGreaterThan(drawn.highest + 0.1);
    expect(recorded.down).toBeLessThan(0.4);
    // No boot leaps from one frame to the next, and one on the ground only rolls over its own ball.
    expect(recorded.leap).toBeLessThan(0.05 + speed / 20);
    expect(recorded.slid).toBeLessThan(0.1);
  }
});

test("crouching keeps the gait it has", () => {
  const { weight, ...recorded } = run(1.8, moves, { crouched: true }),
    { weight: none, ...drawn } = run(1.8, undefined, { crouched: true });
  expect(none).toBeUndefined();
  expect(weight).toBeLessThan(0.05);
  expect(Math.abs(recorded.landings - drawn.landings)).toBeLessThan(0.4);
});

test("pulling up from a run, the back leg comes through and both boots end up under him", () => {
  const { r, p, destroy } = modelScene("german");
  try {
    r.map = flat;
    r.recordedMoves = moves;
    const rig = r.soldiers[0],
      dt = 1 / 60;
    let z = 0,
      speed = 4.5,
      leap = 0,
      was: number[] = [];
    for (let i = 0; i < 220; i++) {
      // Stops as the game stops him: in about a third of a second.
      if (i > 100) speed *= 0.87;
      z -= speed * dt;
      r.people[0].setPosition(0, 0, z);
      r.animateSoldier(p, 0, z, dt, 100 + i / 2);
      const now = rig.legs.map((leg: any) => leg.ankle.getPosition().y);
      if (i > 60) now.forEach((y: number, side: number) => (leap = Math.max(leap, Math.abs(y - was[side]))));
      was = now;
    }
    // Neither boot snaps to the ground when he stops.
    expect(leap).toBeLessThan(0.1);
    for (const leg of rig.legs) {
      const at = leg.ankle.getPosition();
      expect(at.y).toBeLessThan(0.13);
      expect(Math.abs(at.z - z)).toBeLessThan(0.35);
    }
  } finally {
    destroy();
  }
});
