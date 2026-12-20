import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { groundHeight, industrialMap, type MapDefinition } from "./map";
import { artilleryExplosionProfile, grenadeExplosionProfile } from "./destruction";
import { buried, concuss, concussionStrength, inTrench, recoverShock, shellShockRules } from "./shell-shock";
import { trenchMap } from "./trench-map";
import { hillHeight } from "./map";
import { botAimOffset } from "./bot-aim";

const open: MapDefinition = {
  ...industrialMap,
  boxes: [],
  spawn: { blue: { x: -25, z: 0 }, red: { x: 25, z: 0 } },
  scoring: "eliminations",
};
function scene() {
  const g = new Game(new WorldCollision(open), false, 5000, 12345, undefined, { map: open });
  const p = g.players[0];
  Object.assign(p, { x: 0, z: 0, y: groundHeight(0, 0, g.map), protectedUntil: 0, hp: 100 });
  return { g, p };
}
const burst = (g: Game, x: number) => ({ x, y: groundHeight(x, 0, g.map) + 0.1, z: 0 });

describe("shell shock", () => {
  it("weakens with distance, earth between and a smaller blast", () => {
    const near = concussionStrength(artilleryExplosionProfile, 5, false),
      far = concussionStrength(artilleryExplosionProfile, 15, false);
    expect(near).toBeGreaterThan(far);
    expect(concussionStrength(artilleryExplosionProfile, 5, true)).toBeCloseTo(near * shellShockRules.sheltered);
    expect(concussionStrength(grenadeExplosionProfile, 5, false)).toBeLessThan(near);
    expect(concussionStrength(artilleryExplosionProfile, artilleryExplosionProfile.radius * shellShockRules.reach, false)).toBe(0);
  });
  it("knocks a man down when a shell bursts close in the open, and leaves him shaken", () => {
    const { g, p } = scene();
    g.explode(burst(g, 6.5), -1, null, artilleryExplosionProfile);
    expect(p.hp).toBeGreaterThan(0);
    expect(p.hp).toBeLessThan(100);
    expect(p.concussedAt).toBe(g.tick);
    expect(p.concussion).toBeGreaterThanOrEqual(shellShockRules.knock);
    expect(p.staggerUntil).toBe(g.tick + shellShockRules.knockTicks);
    expect(p.shock).toBeGreaterThan(0.2);
  });
  it("only rattles a man farther off, or lying flat", () => {
    const { g, p } = scene();
    g.explode(burst(g, 14), -1, null, artilleryExplosionProfile);
    expect(p.hp).toBe(100);
    expect(p.concussion).toBeGreaterThan(0);
    expect(p.staggerUntil).toBeLessThanOrEqual(g.tick);
    const flat = scene();
    flat.p.prone = true;
    flat.g.explode(burst(flat.g, 7.5), -1, null, artilleryExplosionProfile);
    expect(flat.p.staggerUntil).toBeLessThanOrEqual(flat.g.tick);
  });
  it("drains once the shelling has been quiet a while", () => {
    const { g, p } = scene();
    g.explode(burst(g, 12), -1, null, artilleryExplosionProfile);
    const shaken = p.shock!;
    for (let i = 0; i < shellShockRules.hold; i++) {
      g.tick++;
      recoverShock(g, p);
    }
    expect(p.shock).toBe(shaken);
    for (let i = 0; i < shellShockRules.drainTicks + 2; i++) {
      g.tick++;
      recoverShock(g, p);
    }
    expect(p.shock).toBe(0);
  });
  it("spreads a shaken bot's aim", () => {
    const { g, p } = scene();
    g.step(idle());
    const steady = botAimOffset(p, 40, 0.02);
    p.shock = 1;
    const shaken = botAimOffset(p, 40, 0.02);
    expect(Math.hypot(shaken.yaw, shaken.pitch)).toBeGreaterThan(Math.hypot(steady.yaw, steady.pitch) * 1.8);
  });
  it("half-buries a man down in a trench: he digs out with Interact, or a mate pulls him free", () => {
    const g = new Game(new WorldCollision(trenchMap), true, 5000, 12345, undefined, { map: trenchMap, teamSize: 4, humanPlayerIds: [0] });
    g.bots = false;
    const p = g.players[0];
    const mate = g.players.find((q) => q.team === p.team && q !== p)!;
    // On open ground a close burst knocks him down but buries no one.
    Object.assign(p, { y: hillHeight(p.x, p.z, g.map) + trenchMap.terrain!.bankHeight, protectedUntil: 0 });
    expect(inTrench(g, p)).toBe(false);
    concuss(g, p, 0.9, false);
    expect(buried(g, p)).toBe(false);
    // Down on a trench floor the wall comes in on him.
    p.y = hillHeight(p.x, p.z, g.map) + 0.2;
    expect(inTrench(g, p)).toBe(true);
    concuss(g, p, shellShockRules.bury - 0.01, true);
    expect(buried(g, p)).toBe(false);
    concuss(g, p, 0.9, true);
    expect(buried(g, p)).toBe(true);
    const until = p.buriedUntil!;
    // Stuck: no move, no fire; each press digs a second off.
    const x = p.x;
    g.step({ ...idle(), x: 1, fire: true, interact: true });
    expect(p.x).toBeCloseTo(x, 3);
    expect(p.buriedUntil).toBe(until - shellShockRules.digPress);
    g.step({ ...idle(), interact: false });
    g.step({ ...idle(), interact: true });
    expect(p.buriedUntil).toBe(until - 2 * shellShockRules.digPress);
    // A mate beside him pulls him out at once.
    Object.assign(mate, { x: p.x + 1, z: p.z, y: p.y, hp: 100 });
    g.commandOverride = (_g, q) => (q === mate ? { ...idle(), interact: q.commandInteractHeld ? false : true } : undefined);
    g.step({ ...idle() });
    expect(buried(g, p)).toBe(false);
  });
});
