import { describe, expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { eyeHeightOf } from "./crouch";
import type { Vec } from "./engine/vec";
import { blocked, groundHeight } from "./map";
import { ShootHouse, houseRules, houseTeamSize } from "./shoot-house";
import { houseArea, houseBell, houseEnemies, houseFigures, housePit, housePositions, houseStart, houseTower } from "./shoot-house-map";
import { Game } from "./simulation";
import { submissionProblem, trainingCourseRevision } from "./training-leaderboard";
import { medalFor, trialMedals } from "./training-trial";
import { trainingMap } from "./training-map";

function course(seed = 7) {
  const g = new Game(
    new WorldCollision(trainingMap),
    true,
    9000,
    seed,
    { difficulty: "recruit" },
    { map: trainingMap, teamSize: houseTeamSize, ambientArtillery: false, tanks: false },
  );
  const h = new ShootHouse();
  h.begin(g);
  const p = g.players[0];
  const step = (c: Partial<Command> = {}, ticks = 1) => {
    for (let i = 0; i < ticks; i++) {
      const input = { ...idle(), yaw: p.yaw, pitch: p.pitch, crouch: false, prone: false, ...c };
      g.step(input);
      h.observe(g, input);
    }
  };
  const look = (at: Vec & { y?: number }) => ({
    yaw: Math.atan2(at.x - p.x, p.z - at.z),
    pitch: Math.atan2((at.y ?? groundHeight(at.x, at.z, g.map) + 1.15) - (p.y + eyeHeightOf(p)), Math.hypot(at.x - p.x, at.z - p.z)),
  });
  const toward = (at: Vec) => {
    const d = Math.hypot(at.x - p.x, at.z - p.z) || 1;
    return { x: (at.x - p.x) / d, z: (at.z - p.z) / d, yaw: look(at).yaw, pitch: 0 };
  };
  const walk = (at: Vec, more: Partial<Command> = {}, near = 0.5, limit = 400) => {
    for (let i = 0; i < limit && Math.hypot(at.x - p.x, at.z - p.z) > near; i++) step({ ...toward(at), sprint: true, ...more });
    expect(
      Math.hypot(at.x - p.x, at.z - p.z),
      `reaches ${at.x},${at.z} (at ${p.x.toFixed(1)},${p.z.toFixed(1)},${p.y.toFixed(1)})`,
    ).toBeLessThanOrEqual(near + 0.01);
  };
  /** Shoots whichever enemies of a position he was told to from here. */
  const shoot = (n: number, slow = 5) => {
    const f = houseFigures[n];
    for (let t = 0; t < 150 && !h.felled.has(n); t++) {
      const up = g.players.some((q) => q.figureTarget?.up && Math.abs(q.x - f.x) < 0.01 && Math.abs(q.z - f.z) < 0.01);
      if (up && t > slow) step({ ...look(f), aim: true, fire: true });
      else step({ ...look(f), aim: true });
      if (!p.ammo && !p.reloadAt) step({ reload: true }, 1);
    }
    expect(h.felled.has(n), `fells figure ${n} from ${p.x.toFixed(1)},${p.z.toFixed(1)},${p.y.toFixed(1)}`).toBe(true);
  };
  return { g, h, p, step, look, toward, walk, shoot };
}
type Course = ReturnType<typeof course>;

/** A steady man's run through every position. */
const run = ({ h, p, step, look, walk, shoot, toward }: Course) => {
  while (h.state === "ready") step({ x: -1, yaw: houseStart.yaw });
  while (h.state === "rope") step({ yaw: houseStart.yaw });
  shoot(0);
  walk({ x: 14.6, z: -47.4 });
  shoot(1);
  shoot(2);
  walk({ x: 11, z: -45.5 });
  walk({ x: 4.4, z: -45.5 });
  walk({ x: 1.6, z: -45.6 });
  shoot(3);
  shoot(4);
  walk({ x: -5.9, z: -49 });
  walk({ x: -5.9, z: -52.8 });
  walk({ x: -5.9, z: -56 });
  // The bomb, over the bags.
  for (let t = 0; t < 120 && p.grenades === 3; t++) step({ ...look({ ...housePit, y: 0.8 }), grenade: t === 4 });
  for (let t = 0; t < 150 && h.left(3); t++) step({ ...look(housePit) });
  walk({ x: -3, z: -64.6 });
  walk({ x: 3, z: -64.6 });
  walk({ x: 5.2, z: -64.4 });
  walk({ x: 8.4, z: -63.6 }, {}, 0.6);
  shoot(8);
  walk({ x: 8.8, z: -59.8 });
  walk({ x: 8.6, z: -56.6 });
  shoot(9);
  walk({ x: 11.4, z: -56.4 });
  shoot(11);
  shoot(12);
  walk({ x: 14, z: -63.4 });
  walk({ x: 16.6, z: -64.2 }, {}, 0.4);
  walk({ x: 23.2, z: -64.2 }, {}, 0.4);
  walk({ x: 24, z: -61 }, {}, 0.4);
  shoot(13);
  shoot(14);
  shoot(15);
  walk({ x: 25.7, z: -64.4 }, {}, 0.4);
  walk({ x: 25.7, z: -68.4 }, {}, 0.5);
  walk({ x: 21.6, z: -68.6 }, {}, 0.4);
  walk({ x: 18.6, z: -68.6 }, { crouch: true }, 0.4);
  shoot(16);
  shoot(17);
  walk({ x: 11.6, z: -69 }, {}, 0.5);
  shoot(18);
  for (let t = 0; t < 90 && p.x > 9.4; t++) step({ ...toward({ x: 8, z: -69 }), mantle: true, sprint: true });
  walk({ x: 4.6, z: -69.2 }, {}, 0.4);
  walk({ x: 3, z: -69.2 }, {}, 0.4);
  shoot(19);
  shoot(21);
  shoot(22);
  walk({ x: -1, z: -70.4 }, {}, 0.5);
  walk({ x: -5, z: -70.8 }, {}, 0.5);
  walk({ x: -7.4, z: -70.6 }, {}, 0.4);
};

describe("the shoot house", () => {
  it("runs from the rope to the bell in one go, every figure down", () => {
    const c = course(),
      { g, h, p } = c;
    c.step({}, 60);
    // The clock waits for him to take the rope.
    expect(h.state).toBe("ready");
    expect(h.time(g)).toBe(0);
    expect(p.y).toBeCloseTo(4.2, 1);
    run(c);
    c.walk(houseBell, {}, 1.2);
    expect(h.state).toBe("finished");
    const r = h.result!;
    expect(r).toMatchObject({ missed: 0, friends: 0, hits: houseEnemies });
    expect(r.ticks).toBe(r.run);
    expect(r.splits).toHaveLength(housePositions.length);
    expect(r.splits.at(-1)).toBe(r.ticks);
    // A runner who never hesitates stays well inside gold, and the board takes his time.
    expect(medalFor(r.ticks)?.id).toBe("gold");
    expect(r.ticks).toBeLessThan(trialMedals[0].ticks * 0.8);
    expect(
      submissionProblem({
        revision: trainingCourseRevision,
        player: "abcdefghijklmnopqrstuv",
        nameSeed: 4127,
        ticks: r.ticks,
        splits: r.splits,
      }),
    ).toBeNull();
    expect(h.done).toBe(false);
    c.step({}, houseRules.settle + 1);
    expect(h.done).toBe(true);
    expect(h.time(g)).toBe(r.run);
  });
  it("adds the figures he left and the stretcher bearers he shot", () => {
    const c = course(),
      { g, h } = c;
    c.step({ x: -1, yaw: houseStart.yaw }, 30);
    c.step({}, 60);
    h.jump(g, 2);
    const bearer = houseFigures.findIndex((f) => f.friend);
    c.p.x = 0;
    c.p.z = -46;
    c.step({}, 25);
    c.shoot(bearer);
    expect(h.line(g)?.bad).toBe(true);
    h.jump(g, 8);
    c.p.x = houseBell.x;
    c.p.z = houseBell.z;
    c.step();
    // Every enemy before the last position counts as down after a jump.
    const r = h.result!;
    expect(r).toMatchObject({ friends: 1, missed: 0 });
    expect(r.ticks).toBe(r.run + houseRules.friend);
  });
  it("starts again on the spot with everything as it was", () => {
    const c = course(),
      { g, h, p } = c;
    c.step({ x: -1, yaw: houseStart.yaw }, 60);
    c.shoot(0);
    expect(h.hits).toBe(1);
    h.begin(g);
    expect(h.state).toBe("ready");
    expect(h.hits).toBe(0);
    expect(p.ammo).toBe(32);
    expect(g.players.some((q) => q.figureTarget)).toBe(false);
    expect([p.x, p.y]).toEqual([houseStart.x, houseTower.floor]);
  });
  it("lays a trench gun and his rifle on the tower's bench", () => {
    const { g } = course();
    expect(g.weaponDrops.list.map((d) => d.weapon.kind).sort()).toEqual(["serviceRifle", "shotgun"]);
  });
  it("stands every figure on clear ground inside the walls, in his own position", () => {
    for (const [n, f] of houseFigures.entries()) {
      expect(f.x > houseArea.x0 && f.x < houseArea.x1 && f.z > houseArea.z0 && f.z < houseArea.z1, `figure ${n}`).toBe(true);
      if (f.y === undefined) expect(blocked(f.x, f.z, 0.2, trainingMap), `figure ${n}`).toBe(false);
    }
    // Two in a position never share a soldier with one still standing before them.
    for (let p = 1; p < housePositions.length - 1; p++) {
      const ids = houseFigures.flatMap((f, n) => (f.at === p || f.at === p + 1 ? [n % houseTeamSize] : []));
      expect(new Set(ids).size, `positions ${p} and ${p + 1}`).toBe(ids.length);
    }
  });
});
