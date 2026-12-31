import { expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { crouchRules, eyeHeightOf, hitCentres, hitRadius } from "./crouch";
import { raySphere, type V3 } from "./engine/vec";
import { type MapDefinition, testYard } from "./map";
import { projectileDamage } from "./sim/gunfire";
import type { Projectile, Soldier } from "./sim-types";
import { Game } from "./simulation";

const open: MapDefinition = { ...testYard, boxes: [] };
// The first of the other side; everyone else is out of it.
function enemyOf(g: Game) {
  const man = g.players.find((q) => q.team !== g.players[0].team)!;
  for (const q of g.players) if (q !== man && q !== g.players[0]) q.hp = 0;
  return man;
}
type Shown = Pick<Soldier, "x" | "y" | "z" | "crouched" | "prone">;
const shownOf = (p: Soldier): Shown => ({ x: p.x, y: p.y, z: p.z, crouched: p.crouched, prone: p.prone });

/**
 * A man runs across a player's sights in a battle alone, and the player, on
 * the move himself, keeps them on the chest his screen shows and fires.
 * `behind`: how many ticks old his picture is.
 */
function fireAtRunner(behind: number, range: number, told: boolean) {
  const g = new Game(new WorldCollision(open), true, 9000, 7, undefined, { map: open, teamSize: 1, humanPlayerIds: [0], stepTicks: 0.5 });
  const p = g.players[0],
    man = enemyOf(g);
  Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0, protectedUntil: 0 });
  Object.assign(man, { x: -5, y: 0, z: -range, yaw: Math.PI / 2, protectedUntil: 0 });
  g.commandOverride = (_, q) => (q === man ? { ...idle(), yaw: Math.PI / 2, x: 1, sprint: true } : q === p ? undefined : idle());
  const drawn = new Map<number, { own: Shown; man: Shown }>();
  let last = shownOf(man),
    zone: string | undefined;
  for (let i = 0; i < 90 && man.hp === 100; i++) {
    const seen = drawn.get(g.tick - behind),
      eye = seen && { x: seen.own.x, y: seen.own.y + eyeHeightOf(seen.own), z: seen.own.z },
      yaw = eye ? Math.atan2(seen.man.x - eye.x, eye.z - seen.man.z) : 0,
      pitch = eye ? Math.atan2(seen.man.y + 1.3 - eye.y, Math.hypot(seen.man.x - eye.x, seen.man.z - eye.z)) : 0;
    g.screenTick = told ? g.tick - behind : undefined;
    g.step({ ...idle(), x: -0.6, aim: true, firstPerson: true, yaw, pitch, fire: i === 50 });
    for (const e of g.events) if (e.type === "damage" && e.actor === man.id) zone = e.zone;
    // As the page draws a half tick: the bot goes on by half his last step (src/sim-worker/battle.ts).
    const now = shownOf(man);
    if (Number.isInteger(g.tick)) {
      drawn.set(g.tick, { own: shownOf(p), man: now });
      drawn.set(g.tick + 0.5, { own: shownOf(p), man: { ...now, x: now.x + (now.x - last.x) / 2, z: now.z + (now.z - last.z) / 2 } });
      last = now;
    } else {
      const half = drawn.get(g.tick);
      if (half) half.own = shownOf(p);
    }
  }
  return zone;
}

it.each([1, 1.5, 2, 3])("lands a shot on the running man the screen showed, %s ticks behind the battle", (behind) => {
  // Near enough that his own run while the round flies matters little.
  expect(fireAtRunner(behind, 6, true)).toBe("chest");
});
it("missed him where the battle did not know what the screen showed", () => {
  expect(fireAtRunner(3, 6, false)).toBeUndefined();
});

it("counts a round through the ribs as the chest from every side, and a held-out arm as the arm", () => {
  const g = new Game(new WorldCollision(open), true, 900, 7, undefined, { map: open, teamSize: 1 }),
    man = enemyOf(g);
  Object.assign(man, { x: 0, y: 0, z: 0 });
  const struck = (yaw: number, beside: number, height = 1.3) => {
    Object.assign(man, { yaw });
    const from: V3 = { x: beside, y: height, z: 20 },
      to: V3 = { x: beside, y: height, z: -20 },
      t = Math.min(...hitCentres(man).map((c) => raySphere(from, to, c, hitRadius(man))));
    expect(t).toBeLessThan(1);
    const shot = { damage: 1, vx: 0, vy: 0, vz: -300 } as Projectile;
    projectileDamage(g, shot, { x: beside, y: height, z: 20 - 40 * t }, man);
    return shot.zone;
  };
  for (let turn = 0; turn < 16; turn++) expect(struck((turn * Math.PI) / 8, 0)).toBe("chest");
  expect(struck(0, 0.3, 1.15)).toBe("arms");
  expect(struck(Math.PI, 0.3, 1.15)).toBe("arms");
});

it("reaches the head of a man who creeps past bent over", () => {
  const man = { x: 0, y: 0, z: 0, yaw: Math.PI / 2, crouched: true, vx: crouchRules.speed, vz: 0 };
  // Where the drawn head is, measured from the soldier's model as he goes: 0.44 m ahead of his feet.
  const at = (ahead: number, y: number) =>
    hitCentres(man).some((c) => raySphere({ x: ahead, y, z: 20 }, { x: ahead, y, z: -20 }, c, hitRadius(man)) < 1);
  expect(at(0.44, 1.1)).toBe(true);
  expect(at(0, 1.05)).toBe(true);
  expect(at(-0.35, 1.05)).toBe(false);
});
