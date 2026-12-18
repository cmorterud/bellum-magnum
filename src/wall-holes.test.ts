import { describe, expect, it } from "vitest";
import { breachVault, industrialMap, type Box, type MapDefinition } from "./map";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { planMantle } from "./movement";
import { idle } from "./command";
import { artilleryExplosionProfile, grenadeExplosionProfile, replayDestruction, type DestructionChange } from "./destruction";
import { buildKitHouse } from "./house-kit";
import { narrowTownhouse } from "./house-kit-plans";
import { architecturePieces } from "./architecture-geometry";
import { encodeState, readChange, wireChange } from "./coop/protocol";
import { holeRadius, insideHole, wallHoleRules } from "./wall-holes";

const townhouse = () => {
  const m: MapDefinition = {
    ...industrialMap,
    width: 60,
    depth: 60,
    boxes: [],
    buildings: [],
    navigationPoints: [],
    sectors: [],
    spawn: { blue: { x: -25, z: 0 }, red: { x: 25, z: 0 } },
  };
  buildKitHouse(m, narrowTownhouse, { id: "house", x: 0, z: 0, baseY: 0 });
  return new Game(new WorldCollision(m), false, 6000, 3, undefined, { map: m, ambientArtillery: false });
};
// A grenade or shell that only breaks walls: no crater, no one hurt.
const blast = (p: typeof grenadeExplosionProfile) => ({ ...p, damage: 0, craterRadius: 0, craterDepth: 0, terrainReach: 0 });
// The ground-floor front's solid middle panels, facing north (-z).
const frontMiddle = (g: Game) =>
  g.map.boxes
    .filter(
      (b) =>
        b.architecture?.part === "wall" &&
        b.architecture.level === 0 &&
        b.architecture.wallRow === 1 &&
        b.architecture.exterior !== undefined &&
        !b.architecture.opening &&
        b.w > b.d &&
        b.kind === "masonry",
    )
    .sort((a, b) => a.z - b.z || a.x - b.x)[0];
const changes = (g: Game) => g.events.flatMap((e) => (e.type === "destruction" ? [e.change] : []));
const fragments = (g: Game, id: string) => g.map.boxes.filter((b) => b.id?.startsWith(id + "~"));
const area = (b: Box) => (b.w > b.d ? b.w : b.d) * b.h;

describe("round blast holes through walls", () => {
  it("breaks a ragged round hole and keeps the brick around it, held by its neighbours", () => {
    const g = townhouse(),
      wall = frontMiddle(g),
      id = wall.id!,
      o = g.map.destruction!.objects[id];
    o.hp = 40;
    const at = { x: wall.x, y: (wall.baseY ?? 0) + wall.h / 2, z: wall.z - wall.d / 2 - 0.35 };
    g.explode(at, -1, null, blast(grenadeExplosionProfile));
    expect(o.stage).toBe(2);
    const left = fragments(g, id);
    expect(left.length).toBeGreaterThan(0);
    expect(left.length).toBeLessThanOrEqual(wallHoleRules.maxFragments);
    const kept = left.reduce((n, b) => n + area(b), 0);
    expect(kept).toBeGreaterThan(area(wall) * wallHoleRules.keepShare);
    expect(kept).toBeLessThan(area(wall) * 0.8);
    // Nothing stands where the grenade went off, and the remnants are the wall's own brick.
    for (const b of left) {
      expect(Math.abs(b.x - at.x) < b.w / 2 && at.y > (b.baseY ?? 0) && at.y < (b.baseY ?? 0) + b.h).toBe(false);
      expect(b.kind).toBe("masonry");
      expect(b.architecture?.fragment).toBe(true);
      expect(b.architecture?.holes?.length).toBe(1);
      expect(Math.abs(b.z - wall.z)).toBeLessThan(1e-9);
    }
    // The panels above and below are drawn bitten; their collision stays whole.
    const change = changes(g).find((c) => c.breaks)!;
    expect(change.breaks!.r).toBe(holeRadius(grenadeExplosionProfile));
    const bitten = g.map.boxes.filter((b) => b.architecture?.holes?.length && !b.architecture.fragment);
    expect(bitten.length).toBeGreaterThan(0);
    for (const b of bitten) expect(g.map.destruction!.objects[b.id!].stage).not.toBe(2);
    // A rectangle no longer: across the hole's middle the gap is wider than near its top.
    const gapAt = (y: number) => {
      const solid = left.filter((b) => y > (b.baseY ?? 0) && y < (b.baseY ?? 0) + b.h);
      const west = Math.max(-Infinity, ...solid.filter((b) => b.x < at.x).map((b) => b.x + b.w / 2));
      const east = Math.min(Infinity, ...solid.filter((b) => b.x > at.x).map((b) => b.x - b.w / 2));
      return Math.min(east, wall.x + wall.w / 2) - Math.max(west, wall.x - wall.w / 2);
    };
    expect(gapAt(at.y)).toBeGreaterThan(gapAt((wall.baseY ?? 0) + wall.h - 0.05) + 0.2);
  });

  it("makes the same remnants and bites on a co-op client replaying the change off the wire", () => {
    const server = townhouse(),
      client = townhouse(),
      wall = frontMiddle(server);
    server.map.destruction!.objects[wall.id!].hp = 40;
    client.map.destruction!.objects[wall.id!].hp = 40;
    server.explode({ x: wall.x + 0.37, y: (wall.baseY ?? 0) + wall.h * 0.4, z: wall.z - 0.6 }, -1, null, blast(artilleryExplosionProfile));
    const sent = changes(server).map((c) => readChange(JSON.parse(encodeState(wireChange(c) as never))) as DestructionChange);
    expect(sent.some((c) => c.breaks)).toBe(true);
    for (const c of sent) expect(replayDestruction(client.map, c)).toBe(true);
    const shape = (g: Game) =>
      g.map.boxes
        .filter((b) => b.architecture?.fragment || b.architecture?.holes)
        .map((b) => JSON.stringify([b.id, b.x, b.z, b.w, b.d, b.h, b.baseY, b.supports, b.architecture?.holes]))
        .sort();
    expect(shape(client)).toEqual(shape(server));
    expect(shape(server).length).toBeGreaterThan(0);
    const states = (g: Game) =>
      Object.values(g.map.destruction!.objects)
        .map((o) => [o.id, o.hp, o.stage].join())
        .sort();
    expect(states(client)).toEqual(states(server));
  });

  it("drops remnants when everything holding them has gone", () => {
    const g = townhouse(),
      wall = frontMiddle(g),
      objects = g.map.destruction!.objects;
    objects[wall.id!].hp = 40;
    g.explode({ x: wall.x, y: (wall.baseY ?? 0) + wall.h / 2, z: wall.z - 0.6 }, -1, null, blast(grenadeExplosionProfile));
    const held = fragments(g, wall.id!).filter((b) => b.supports?.length);
    expect(held.length).toBeGreaterThan(0);
    // Shell every holder in turn; each remnant goes once its last holder does.
    for (const b of held)
      for (const s of b.supports!)
        if (objects[s].stage !== 2) {
          const q = objects[s].original;
          objects[s].hp = 1;
          g.explode({ x: q.x, y: (q.baseY ?? 0) + q.h / 2, z: q.z - 0.5 }, -1, null, blast(grenadeExplosionProfile));
        }
    for (const b of held) expect(objects[b.id!].stage).toBe(2);
  });

  it("leaves a panel whole-gone when the blast would spare only a sliver", () => {
    const g = townhouse(),
      wall = frontMiddle(g),
      objects = g.map.destruction!.objects;
    objects[wall.id!].hp = 1;
    // A shell bursting against the panel: its hole is wider than the panel is tall.
    g.explode(
      { x: wall.x, y: (wall.baseY ?? 0) + wall.h / 2, z: wall.z - 0.3 },
      -1,
      null,
      blast({ ...artilleryExplosionProfile, structuralDamage: 700 }),
    );
    expect(objects[wall.id!].stage).toBe(2);
    expect(fragments(g, wall.id!).length).toBe(0);
  });

  it("draws the hole round: no brick across it, whole courses around it", () => {
    const wall: Box = {
      id: "w",
      x: 0,
      z: 0,
      w: 2.5,
      d: 0.4,
      h: 2.4,
      kind: "masonry",
      baseY: 0,
      architecture: { building: "test", part: "wall", level: 0, exterior: -1, wallRow: 1, holes: [{ u: 0.2, v: 1.2, r: 0.8, s: 12345 }] },
    };
    const pieces = architecturePieces(wall, 0);
    const hole = wall.architecture!.holes![0];
    const covers = (u: number, v: number) =>
      pieces.some(
        (p) =>
          Math.abs(p.at[0] - u) < p.size[0] / 2 &&
          Math.abs(p.at[1] + wall.h / 2 - v) < p.size[1] / 2 &&
          Math.abs(p.at[2]) < 0.15 + p.size[2] / 2,
      );
    for (let u = -1.2; u <= 1.2; u += 0.1)
      for (let v = 0.05; v < 2.4; v += 0.1) {
        const inside = insideHole({ ...hole, r: hole.r * 0.9 }, u, v),
          outside = !insideHole({ ...hole, r: hole.r * 1.15 }, u, v);
        if (inside) expect(covers(u, v)).toBe(false);
        if (outside && Math.abs(u) < 1.15) expect(covers(u, v)).toBe(true);
      }
    // Whole walls are untouched: one panel as before.
    const plain = architecturePieces({ ...wall, architecture: { ...wall.architecture!, holes: undefined } }, 0);
    expect(plain.filter((p) => p.name === "brick wall panel" || p.name === "limewashed masonry panel").length).toBe(1);
  });

  it("lets a soldier climb through a hole whose sill is below his neck", () => {
    const g = townhouse(),
      id = "kit-house-wall-0-z-0-0-1",
      wall = g.map.boxes.find((b) => b.id === id)!,
      p = g.players[0];
    // The west wall (along z, outside to the west): stand a pace out, face in.
    const out = wall.architecture!.exterior!,
      at = { x: wall.x + out * 0.9, z: wall.z };
    const face = (x: number) => ({ ...idle(), yaw: Math.atan2(-out, 0), x, mantle: true });
    Object.assign(p, { ...at, y: 0, vx: 0, vz: 0 });
    expect(planMantle(g, p, face(0))).toBeNull();
    g.map.destruction!.objects[id].hp = 40;
    g.explode({ x: wall.x + out * 0.6, y: (wall.baseY ?? 0) + wall.h / 2, z: wall.z }, -1, null, blast(grenadeExplosionProfile));
    Object.assign(p, { ...at, y: 0, vx: 0, vz: 0 });
    const m = planMantle(g, p, face(0));
    expect(m).not.toBeNull();
    // Over the courses left under the hole, about a metre up, and in.
    expect(m!.edge.y).toBeGreaterThan(0.5);
    expect(m!.edge.y).toBeLessThan(1.6);
    g.step(face(0));
    expect(p.mantle).not.toBeNull();
    for (let i = 0; i < 40 && p.mantle; i++) g.step(idle());
    expect(p.mantle).toBeNull();
    expect((p.x - wall.x) * out).toBeLessThan(-0.4);
  });

  it("routes bots through a ground-floor hole and they climb through it", () => {
    // Flat ground and a flag inside the townhouse, a bot outside its west wall.
    const run = (holed: boolean) => {
      const map: MapDefinition = {
        ...industrialMap,
        width: 60,
        depth: 60,
        boxes: [],
        buildings: [],
        navigationPoints: [],
        sectors: [{ id: "A", x: -1.2, z: -2.5 }],
        spawn: { blue: { x: -25, z: 0 }, red: { x: 25, z: 0 } },
        terrain: {
          bankHeight: 0,
          cellSize: 1,
          columns: 60,
          rows: 60,
          heights: new Float32Array(3600),
          rectangles: [],
          ramps: [],
          lining: [],
          craters: [],
        },
      };
      buildKitHouse(map, narrowTownhouse, { id: "house", x: 0, z: 0, baseY: 0 });
      const g = new Game(new WorldCollision(map), true, 6000, 5, undefined, { map, ambientArtillery: false, teamSize: 2 });
      const id = "kit-house-wall-0-z-0-0-1",
        wall = g.map.boxes.find((b) => b.id === id)!,
        out = wall.architecture!.exterior!;
      if (holed) {
        g.map.destruction!.objects[id].hp = 40;
        g.explode({ x: wall.x + out * 0.6, y: (wall.baseY ?? 0) + wall.h / 2, z: wall.z }, -1, null, blast(grenadeExplosionProfile));
        expect(g.map.destruction!.breaches).toEqual([{ x: wall.x, z: wall.z, nx: 1, nz: 0 }]);
      }
      const p = g.players.find((q) => q.id !== g.localPlayerId)!;
      for (const q of g.players) if (q !== p) Object.assign(q, { x: 25, z: 25, hp: 0 });
      Object.assign(p, { x: wall.x + out * 3, z: wall.z, y: 0, hp: 100, objective: 0 });
      const route = pathfind(p, g.sectors[0], g.map);
      const through = route.some((q, i) => breachVault(i ? route[i - 1] : p, q, g.map));
      let climbed = false;
      for (let t = 0; t < 120; t++) {
        g.step(idle());
        climbed ||= !!p.mantle;
      }
      return { through, climbed, inside: (p.x - wall.x) * out < 0 };
    };
    // Whole, the wall sends it round by the door.
    expect(run(false)).toMatchObject({ through: false, climbed: false });
    expect(run(true)).toEqual({ through: true, climbed: true, inside: true });
  });
});
