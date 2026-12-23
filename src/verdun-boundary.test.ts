import { expect, it } from "vitest";
import { boundaryWireGeometry } from "./boundary-wire";
import { beyondPlayArea, groundHeight, inBoundaryWire, playArea } from "./map";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import type { Event as GameEvent } from "./sim-types";
import { idle } from "./command";
import { verdunMap } from "./verdun-map";
import { souvilleGate } from "./maps/verdun/gate";

const area = playArea(verdunMap);

it("rings Verdun's 304 by 128 m field with a 16 m dead zone", () => {
  expect(area).toEqual({ width: 304, depth: 128 });
  expect([verdunMap.width, verdunMap.depth]).toEqual([336, 160]);
  // Whole 8 m terrain patches tile the map exactly, edge to edge.
  expect((verdunMap.width / 2) % 8).toBe(0);
  expect((verdunMap.depth / 2) % 8).toBe(0);
  expect(verdunMap.boundary).toMatchObject({ warningTicks: 150, wireDepth: 3 });
  const t = verdunMap.terrain!;
  const inside = [
    ...Object.values(verdunMap.spawn),
    ...verdunMap.sectors,
    ...t.shelterBays!,
    ...t.ramps,
    ...t.trenchLines!.flatMap((l) => l.sections),
    ...t.communicationRoutes!.flatMap((r) => r.points),
  ];
  for (const point of inside) expect(beyondPlayArea(point.x, point.z, verdunMap)).toBeLessThan(-4);
  // Every tree, log and stump stands in the field, short of the wire; only the fort's wall stands in its line.
  for (const b of [...verdunMap.boxes, ...verdunMap.vegetation!])
    if (!b.id?.startsWith("souville-gate-")) expect(beyondPlayArea(b.x, b.z, verdunMap)).toBeLessThan(-1);
  expect(inBoundaryWire(-153.5, 0, verdunMap)).toBe(true);
  expect(inBoundaryWire(0, 65, verdunMap)).toBe(true);
  expect(inBoundaryWire(-151.5, 0, verdunMap)).toBe(false);
  expect(inBoundaryWire(-158, 0, verdunMap)).toBe(false);
  // The dead zone beyond the wire is level, open ground.
  for (const [x, z] of [
    [-160, 0],
    [160, 20],
    [0, -72],
    [-60, 72],
    [90, -76],
  ])
    expect(groundHeight(x, z, verdunMap)).toBeCloseTo(t.bankHeight, 1);
  const wire = boundaryWireGeometry(verdunMap);
  expect(wire.pickets.bases.length).toBeGreaterThan(500);
  for (const b of wire.pickets.bases) expect(beyondPlayArea(b.x, b.z, verdunMap)).toBeGreaterThan(0);
  // Fort Souville's wall closes its own stretch: no wire runs through the gate.
  expect(wire.pickets.bases.some((b) => b.x < -150 && Math.abs(b.z - souvilleGate.z) < 31)).toBe(false);
});

it("shells a soldier who walks out past Verdun's wire and stays there", () => {
  const g = new Game(new WorldCollision(verdunMap), false, 3000, 12345, undefined, { map: verdunMap, ambientArtillery: false });
  const p = g.players[0];
  Object.assign(p, { x: -153.5, z: 4, y: groundHeight(-153.5, 4, verdunMap), vx: 0, vz: 0 });
  const events: GameEvent[] = [];
  for (let i = 0; i < 220 && g.phase === "playing"; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  expect(events.find((e) => e.type === "boundary")).toMatchObject({ phase: "warning" });
  expect(p.hp).toBe(0);
  expect(p.lastDeath?.weapon).toBe("Left the battlefield");
  expect(g.players.every((q) => q.kills === 0)).toBe(true);
});

it("keeps every Verdun bot inside the play area through a seeded battle", () => {
  const g = new Game(new WorldCollision(verdunMap), true, 1200, 6842, undefined, { map: verdunMap, humanPlayerIds: [] });
  let warnings = 0,
    closest = -Infinity;
  while (g.phase === "playing") {
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    warnings += g.events.filter((e) => e.type === "boundary").length;
    for (const p of g.players) if (p.hp > 0) closest = Math.max(closest, beyondPlayArea(p.x, p.z, verdunMap));
  }
  expect(warnings).toBe(0);
  expect(closest).toBeLessThan(0);
}, 60000);
