import { expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { grenadeGravity } from "./combat-rules";
import { idle } from "./command";
import { eyeHeightOf } from "./crouch";
import type { V3 } from "./engine/vec";
import { gunnerRules, turnOf } from "./gunner-turn";
import { bombFrom, seatOf } from "./gunship";
import { testYard, type MapDefinition } from "./map";
import type { Plane } from "./missions/types";
import { Game } from "./simulation";
import { valourRules } from "./valour";

/** How far from what the reticle rests on the worst round comes down, and from its ring the worst bomb, for a player whose screen is so many ticks behind. */
function misses(late: number, stepTicks: 1 | 0.5, tell: (g: Game, late: number) => void) {
  const map: MapDefinition = { ...testYard, boxes: [] },
    g = new Game(new WorldCollision(map), true, 10000, 5, undefined, {
      ...{ map, teamSize: 3, ambientArtillery: false, wounds: false, stepTicks, humanPlayerIds: [0] },
    });
  g.commandOverride = () => idle();
  const me = g.players[0];
  g.players.forEach((q, i) => Object.assign(q, { x: q.team === me.team ? -30 : 20, z: i * 2 - 5, y: 0, protectedUntil: 0 }));
  me.valour = valourRules.cost;
  g.step({ ...idle(), valour: true });
  if (!Number.isInteger(g.tick)) g.step({ ...idle(), valour: true });
  // The guns' own scatter and kick are not what is measured.
  g.random = () => 0;
  const plane = turnOf(g, 0)!.plane,
    flown: Plane[] = [],
    // Nobody stands here, and she does not go round it.
    mark = { x: 8, y: 0, z: 9 },
    off: number[] = [],
    dropped: number[] = [];
  let look = { yaw: 0, pitch: -0.5 };
  for (let i = 0; i < 300 / stepTicks; i++) {
    if (flown.at(-1)?.at !== plane.at) flown.push({ ...plane });
    const now = g.tick - late,
      then = flown.find((q) => q.at >= now) ?? flown.at(-1)!,
      on = now - then.at,
      shown = { ...then, x: then.x + then.vx * on, y: then.y + then.vy * on, z: then.z + then.vz * on, yaw: then.yaw + then.turn * on };
    // His eye goes with where he looks: twice is near enough.
    let eye: V3 = me;
    for (let k = 0; k < 3; k++) {
      eye = seatOf(shown, look);
      eye.y += eyeHeightOf(me);
      look = {
        yaw: Math.atan2(mark.x - eye.x, eye.z - mark.z),
        pitch: Math.atan2(mark.y - eye.y, Math.hypot(mark.x - eye.x, mark.z - eye.z)),
      };
    }
    me.recoilPitch = me.recoilYaw = 0;
    tell(g, late);
    const settled = i > 60;
    g.step({ ...idle(), ...look, firstPerson: true, fire: settled, grenade: settled && i % (40 / stepTicks) < 2 });
    for (const e of g.events) {
      if (e.type === "fire" && e.actor === 0) {
        const k = e.from.y / (e.from.y - e.to.y);
        off.push(Math.hypot(e.from.x + (e.to.x - e.from.x) * k - mark.x, e.from.z + (e.to.z - e.from.z) * k - mark.z));
      }
      if (e.type === "grenadeThrow" && e.actor === 0) {
        const ring = bombFrom(map, shown, look.yaw, look.pitch).at,
          t = (e.velocity.y + Math.sqrt(e.velocity.y ** 2 + 2 * grenadeGravity * e.from.y)) / grenadeGravity;
        dropped.push(Math.hypot(e.from.x + e.velocity.x * t - ring.x, e.from.z + e.velocity.z * t - ring.z));
      }
    }
  }
  expect(off.length).toBeGreaterThan(20);
  expect(dropped).toHaveLength(gunnerRules.bombs);
  return { round: Math.max(...off), bomb: Math.max(...dropped) };
}

const near = (off: { round: number; bomb: number }) => {
  expect(off.round).toBeLessThan(0.15);
  expect(off.bomb).toBeLessThan(0.15);
};

test.each([
  ["online, a fast line", 4, 0.5],
  ["online, a slow line", 9.5, 0.5],
  ["online, whole ticks", 6, 1],
] as const)("rounds go where the reticle points: %s", (_, late, step) => {
  near(misses(late, step, (g, n) => g.viewLag.set(0, n + step)));
});
test.each([
  ["on the page", 0.4, 1],
  ["from the worker", 2.7, 0.5],
] as const)("alone too, by what was on the screen: %s", (_, late, step) => {
  near(misses(late, step, (g, n) => (g.screenTick = g.tick - n)));
});
