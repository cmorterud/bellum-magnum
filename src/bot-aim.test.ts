import { expect, it } from "vitest";
import { botAimHeight, navigationSteps } from "./bot-aim";
import { exposedAimHeight } from "./combat-rules";
import type { Projectile, Soldier } from "./sim-types";
import { Game } from "./simulation";
import { projectileDamage } from "./sim/gunfire";
import { groundHeight, type MapDefinition } from "./map";
import { WorldCollision } from "./collision-world";
import { artilleryExplosionProfile, deformExplosion } from "./destruction";
import { gallipoliMap } from "./gallipoli-map";
import { prepareNavigation } from "./navigation";

const man = (over: Partial<Soldier> = {}) => ({ id: 1, x: 0, y: 0, z: 0, yaw: 0, ...over }) as Soldier;
const shooter = man({ id: 2, z: 40 });
// A field with a bank in front of the target: a ray that ends below its top is stopped.
const field = (bank = 0, terrain = true) => {
  const map = { terrain: terrain ? {} : undefined } as unknown as MapDefinition;
  return { map, collision: { ray: (_: unknown, to: { y: number }) => (to.y < bank ? 0.9 : 1) } } as unknown as Game;
};
const zoneAt = (g: Game, q: Soldier, height: number) => {
  const shot = { damage: 1 } as Projectile;
  projectileDamage(g, shot, { x: q.x, y: q.y + height, z: q.z }, q);
  return shot.zone;
};

it("aims at the chest of a man in the open, standing or crouched", () => {
  const g = field();
  for (const q of [man(), man({ crouched: true })]) expect(zoneAt(g, q, botAimHeight(g, shooter, q))).toBe("chest");
});

it("aims at the head when a parapet hides the rest of him", () => {
  const g = field(1.4),
    q = man();
  expect(botAimHeight(g, shooter, q)).toBe(exposedAimHeight(g.map, q));
  expect(zoneAt(g, q, botAimHeight(g, shooter, q))).toBe("head");
});

it("still shoots at the mirror of a raised periscope", () => {
  const g = field(),
    q = man({ periscope: { lift: 0.4, broken: false } as Soldier["periscope"] });
  expect(botAimHeight(g, shooter, q)).toBe(exposedAimHeight(g.map, q));
});

it("leaves maps whose aim is the chest already alone", () => {
  const g = field(0, false);
  expect(botAimHeight(g, shooter, man())).toBe(exposedAimHeight(g.map, man()));
});

it("a shell far off leaves a bot's checked step alone, one beside it has him check again", () => {
  prepareNavigation(gallipoliMap);
  const g = new Game(new WorldCollision(gallipoliMap), true, 480 * 30, 7, undefined, { map: gallipoliMap, teamSize: 8 });
  const p = g.players.find((q) => q.id > 0)!,
    step = { x: p.x + 3, z: p.z };
  const shell = (x: number, z: number) => {
    const change = deformExplosion(g.map, { x, y: groundHeight(x, z, g.map) + 0.1, z }, artilleryExplosionProfile, () => 1)!;
    expect(change.terrain.length).toBeGreaterThan(0);
    g.applyDestruction(-1, change);
    return g.map.destruction!.revision;
  };
  shell(p.x > 0 ? p.x - 40 : p.x + 40, p.z);
  p.path = [step];
  navigationSteps.set(p, { revision: g.map.destruction!.revision, point: step });
  const after = shell(p.x > 0 ? p.x - 40 : p.x + 40, p.z);
  expect(navigationSteps.get(p)!.revision).toBe(after);
  expect(navigationSteps.get(p)!.revision).toBeLessThan(shell(p.x + 1.5, p.z));
});
