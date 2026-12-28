import { test, expect } from "vitest";
import { easeShape, flatShape, gaitShape, groundGait, groundGaitRules } from "./ground-gait";
import { footCycle, updateFootContact } from "./foot-placement";
import { modelScene } from "../tools/model-scene";
import { trenchMap } from "./trench-map";
import { gallipoliMap } from "./gallipoli-map";
import { groundHeight, testYard, type MapDefinition } from "./map";
import { duckboards, intactBoard } from "./duckboards";
import { floodStrips, rainPonds } from "./weather";
import { idle } from "./command";

const flat: MapDefinition = { ...testYard, boxes: [], width: 40, depth: 40 };
const at = (map: MapDefinition, x: number, z: number) => ({ x, z, y: groundHeight(x, z, map) });

// The shell hole with the most water in it at full flood: many hold only a shallow pool.
const deepPond = () => rainPonds(trenchMap).reduce((a, b) => (b.high - b.low > a.high - a.low ? b : a));

test("Ypres in the rain: shell holes are a wade that deepens with the flood, trench floors drag, duckboards are firm", () => {
  const pond = deepPond();
  const early = groundGait(trenchMap, at(trenchMap, pond.x, pond.z), 0.2),
    full = groundGait(trenchMap, at(trenchMap, pond.x, pond.z), 1);
  expect(full.depth).toBeGreaterThan(early.depth);
  expect(full.depth).toBeGreaterThan(0.3);
  expect(gaitShape(full, 1, 0, 0).wade).toBeGreaterThan(0.8);
  expect(gaitShape(early, 1, 0, 0).wade).toBeLessThan(gaitShape(full, 1, 0, 0).wade);
  const strip = floodStrips(trenchMap)[0],
    sx = (strip.x0 + strip.x1) / 2,
    sz = (strip.z0 + strip.z1) / 2;
  const floor = groundGait(trenchMap, at(trenchMap, sx, sz), 1);
  expect(floor.drag).toBeGreaterThan(0.2);
  expect(floor.mud).toBe(1);
  // A level trench floor between two walls is not a slope.
  expect(Math.hypot(floor.gx, floor.gz)).toBeLessThan(0.1);
  const board = duckboards(trenchMap).find((b) => intactBoard(b, trenchMap))!;
  const boards = groundGait(trenchMap, at(trenchMap, board.x, board.z), 1);
  expect(boards.mud).toBe(0);
  expect(boards.drag).toBe(0);
  // Dry Ypres keeps the churn as mud but no water to wade.
  const dry = groundGait(trenchMap, at(trenchMap, sx, sz));
  expect(dry.drag).toBe(0);
  expect(gaitShape(dry, 1, 0, 0).wade).toBe(0);
});

test("a soldier up on a fire step or floor is not in the water or mud below", () => {
  const pond = deepPond(),
    ground = groundHeight(pond.x, pond.z, trenchMap);
  const raised = groundGait(trenchMap, { x: pond.x, z: pond.z, y: ground + 1 }, 1);
  expect(raised.depth).toBe(0);
  expect(raised.mud).toBe(0);
  expect(raised.drag).toBe(0);
  expect(groundGait(flat, at(flat, 0, 0))).toEqual({ depth: 0, mud: 0, drag: 0, gx: 0, gz: 0 });
});

test("slopes: lean into the climb, lean back and take short braking steps downhill", () => {
  const hill = { depth: 0, mud: 0, drag: 0, gx: 0.4, gz: 0 };
  // Facing east (game yaw π/2 faces +x) and walking up.
  const up = gaitShape(hill, 1, 0, Math.PI / 2),
    down = gaitShape(hill, -1, 0, -Math.PI / 2),
    across = gaitShape(hill, 0, 1, Math.PI);
  expect(up.lean).toBeLessThan(-5);
  expect(up.uphill).toBeGreaterThan(0.5);
  expect(down.lean).toBeGreaterThan(1);
  expect(down.downhill).toBeGreaterThan(0.5);
  expect(down.cadence).toBeGreaterThan(up.cadence);
  expect(down.cadence).toBeGreaterThan(1.2);
  expect(Math.abs(across.lean)).toBeLessThan(0.01);
  expect(across.cadence).toBeCloseTo(1, 5);
  // Gallipoli's spurs have real grades.
  let steep = 0;
  for (let x = -40; x < 80; x += 2)
    for (let z = -40; z < 40; z += 4) {
      const g = groundGait(gallipoliMap, at(gallipoliMap, x, z));
      if (Math.hypot(g.gx, g.gz) > 0.3) steep++;
    }
  expect(steep).toBeGreaterThan(20);
});

test("the wade lifts each boot higher at a lower cadence; mud keeps the swing low; changes ease in", () => {
  const peak = (wade: number, mud: number) =>
    Math.max(...Array.from({ length: 64 }, (_, i) => footCycle((i / 64) * Math.PI * 2, 0.6, 0, 0, 1, wade, mud).lift));
  expect(peak(1, 0)).toBeGreaterThan(peak(0, 0) + 0.1);
  expect(peak(0, 1)).toBeLessThan(peak(0, 0) * 0.8);
  expect(footCycle(0, 0.6, 0, 0, 1, 1, 0).duty).toBeGreaterThan(footCycle(0, 0.6, 0, 0, 1, 0, 0).duty);
  const deep = gaitShape({ depth: 0.5, mud: 1, drag: 0, gx: 0, gz: 0 }, 1, 0, 0);
  expect(deep.wade).toBe(1);
  expect(deep.cadence).toBeCloseTo(groundGaitRules.wadeCadence, 5);
  expect(deep.mud).toBe(0);
  const shape = flatShape();
  easeShape(shape, deep, 1 / 60);
  expect(shape.wade).toBeGreaterThan(0);
  expect(shape.wade).toBeLessThan(0.2);
  for (let i = 0; i < 120; i++) easeShape(shape, deep, 1 / 60);
  expect(shape.wade).toBeGreaterThan(0.98);
});

test("a planted boot in mud slips back a few centimetres, once, then holds", () => {
  const input = {
    x: 0,
    z: 0,
    rootY: 0,
    yaw: 0,
    phase: 0.05,
    motion: 0.6,
    sprint: 0,
    crouch: 0,
    forward: 1,
    sideways: 0,
    side: -1,
    revision: 0,
    mud: 1,
    dt: 1 / 60,
  };
  let contact = updateFootContact(undefined, input, flat)!.contact;
  const start = { x: contact.x, z: contact.z };
  const gait = footCycle(0, 0.6, 0, 0),
    speed = 2.7;
  let z = 0;
  // Walk the body forward (-z) through one stance at 2.7 m/s.
  for (let phase = 0.05; ; ) {
    const dz = speed / 60;
    phase += (dz * 2 * Math.PI) / gait.length;
    if (phase >= gait.duty * Math.PI * 2 - 0.02) break;
    z -= dz;
    contact = updateFootContact(contact, { ...input, z, phase }, flat)!.contact;
    expect(contact.stance).toBe(true);
  }
  const slip = Math.hypot(contact.x - start.x, contact.z - start.z);
  expect(contact.z).toBeGreaterThanOrEqual(start.z);
  expect(slip).toBeGreaterThan(0.005);
  expect(slip).toBeLessThanOrEqual(groundGaitRules.mudSlip + 1e-6);
});

test("walking through a flooded shell hole the rendered boots lift clear and the rifle rides higher, simulation untouched", () => {
  const pond = deepPond();
  const walk = (flood: number | undefined) => {
    const { r, p, destroy } = modelScene("german");
    try {
      r.map = trenchMap;
      r.gaitFlood = flood;
      const rig = r.soldiers[0];
      p.command = { ...idle(), z: -1 };
      const before = structuredClone(p);
      let lift = 0,
        rifle = -Infinity,
        wade = 0;
      for (let i = 0; i < 150; i++) {
        const x = pond.x,
          z = pond.z + 0.6 - i * 0.008,
          y = groundHeight(x, z, trenchMap);
        r.people[0].setPosition(x, y, z);
        r.animateSoldier(p, x, z, 1 / 60, 100 + i / 2);
        if (i > 60) {
          for (const leg of rig.legs)
            lift = Math.max(
              lift,
              leg.ankle.getPosition().y - groundHeight(leg.ankle.getPosition().x, leg.ankle.getPosition().z, trenchMap),
            );
          rifle = Math.max(rifle, rig.rifle.getLocalPosition().y);
          wade = Math.max(wade, rig.groundShape.wade);
        }
      }
      expect(p).toEqual(before);
      return { lift, rifle, shape: { wade } };
    } finally {
      destroy();
    }
  };
  const wet = walk(1),
    dry = walk(undefined);
  // Without rain the same hole holds only the old ankle-deep puddle.
  expect(wet.shape.wade).toBeGreaterThan(0.7);
  expect(dry.shape.wade).toBeLessThan(wet.shape.wade - 0.3);
  expect(wet.lift).toBeGreaterThan(dry.lift + 0.05);
  expect(wet.rifle).toBeGreaterThan(dry.rifle + 0.01);
});
