import { expect, it, vi } from "vitest";
import { autoGoal, autoWalk } from "./auto-walk";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { fortVauxMap } from "./fort-vaux-map";
import type { MapDefinition } from "./map";
import { prepareNavigation } from "./navigation";
import { railheadMap } from "./railhead-map";
import { sawmillMap } from "./sawmill-map";
import { Game } from "./simulation";
import { zeppelinMap } from "./zeppelin-map";

/** A phone's battle at 60 steps a second. */
function phoneBattle(map: MapDefinition, teamSize: number, bots = true) {
  // How it is attacked links to other maps by function, which can't be copied (src/field-survey.ts), and no battle changes it.
  const { offensive, ...ground } = map,
    own: MapDefinition = { ...structuredClone(ground), ...(offensive && { offensive }) },
    options = { map: own, teamSize, humanPlayerIds: [0], stepTicks: 0.5 } as const,
    g = new Game(new WorldCollision(own), bots, 14400, 5, { difficulty: "recruit" }, options);
  prepareNavigation(g.map);
  return { g, p: g.localPlayer };
}

for (const [map, size, least] of [
  [railheadMap, 6, 40],
  [fortVauxMap, 8, 45],
  [zeppelinMap, 5, 60],
  // Across the field to the enemy's flag is 248 m; past that it hangs on whether he falls there.
  [sawmillMap, 8, 230],
] as const)
  it(`walks ${map.id} for a player who never touches the stick`, { timeout: 60_000 }, () => {
    const { g, p } = phoneBattle(map as MapDefinition, size);
    let at = { x: p.x, z: p.z },
      metres = 0,
      stood = 0,
      longest = 0;
    while (g.tick < 30 * 60 && g.phase === "playing") {
      g.step(autoWalk(g, p, { ...idle(), yaw: p.yaw }));
      const moved = Math.hypot(p.x - at.x, p.z - at.z),
        goal = autoGoal(g, p);
      at = { x: p.x, z: p.z };
      // A new life begins far from the last.
      if (moved < 3) metres += moved;
      const waits = p.hp <= 0 || p.downed || p.mantle || (goal && Math.hypot(goal.at.x - p.x, goal.at.z - p.z) < goal.arrive + 1);
      stood = moved < 0.01 && !waits ? stood + 1 : 0;
      longest = Math.max(longest, stood);
    }
    expect(metres).toBeGreaterThan(least);
    // Never stuck for as long as two seconds.
    expect(longest).toBeLessThan(120);
  });

it("fills in the walking only: the view, the trigger and the aim stay the player's", () => {
  const { g, p } = phoneBattle(railheadMap, 6, false);
  while (g.tick <= g.standTo + 1) g.step(idle());
  const own = { ...idle(), yaw: 1.2, pitch: 0.1, fire: true, reload: true };
  let c = autoWalk(g, p, own);
  expect(c).toMatchObject({ yaw: 1.2, pitch: 0.1, fire: true, reload: true, sprint: false });
  expect(Math.hypot(c.x, c.z)).toBeGreaterThan(0.9);
  // Aiming, he stands still for it.
  c = autoWalk(g, p, { ...own, aim: true });
  expect([c.x, c.z, c.aim]).toEqual([0, 0, true]);
  // Hands full, or lying down: he is left alone.
  for (const busy of [{ interact: true }, { prone: true }]) {
    const as = { ...own, ...busy };
    expect(autoWalk(g, p, as)).toBe(as);
  }
});

it("runs while all is quiet, and walks with an enemy in front of him", () => {
  const { g, p } = phoneBattle(railheadMap, 6);
  while (g.tick <= g.standTo + 1) g.step(idle());
  expect(autoWalk(g, p, { ...idle(), yaw: p.yaw }).sprint).toBe(true);
  const q = g.players.find((o) => o.team !== p.team)!;
  Object.assign(q, { x: p.x + Math.sin(p.yaw) * 4, z: p.z - Math.cos(p.yaw) * 4, y: p.y, hp: 100 });
  g.tick += 10;
  autoWalk(g, p, { ...idle(), yaw: p.yaw });
  g.tick += 6;
  expect(autoWalk(g, p, { ...idle(), yaw: p.yaw }).sprint).toBe(false);
});

it("brings a taken flag home", () => {
  const { g, p } = phoneBattle(sawmillMap, 8, false),
    flag = g.ctf!.flags.find((f) => f.team !== p.team)!;
  expect(autoGoal(g, p)!.at).toMatchObject({ x: flag.home.x, z: flag.home.z });
  Object.assign(flag, { state: "carried", carrier: p.id });
  expect(autoGoal(g, p)!.at).toBe(g.ctf!.drops[p.team]);
});

it("hands the walking back for the rest of the battle when it fails", () => {
  const { g, p } = phoneBattle(railheadMap, 6, false),
    said = vi.spyOn(console, "error").mockImplementation(() => {}),
    own = { ...idle(), fire: true },
    broken = vi.fn(() => {
      throw Error("no way");
    });
  expect(autoWalk(g, p, own, broken)).toBe(own);
  expect(autoWalk(g, p, own, broken)).toBe(own);
  expect(broken).toHaveBeenCalledTimes(1);
  expect(said).toHaveBeenCalledTimes(1);
  said.mockRestore();
});
