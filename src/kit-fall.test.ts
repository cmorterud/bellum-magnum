import { expect, it } from "vitest";
import * as pc from "playcanvas";
import { testYard, type Box, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { collapseDamage } from "./combat-rules";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { artilleryExplosionProfile } from "./destruction";
import { buildKitHouse } from "./house-kit";
import { tenement } from "./house-kit-plans";
import { insideCrushZone, kitCrushZone, kitFall, kitFallPose, kitFallSeconds, kitWarningPose, kitFallRules } from "./kit-fall";
import { collapseEscape } from "./squads";
import { KitCollapseView, kitCollapseRules, type KitCollapseHost } from "./kit-collapse-view";

const flat = (): MapDefinition => ({
  ...testYard,
  width: 90,
  depth: 90,
  boxes: [],
  buildings: [],
  navigationPoints: [],
  spawn: { blue: { x: -38, z: 0 }, red: { x: 38, z: 0 } },
  sectors: [{ id: "A", name: "A", x: 36, z: 36 }] as MapDefinition["sectors"],
  terrain: {
    bankHeight: 0,
    cellSize: 1,
    columns: 90,
    rows: 90,
    heights: new Float32Array(90 * 90),
    rectangles: [],
    ramps: [],
    lining: [],
    craters: [],
  },
});
const tenementScene = (bots = false) => {
  const map = flat();
  buildKitHouse(map, tenement, { id: "house", x: 0, z: 0, baseY: 0 });
  return new Game(new WorldCollision(map), bots, 6000, 7, undefined, { map, ambientArtillery: false, ...(bots ? { teamSize: 2 } : {}) });
};
const pinpoint = {
  ...artilleryExplosionProfile,
  damage: 0,
  structuralDamage: 300,
  structuralRadius: 0.05,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};
// Knock out the tenement's front wing bearing walls (from outside the north face).
const dropFrontWing = (g: Game) => {
  const kit = g.map.buildings![0].kit!,
    wing = (id: string) => kit.wings.find((w) => w.id === id)!;
  const shared = new Set([...wing("core").parts, ...wing("rear").parts]);
  for (const id of wing("front").bearing.filter((id) => !shared.has(id))) {
    const b = g.map.destruction!.objects[id].original;
    if (g.map.destruction!.objects[id].stage !== 2)
      g.explode({ x: b.x, y: (b.baseY ?? 0) + b.h / 2, z: b.z - b.d / 2 - 0.005 }, -1, null, pinpoint);
  }
};
const failingWalls = (g: Game) =>
  Object.keys(g.map.destruction!.failing ?? {})
    .map((id) => g.map.destruction!.objects[id].original)
    .filter((b) => b.architecture?.part === "wall");

it("topples exterior walls outward and interior walls to a side fixed by their id", () => {
  const g = tenementScene();
  const walls = g.map.boxes.filter((b) => b.architecture?.part === "wall");
  for (const b of walls.filter((b) => b.architecture!.exterior)) {
    const f = kitFall(g.map, b),
      along = b.w >= b.d;
    expect(f.mode).toBe("topple");
    expect(along ? f.dir.z : f.dir.x).toBe(b.architecture!.exterior);
    // The hinge sits on the face it falls toward, at the piece's foot.
    expect(Math.hypot(f.hinge.x - b.x, f.hinge.z - b.z)).toBeCloseTo((along ? b.d : b.w) / 2, 5);
    expect(f.hinge.y).toBe(b.baseY ?? 0);
  }
  const inner = walls.find((b) => !b.architecture!.exterior)!;
  expect(kitFall(g.map, inner)).toEqual(kitFall(g.map, { ...inner }));
  const floor = g.map.boxes.find((b) => b.architecture?.part === "floor" && b.architecture.level > 0)!;
  expect(kitFall(g.map, floor).mode).toBe("drop");
});

it("only lets a wall whose top stands well above the ground hurt anyone, out to where it lands", () => {
  const low: Box = {
    id: "low",
    x: 0,
    z: 0,
    w: 2.5,
    d: 0.44,
    h: 1,
    baseY: 0,
    kind: "masonry",
    architecture: { building: "b", part: "wall", level: 0, exterior: 1 },
  };
  expect(kitCrushZone(kitFall(flat(), low))).toBeNull();
  const high: Box = { ...low, id: "high", baseY: 3.4, h: 1.15 };
  const fall = kitFall(flat(), high),
    zone = kitCrushZone(fall)!;
  expect(fall.reach).toBeCloseTo(1.15 + kitFallRules.thrown * 3.4, 5);
  expect(insideCrushZone(zone, { x: 0, y: 0, z: 0.22 + fall.reach - 0.1 })).toBe(true);
  expect(insideCrushZone(zone, { x: 0, y: 0, z: 0.22 + fall.reach + 0.6 })).toBe(false);
  expect(insideCrushZone(zone, { x: 2, y: 0, z: 1 })).toBe(false);
  // Inside the building, or on the floor above, is not where it lands.
  expect(insideCrushZone(zone, { x: 0, y: 0, z: -1 })).toBe(false);
  expect(insideCrushZone(zone, { x: 0, y: 3.4, z: 1 })).toBe(false);
});

it("leans a little through the warning, then goes over flat and lands on the ground", () => {
  const high: Box = {
    id: "high",
    x: 0,
    z: 0,
    w: 2.5,
    d: 0.44,
    h: 1.15,
    baseY: 3.4,
    kind: "masonry",
    architecture: { building: "b", part: "wall", level: 1, exterior: -1 },
  };
  const fall = kitFall(flat(), high);
  expect(kitWarningPose(fall, 0, 0).angle).toBeCloseTo(0, 5);
  const late = kitWarningPose(fall, 1, 1.2).angle;
  expect(late).toBeGreaterThan(kitFallRules.lean - 0.5);
  expect(late).toBeLessThan(kitFallRules.lean + 0.5);
  const total = kitFallSeconds(fall, high.h);
  expect(total).toBeGreaterThanOrEqual(kitFallRules.minFall);
  expect(total).toBeLessThanOrEqual(kitFallRules.maxFall);
  expect(kitFallPose(fall, high.h, total * 0.5).landed).toBe(false);
  const end = kitFallPose(fall, high.h, total);
  expect(end).toMatchObject({ angle: 90, landed: true });
  expect(end.drop).toBeCloseTo(3.4, 5);
  // Where it lies (thrown out plus its own height) is where it hurts.
  expect(end.out + high.h).toBeCloseTo(fall.reach, 5);
  const slab: Box = {
    id: "slab",
    x: 0,
    z: 0,
    w: 2.5,
    d: 2.5,
    h: 0.2,
    baseY: 3.4,
    kind: "wood",
    architecture: { building: "b", part: "floor", level: 1 },
  };
  const drop = kitFall(flat(), slab),
    down = kitFallPose(drop, slab.h, kitFallSeconds(drop, slab.h));
  expect(down.drop).toBeCloseTo(3.4, 5);
  expect(down.angle).toBeGreaterThan(20);
});

it("hurts a soldier standing where a toppling wall lands, and not one beside its strip", () => {
  const standAt = (at: (zone: NonNullable<ReturnType<typeof kitCrushZone>>) => { x: number; z: number }) => {
    const g = tenementScene(),
      p = g.players[0];
    dropFrontWing(g);
    const zone = failingWalls(g)
      .map((b) => kitCrushZone(kitFall(g.map, b)))
      .find((z) => !!z && z.minZ < -8)!;
    expect(zone).toBeTruthy();
    Object.assign(p, { ...at(zone), y: 0, protectedUntil: 0 });
    for (let i = 0; i < 60; i++) g.step(idle());
    return p.hp;
  };
  expect(standAt((z) => ({ x: (z.minX + z.maxX) / 2, z: (z.minZ + z.maxZ) / 2 }))).toBe(100 - collapseDamage);
  expect(standAt((z) => ({ x: (z.minX + z.maxX) / 2, z: z.minZ - 1.5 }))).toBe(100);
});

it("sends a bot in a toppling wall's strip along the wall, out of it", () => {
  const g = tenementScene(true);
  dropFrontWing(g);
  const walls = failingWalls(g)
    .map((b) => ({ b, f: kitFall(g.map, b) }))
    .filter(({ f }) => kitCrushZone(f));
  const { b, f } = walls.find(({ f }) => f.dir.z === -1)!;
  const p = g.players.find((q) => !g.humanPlayerIds.includes(q.id))!;
  Object.assign(p, { x: b.x + 0.3, z: f.hinge.z - 1.2, y: 0, mantle: null, fall: null });
  const c = collapseEscape(g, p);
  expect(c).not.toBeNull();
  expect(c!.sprint).toBe(true);
  // Across the fall direction, not further out along it.
  expect(Math.abs(c!.x)).toBe(1);
  expect(c!.z).toBe(0);
});

it("leans failing pieces near the camera, drops them when let go and raises one dust cloud per landing spot", () => {
  const g = tenementScene();
  const add = pc.Entity.prototype.addComponent;
  pc.Entity.prototype.addComponent = function () {
    return null as never;
  };
  try {
    const visuals = new Map<string, pc.Entity>();
    const root = new pc.Entity("root");
    for (const b of g.map.boxes)
      if (b.id && b.architecture) {
        const e = new pc.Entity(b.id);
        root.addChild(e);
        visuals.set(b.id, e);
      }
    const thrown: number[] = [];
    const host: KitCollapseHost = {
      device: new pc.NullGraphicsDevice(),
      root,
      map: g.map,
      wind: { dir: { x: 1, z: 0 }, strength: 0.3, gust: 0 },
      camera: () => new pc.Vec3(0, 2, -20),
      take: (id) => {
        const e = visuals.get(id) ?? null;
        visuals.delete(id);
        return e;
      },
      debris: (_at, _kind, count) => {
        thrown.push(count);
      },
      debrisKind: () => "stone",
      // No render components here to let go of it first.
      dustMaterial: () => Object.assign(new pc.StandardMaterial(), { destroy() {} }),
      view: () => new pc.Entity(),
    };
    const view = new KitCollapseView(host);
    dropFrontWing(g);
    const failing = Object.keys(g.map.destruction!.failing!);
    view.update(1 / 60, g.tick, 0);
    expect(view.stats.leaning).toBe(Math.min(failing.length, kitCollapseRules.moving));
    for (let i = 0; i < 30; i++) view.update(1 / 30, g.tick, 0);
    // Grit trickles while it leans.
    expect(thrown.length).toBeGreaterThan(failing.length);
    view.letGo(failing, g.tick);
    for (let i = 0; i < 60; i++) view.update(1 / 30, g.tick, 0);
    expect(view.stats.leaning + view.stats.falling).toBe(0);
    expect(view.stats.landed).toBe(Math.min(failing.length, kitCollapseRules.moving));
    expect(view.stats.clouds).toBeGreaterThan(0);
    expect(view.stats.clouds).toBeLessThanOrEqual(kitCollapseRules.clouds);
    view.clear();
    expect(view.stats.peak).toBeLessThanOrEqual(kitCollapseRules.moving);
  } finally {
    pc.Entity.prototype.addComponent = add;
  }
});
