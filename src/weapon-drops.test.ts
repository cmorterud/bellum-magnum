import { test, expect } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { testYard, groundHeight, type MapDefinition } from "./map";
import { trenchMap } from "./trench-map";
import { dropCenter, dropFrame, dropShape, nearestDrop, weaponDropRules, advanceWeaponDrops, wakeWeaponDrops } from "./weapon-drops";
import { scoped } from "./loadouts";
import { carriesAntiTank } from "./anti-tank";

function field(map: MapDefinition = { ...testYard, id: "trenches", boxes: [] }) {
  const g = new Game(new WorldCollision(map), true, 10000, 5, undefined, { map, teamSize: 2, ambientArtillery: false });
  g.commandOverride = () => idle();
  g.step(idle());
  // Only what falls here: the weapons lying by the flags are cleared away.
  g.weaponDrops.list = [];
  const [p, ally, enemy, other] = g.players;
  Object.assign(p, { x: 0, y: groundHeight(0, 0, g.map), z: 0, yaw: 0, protectedUntil: 0 });
  Object.assign(ally, { x: 20, z: 20, protectedUntil: 0 });
  Object.assign(enemy, { x: 0.8, y: groundHeight(0.8, -3, g.map), z: -3, yaw: Math.PI, protectedUntil: 0 });
  Object.assign(other, { x: 20, z: -20, protectedUntil: 0 });
  return { g, p, ally, enemy, other };
}
const kill = (g: Game, victim: Game["players"][number], from = { x: 0, y: 1.6, z: 0 }) =>
  (g as unknown as { damage: (v: unknown, n: number, s: number, t: unknown, d: unknown) => void }).damage(victim, 1000, 0, "blue", {
    kind: "bullet",
    weapon: "test",
    from,
  });
const settle = (g: Game, ticks = 150) => {
  for (let i = 0; i < ticks; i++) g.step(idle());
};

test("a soldier killed drops the weapon in hand, with its rounds, and it tumbles to rest on the ground", () => {
  const { g, enemy } = field();
  enemy.ammo = 3;
  enemy.reserve = 17;
  kill(g, enemy);
  expect(g.weaponDrops.list).toHaveLength(1);
  const drop = g.weaponDrops.list[0];
  expect(drop.weapon).toMatchObject({ id: enemy.weaponId, ammo: 3, reserve: 17 });
  expect(enemy.weaponDropped).toBe(true);
  expect(g.events.some((e) => e.type === "weaponDrop")).toBe(true);
  const start = dropCenter(drop),
    fellAt = Math.hypot(enemy.x, enemy.z);
  expect(start.y).toBeGreaterThan(enemy.y + 0.8);
  settle(g);
  expect(drop.resting).toBe(true);
  // Rigid: the three links keep their lengths.
  for (let i = 0; i < 3; i++) {
    const a = drop.points[i],
      b = drop.points[(i + 1) % 3],
      la = drop.local[i],
      lb = drop.local[(i + 1) % 3];
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeCloseTo(Math.hypot(la.x - lb.x, la.y - lb.y, la.z - lb.z), 2);
  }
  // On the ground and lying on its side: every point at the surface.
  for (const q of drop.points) expect(q.y - groundHeight(q.x, q.z, g.map)).toBeLessThan(0.06);
  const frame = dropFrame(drop.points, drop.local);
  expect(Math.abs(frame.x.y)).toBeGreaterThan(0.9);
  // The shot pushed it away from the shooter (at the origin, north of it).
  const end = dropCenter(drop);
  expect(Math.hypot(end.x, end.z)).toBeGreaterThan(fellAt - 0.5);
});

test("the frame rebuilt from the body points puts the model's own points back", () => {
  const { g, enemy } = field();
  kill(g, enemy);
  settle(g, 5);
  const drop = g.weaponDrops.list[0],
    f = dropFrame(drop.points, drop.local);
  drop.local.forEach((l, i) => {
    const w = {
      x: f.origin.x + f.x.x * l.x + f.y.x * l.y + f.z.x * l.z,
      y: f.origin.y + f.x.y * l.x + f.y.y * l.y + f.z.y * l.z,
      z: f.origin.z + f.x.z * l.x + f.y.z * l.y + f.z.z * l.z,
    };
    expect(Math.hypot(w.x - drop.points[i].x, w.y - drop.points[i].y, w.z - drop.points[i].z)).toBeLessThan(0.02);
  });
});

test("the drop is seeded, not drawn from the battle's random stream", () => {
  const a = field(),
    b = field();
  b.g.random();
  b.g.random();
  kill(a.g, a.enemy);
  kill(b.g, b.enemy);
  settle(a.g, 60);
  settle(b.g, 60);
  expect(dropCenter(a.g.weaponDrops.list[0]).x).toBeCloseTo(dropCenter(b.g.weaponDrops.list[0]).x, 6);
  const c = field();
  const seed = c.g.seed;
  kill(c.g, c.enemy);
  expect(c.g.seed).toBe(seed);
});

test("the player takes up an enemy rifle in place of their own, which is laid down", () => {
  const { g, p, enemy } = field();
  const own = p.weaponId;
  enemy.ammo = 2;
  enemy.reserve = 10;
  kill(g, enemy);
  settle(g);
  const drop = g.weaponDrops.list[0],
    c = dropCenter(drop);
  Object.assign(p, { x: c.x + 0.4, z: c.z, y: groundHeight(c.x + 0.4, c.z, g.map) });
  p.ammo = 4;
  expect(nearestDrop(g, p)).toBe(drop);
  g.step({ ...idle(), interact: true });
  expect(p.weaponId).toBe(enemy.weaponId);
  expect(p.inventory!.primary.id).toBe(enemy.weaponId);
  expect([p.ammo, p.reserve]).toEqual([2, 10]);
  expect(p.scavenged).toBe(true);
  expect(g.events.some((e) => e.type === "weaponPickup" && e.actor === p.id)).toBe(true);
  // Their own rifle now lies on the ground with the 4 rounds left in it.
  expect(g.weaponDrops.list).toHaveLength(1);
  expect(g.weaponDrops.list[0].weapon).toMatchObject({ id: own, ammo: 4 });
  // The next life brings the chosen kit's own rifle back.
  p.hp = 0;
  g.respawn(p);
  expect(p.weaponId).toBe(own);
  expect(p.scavenged).toBe(false);
});

test("taking up a scoped or anti-tank rifle brings its sights and rounds with it", () => {
  const { g, p, enemy } = field();
  g.selectLoadout(enemy, "marksman");
  g.respawn(enemy);
  Object.assign(enemy, { x: 0.8, y: groundHeight(0.8, -3, g.map), z: -3, protectedUntil: 0 });
  kill(g, enemy);
  settle(g);
  const c = dropCenter(g.weaponDrops.list[0]);
  Object.assign(p, { x: c.x, z: c.z, y: groundHeight(c.x, c.z, g.map) });
  g.step({ ...idle(), interact: true });
  expect(p.loadout).toBe("marksman");
  expect(scoped(p)).toBe(true);
  expect(p.pendingLoadout).toBe("rifleman");
  // And an anti-tank rifle.
  const t = field({ ...trenchMap });
  t.g.tanks.enabled = true;
  t.g.selectLoadout(t.enemy, "antiTank");
  t.g.respawn(t.enemy);
  Object.assign(t.enemy, { x: t.p.x + 0.8, y: groundHeight(t.p.x + 0.8, t.p.z - 3, t.g.map), z: t.p.z - 3, protectedUntil: 0 });
  kill(t.g, t.enemy, { x: t.p.x, y: t.p.y + 1.6, z: t.p.z });
  settle(t.g);
  const d = dropCenter(t.g.weaponDrops.list[0]);
  Object.assign(t.p, { x: d.x, z: d.z, y: groundHeight(d.x, d.z, t.g.map) });
  t.g.step({ ...idle(), interact: true });
  expect(carriesAntiTank(t.p)).toBe(true);
});

test("the set-up kits, tank crews and redeploys drop nothing; a holstered rifle still falls", () => {
  const { g, p, enemy, other } = field();
  g.selectLoadout(enemy, "emplacement");
  g.respawn(enemy);
  kill(g, enemy);
  expect(g.weaponDrops.list).toHaveLength(0);
  other.tank = 0;
  kill(g, other);
  other.tank = undefined;
  expect(g.weaponDrops.list).toHaveLength(0);
  (g as unknown as { damage: (v: unknown, n: number, s: number, t: unknown, d: unknown) => void }).damage(p, 1000, p.id, null, {
    kind: "redeploy",
    weapon: "Redeploy",
  });
  expect(g.weaponDrops.list).toHaveLength(0);
  const q = field();
  q.g.players[2].equippedSlot = "sidearm";
  kill(q.g, q.enemy);
  expect(q.g.weaponDrops.list).toHaveLength(1);
  expect(q.enemy.weaponDropped).toBe(false);
});

test("live drops are capped, oldest at rest first, and expire", () => {
  const { g, enemy } = field();
  for (let i = 0; i < weaponDropRules.max + 5; i++) {
    enemy.hp = 100;
    kill(g, enemy);
    if (i === 0) settle(g, 60);
  }
  expect(g.weaponDrops.list).toHaveLength(weaponDropRules.max);
  expect(g.weaponDrops.list.every((d) => d.id > 1)).toBe(true);
  g.tick += weaponDropRules.lifetimeTicks + 1;
  advanceWeaponDrops(g);
  expect(g.weaponDrops.list).toHaveLength(0);
});

test("a blast wakes a resting weapon and throws it", () => {
  const { g, enemy } = field();
  kill(g, enemy);
  settle(g);
  const drop = g.weaponDrops.list[0],
    before = dropCenter(drop);
  wakeWeaponDrops(g, { x: before.x - 1, y: before.y, z: before.z }, 5, 6);
  expect(drop.resting).toBe(false);
  settle(g, 10);
  expect(dropCenter(drop).x).toBeGreaterThan(before.x);
});

test("the body points come from the drawn weapon: a rifle is long, a pistol short", () => {
  const rifle = dropShape("serviceRifle", "SMLE Mk III"),
    pistol = dropShape("pistol", "Webley Mk VI");
  expect(rifle[1].z - rifle[0].z).toBeGreaterThan(1);
  expect(pistol[1].z - pistol[0].z).toBeLessThan(0.5);
});

// Co-op clients draw the Worker's soldiers: a man whose weapon fell must reach
// them without it, or he dies still holding a second copy of the dropped one.
test("co-op soldier snapshots say whose weapon fell", async () => {
  const { decodeSoldier, soldierSnapshot } = await import("./coop/soldier-snapshot");
  const g = new Game(new WorldCollision(testYard), false, 600, 3, undefined, { map: testYard, teamSize: 2 });
  const p = g.players.at(-1)!;
  p.weaponDropped = true;
  expect(decodeSoldier(soldierSnapshot(p, g.tick)).weaponDropped).toBe(true);
  p.weaponDropped = false;
  expect(decodeSoldier(soldierSnapshot(p, g.tick)).weaponDropped).toBeFalsy();
});

// The page keeps the kit he wears then (src/render/shared.ts wornClass).
test("co-op soldier snapshots say who carries a weapon taken from the ground", async () => {
  const { decodeSoldier, soldierSnapshot } = await import("./coop/soldier-snapshot");
  const g = new Game(new WorldCollision(testYard), false, 600, 3, undefined, { map: testYard, teamSize: 2 });
  const p = g.players.at(-1)!;
  expect(decodeSoldier(soldierSnapshot(p, g.tick)).scavenged).toBeFalsy();
  p.scavenged = true;
  expect(decodeSoldier(soldierSnapshot(p, g.tick)).scavenged).toBe(true);
});
