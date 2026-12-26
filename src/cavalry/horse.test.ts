import { expect, test } from "vitest";
import { idle, type Command } from "../command";
import type { MapDefinition } from "../map";
import { gaits, gaitPose, horseBone, horsePose, joints, poseTable, riderPose, tableBones, tableRows } from "./gait";
import { horseMesh } from "./horse-shape";
import { riderMesh } from "./rider-shape";
import { riderFrom } from "./skin-builder";
import { beershebaMap } from "../beersheba-map";
import { batteryRules, gunPlaces, roundAt } from "./battery";
import { horseRules, horseTouches, jumpAhead, leapShare, newHorse, paces, rideGround, rideStep, type Horse } from "./horse";
import { place } from "./rigid";
import { beersheba } from "./setting";

const open = { id: "test", width: 40, depth: 40, boxes: [] } as unknown as MapDefinition;
const rider = (horse: Horse, map = open) => ({ p: { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, horse }, map });
const ride = (r: ReturnType<typeof rider>, ticks: number, c: Partial<Command>, from = 0, dt = 1) => {
  for (let t = dt; t <= ticks; t += dt) rideStep({ tick: from + t, map: r.map, dt }, r.p, { ...idle(), ...c });
  return from + ticks;
};

test("a foot on the ground stays where it came down, at every gait", () => {
  for (const pace of ["walk", "trot", "canter", "gallop"] as const) {
    const g = gaits[pace];
    for (const [leg, bone, joint] of [
      [0, "lhCannon", joints.hindFetlock],
      [3, "rfCannon", joints.foreFetlock],
    ] as const) {
      const at = (u: number) => place(gaitPose(pace, g.falls[leg] + u)[horseBone(bone)], joint);
      // Over the middle of its stance: at the ends the pastern gives and the heel lifts.
      const a = at(g.duty * 0.25),
        b = at(g.duty * 0.7);
      expect(Math.abs(b[2] - a[2] - g.stride * g.duty * 0.45), `${pace} ${bone}`).toBeLessThan(0.05);
      expect(a[1]).toBeLessThan(0.24);
      expect(a[1]).toBeGreaterThan(0.08);
    }
  }
});
test("no hoof goes under the ground and no pose has a broken number", () => {
  const table = poseTable();
  expect(table.length).toBe(tableRows * tableBones * 12);
  expect(table.every(Number.isFinite)).toBe(true);
  for (const clip of ["stand", "walk", "trot", "canter", "gallop"] as const)
    for (let i = 0; i < 24; i++)
      for (const [bone, joint] of [
        ["lhHoof", joints.hindFetlock],
        ["rhHoof", joints.hindFetlock],
        ["lfHoof", joints.foreFetlock],
        ["rfHoof", joints.foreFetlock],
      ] as const) {
        const m = horsePose(clip, i / 24)[horseBone(bone)],
          sole = place(m, [joint[0], 0, joint[2] - 0.06]);
        expect(sole[1], `${clip} ${bone} ${i}`).toBeGreaterThan(-0.12);
      }
  expect(riderPose("point", 0).length).toBeLessThanOrEqual(tableBones);
});
test("the skins name only bones there are, and get lighter with distance", () => {
  for (const make of [horseMesh, riderMesh]) {
    const sizes = (["near", "mid", "far"] as const).map((d) => {
      const m = make(d);
      expect(m.normals.every(Number.isFinite)).toBe(true);
      for (let i = 0; i < m.skin.length; i += 4)
        for (const b of [m.skin[i], m.skin[i + 1]]) expect(b < tableBones || (b >= riderFrom && b < riderFrom + 12)).toBe(true);
      return m.indices.length / 3;
    });
    expect(sizes[0]).toBeGreaterThan(sizes[1]);
    expect(sizes[1]).toBeGreaterThan(sizes[2] * 1.3);
    // Near, as fine as a regular soldier; the shadow and the lines behind take the middle one.
    expect(sizes[0]).toBeGreaterThan(10_000);
    expect(sizes[0]).toBeLessThan(18_000);
    expect(sizes[1]).toBeLessThan(5500);
    expect(sizes[2]).toBeLessThan(450);
  }
});
test("a press of forward is one pace, and holding it goes up through them all", () => {
  const r = rider(newHorse(0));
  let t = ride(r, 1, { z: -1 });
  t = ride(r, 60, {}, t);
  expect(r.p.horse.ask).toBe(1);
  expect(r.p.horse.speed).toBeCloseTo(paces[1]);
  t = ride(r, 240, { z: -1 }, t);
  expect(r.p.horse.speed).toBeCloseTo(paces[4]);
  expect(r.p.z).toBeLessThan(-30);
  ride(r, 120, { z: 1 }, t);
  expect(r.p.horse.speed).toBe(0);
});
test("he turns quickly at a walk and slowly at a gallop", () => {
  const turned = (speed: number, ask: number) => {
    const r = rider({ ...newHorse(0), speed, ask });
    ride(r, 15, { yaw: 1.5 });
    return r.p.horse.yaw;
  };
  expect(turned(paces[1], 1)).toBeGreaterThan(0.7);
  expect(turned(paces[4], 4)).toBeLessThan(0.45);
  expect(turned(paces[4], 4)).toBeGreaterThan(0.2);
});
test("a jump at a gallop clears a trench, and half steps ride the same road as whole ones", () => {
  const whole = rider({ ...newHorse(0), speed: paces[4], ask: 4 }),
    half = rider({ ...newHorse(0), speed: paces[4], ask: 4 });
  rideStep({ tick: 1, map: open }, whole.p, { ...idle(), mantle: true });
  const from = whole.p.z;
  let last = 0;
  for (let t = 2; whole.p.horse.air !== undefined; t++) {
    rideStep({ tick: t, map: open }, whole.p, idle());
    const share = leapShare(whole.p.horse);
    if (share !== undefined) expect(share).toBeGreaterThanOrEqual(last);
    last = share ?? last;
  }
  expect(from - whole.p.z).toBeGreaterThan(7);
  ride(half, 0.5, { mantle: true }, 0, 0.5);
  ride(half, 40, {}, 0.5, 0.5);
  const r = rider({ ...newHorse(0), speed: paces[4], ask: 4 });
  ride(r, 1, { mantle: true });
  ride(r, 39.5, {}, 1);
  expect(Math.abs(half.p.z - r.p.z)).toBeLessThan(0.6);
  expect(half.p.horse.air).toBeUndefined();
});
test("a horse stops at a wall he can't step over", () => {
  const map = { ...open, boxes: [{ x: 0, z: -10, w: 20, d: 1, h: 3, kind: "building" }] } as unknown as MapDefinition,
    r = rider({ ...newHorse(0), speed: paces[4], ask: 4 }, map);
  ride(r, 60, {});
  expect(r.p.z).toBeGreaterThan(-9.5);
  expect(r.p.horse.speed).toBe(0);
  expect(horseRules.saddle).toBeGreaterThan(0.5);
});

test("the rider is told of a trench and a low wall in time to jump, and not of a house", () => {
  const west = -Math.PI / 2,
    horse = { ...newHorse(west), speed: paces[4] };
  const trench = jumpAhead(beershebaMap, { x: 80, z: 0 }, horse, 2.6)!;
  expect(trench).toBeGreaterThan(14);
  expect(trench).toBeLessThan(20);
  expect(jumpAhead(beershebaMap, { x: 120, z: 0 }, horse, 2.6)).toBeUndefined();
  expect(jumpAhead(beershebaMap, { x: -20, z: -30 }, horse, 2.6)).toBeLessThan(11);
  expect(jumpAhead(beershebaMap, { x: -70, z: -58 }, horse, 2.6)).toBeUndefined();
  expect(jumpAhead(beershebaMap, { x: 80, z: 0 }, { ...horse, air: 0.4 }, 2.6)).toBeUndefined();
});
test("any part of a moving horse is deadly, and no part of a standing one", () => {
  const h = { speed: paces[1] };
  for (const [ahead, across] of [
    [1.7, 0],
    [-1.1, 0.3],
    [0.5, -0.8],
  ])
    expect(horseTouches(h, ahead, across, 0, 1.6)).toBe(true);
  expect(horseTouches(h, 0, 1.1, 0, 1.6)).toBe(false);
  expect(horseTouches({ speed: 0.5 }, 0, 0, 0, 1.6)).toBe(false);
  // He clears a man down in the trench, but not one who stands on the bank.
  expect(horseTouches(h, 0, 0, -2.1, 1.6)).toBe(false);
  expect(horseTouches(h, 0, 0, -0.9, 1.6)).toBe(true);
});
test("the guns stand behind the last line, each on its own beat", () => {
  const places = gunPlaces(beersheba),
    last = beersheba.start + (beersheba.lines.count - 2) * beersheba.lines.behind;
  for (const p of places) expect(p.x).toBeGreaterThan(last + 15);
  expect(new Set(places.map((p) => p.phase)).size).toBe(batteryRules.guns);
  expect(roundAt(1, 0)).toBeUndefined();
  expect(roundAt(1, 2.2 + batteryRules.every * 3)).toMatchObject({ n: 3 });
});

test("no way into a trench is one he cannot come out of, whichever way he is ridden", () => {
  const map = beershebaMap;
  for (const trench of beersheba.trenches)
    for (const piece of trench.pieces)
      for (let k = 0; k < 8; k++)
        for (const ask of [1, 2, 4]) {
          const yaw = (k * Math.PI) / 4,
            horse = { ...newHorse(yaw), ask, speed: paces[ask] },
            p = { x: piece.x, y: 1, z: (piece.from + piece.to) / 2, vx: 0, vz: 0, yaw, pitch: 0, horse };
          let over = 0,
            most = 0;
          // His rider looks along the trench all the while.
          for (let t = 1; t <= 240; t++) {
            rideStep({ tick: t, map }, p, { ...idle(), yaw });
            over = rideGround(p.x, p.z, map).ditch ? over + 1 : 0;
            most = Math.max(most, over);
          }
          expect(most, `${piece.x},${piece.from} heading ${k} at ${ask}`).toBeLessThan(75);
        }
});
