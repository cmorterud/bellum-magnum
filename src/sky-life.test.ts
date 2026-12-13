import { describe, expect, test } from "vitest";
import { battlefields } from "./battlefields";
import { groundHeight } from "./map";
import { aircraftAt, aircraftDrone, crowAt, crowRoosts, crowRules, mapAircraft, RatPack, ratRules, type Aircraft, type Crow } from "./sky-life";
import { airframeParts, basisFor, BoxWriter, crowParts, ratParts, skyLifeCaps } from "./sky-life-view";

const map = (id: string) => battlefields.find((m) => m.id === id)!;
const sweep = (id: string, from: number, to: number, step = 1) => {
  const seen: Aircraft[] = [];
  for (let t = from; t < to; t += step) seen.push(...aircraftAt(map(id), t).map((a) => ({ ...a })));
  return seen;
};

describe("aircraft", () => {
  test("every daylight front gets passes, the Zeppelin French scouts; night and the fort get none", () => {
    for (const id of ["trenches", "spring-offensive", "verdun", "gallipoli", "village", "headland", "training", "zeppelin"])
      expect(sweep(id, 0, 600).length, id).toBeGreaterThan(20);
    expect(new Set(sweep("zeppelin", 0, 600).map((a) => a.type.marking))).toEqual(new Set(["cocarde"]));
    for (const id of ["night-raid", "fort-vaux", "zeppelin"]) {
      expect(mapAircraft[id as keyof typeof mapAircraft]).toBeUndefined();
      if (id !== "zeppelin") expect(sweep(id, 0, 600, 5)).toEqual([]);
    }
  });
  test("nothing flies over Spring Offensive until the fog has mostly lifted", () => {
    expect(sweep("spring-offensive", 0, 125, 0.5)).toEqual([]);
  });
  test("period types per setting", () => {
    const names = (id: string) => new Set(sweep(id, 0, 1800, 2).map((a) => a.type.name));
    expect([...names("verdun")].sort()).toEqual(["Fokker E.III", "Nieuport 11"]);
    expect(names("gallipoli")).toEqual(new Set(["B.E.2c"]));
    expect(names("spring-offensive").has("Halberstadt CL.II")).toBe(true);
  });
  test("they fly high, level-ish, at their own speed, and the same for every client", () => {
    const planes = sweep("trenches", 0, 900, 0.5);
    for (const p of planes) {
      expect(p.y).toBeGreaterThan(60);
      expect(Math.abs(p.roll)).toBeLessThan(0.6);
      expect(Math.hypot(p.vx, p.vz)).toBeGreaterThan(p.type.speed * 0.9);
    }
    expect(aircraftAt(map("trenches"), 333.3)).toEqual(aircraftAt(map("trenches"), 333.3));
  });
  test("passes come and go across the field, never more than a few at once", () => {
    for (const id of [...Object.keys(mapAircraft), "zeppelin"]) {
      let most = 0;
      for (let t = 0; t < 1800; t += 1) most = Math.max(most, aircraftAt(map(id), t).length);
      expect(most, id).toBeLessThanOrEqual(skyLifeCaps.aircraft);
    }
  });
  test("the engine is louder close by and higher-pitched coming on", () => {
    const plane = { ...sweep("trenches", 0, 600)[0] };
    const ahead = { x: plane.x + plane.vx * 3, y: 2, z: plane.z + plane.vz * 3 }, behind = { x: plane.x - plane.vx * 3, y: 2, z: plane.z - plane.vz * 3 };
    expect(aircraftDrone([plane], ahead).pitch).toBeGreaterThan(1);
    expect(aircraftDrone([plane], behind).pitch).toBeLessThan(1);
    expect(aircraftDrone([plane], { x: plane.x, y: 0, z: plane.z }).level).toBeGreaterThan(aircraftDrone([plane], { x: plane.x + 600, y: 0, z: plane.z }).level);
    expect(aircraftDrone([], ahead)).toEqual({ level: 0, pitch: 1 });
  });
});

describe("crows", () => {
  const ground = (id: string) => (x: number, z: number) => groundHeight(x, z, map(id));
  test("feed on open ground, away from buildings and wire; none at night or indoors", () => {
    for (const m of battlefields) {
      const roosts = crowRoosts(m);
      if (m.night || m.fort || m.sky || m.id === "railhead") { expect(roosts, m.id).toEqual([]); continue; }
      expect(roosts.length, m.id).toBe(crowRules.roosts);
      for (const r of roosts) expect(m.boxes.some((b) => Math.abs(b.x - r.x) < b.w / 2 + 2 && Math.abs(b.z - r.z) < b.d / 2 + 2), m.id).toBe(false);
    }
  });
  test("put up, they climb away, stay off, then glide back to the same spot", () => {
    const m = map("verdun"), roost = crowRoosts(m)[0], g = ground("verdun"), c: Crow = { x: 0, y: 0, z: 0, yaw: 0, flap: 0, flying: false, pitch: 0 };
    const state = { flushedAt: 100, landsAt: 190, from: { x: roost.x + 30, z: roost.z } };
    crowAt(roost, state, 0, 99, g, c);
    expect(c.flying).toBe(false);
    expect(Math.hypot(c.x - roost.x, c.z - roost.z)).toBeLessThan(6);
    expect(c.y - g(c.x, c.z)).toBeLessThan(0.2);
    crowAt(roost, state, 0, 108, g, c);
    expect(c.flying).toBe(true);
    expect(c.y - g(roost.x, roost.z)).toBeGreaterThan(15);
    // Flown away from the burst (which was east of them).
    expect(c.x).toBeLessThan(roost.x);
    crowAt(roost, state, 0, 150, g, c);
    expect(c.y).toBeLessThan(-1000);
    crowAt(roost, state, 0, 186, g, c);
    expect(c.flying).toBe(true);
    crowAt(roost, state, 0, 195, g, c);
    expect(c.flying).toBe(false);
    expect(Math.hypot(c.x - roost.x, c.z - roost.z)).toBeLessThan(6);
  });
});

describe("rats", () => {
  test("keep to the trench floors near the viewer, within their cap", () => {
    const m = map("trenches"), pack = new RatPack(m, ratRules.count.high), eye = { x: -28, y: 1.6, z: -60 };
    for (let i = 0; i < 300; i++) pack.update(1 / 30, i / 30, eye, []);
    expect(pack.rats.length).toBe(ratRules.count.high);
    for (const rat of pack.rats) {
      const s = pack.stretches[rat.stretch];
      expect(Math.abs(rat.x - s.floorX)).toBeLessThanOrEqual(s.half);
      expect(rat.z).toBeGreaterThanOrEqual(s.z0);
      expect(rat.z).toBeLessThanOrEqual(s.z1);
      expect(Math.hypot(rat.x - eye.x, rat.z - eye.z)).toBeLessThan(ratRules.gone);
      expect(groundHeight(rat.x, rat.z, m)).toBeLessThan(groundHeight(s.floorX, rat.z, m) + 0.1);
    }
  });
  test("bolt away from a man who comes close", () => {
    const pack = new RatPack(map("trenches"), 1), eye = { x: -28, y: 1.6, z: -60 };
    pack.update(1 / 30, 0, eye, []);
    const rat = pack.rats[0], z = rat.z, man = { x: rat.x, y: 0, z: rat.z - 1 };
    for (let i = 0; i < 10; i++) pack.update(1 / 30, 1 + i / 30, eye, [man]);
    expect(rat.running).toBe(true);
    expect(rat.z).toBeGreaterThan(z);
  });
  test("none on maps without trenches", () => {
    for (const id of ["fort-vaux", "zeppelin", "headland"]) {
      const pack = new RatPack(map(id), 8);
      pack.update(1 / 30, 0, { x: 0, y: 0, z: 0 }, []);
      expect(pack.rats).toEqual([]);
    }
  });
});

describe("drawing", () => {
  test("a heading's basis is orthonormal and points the nose along the flight", () => {
    for (const [yaw, pitch, roll] of [[0, 0, 0], [1.2, 0.1, -0.3], [-2.5, -0.2, 0.4]]) {
      const b = basisFor(yaw, pitch, roll), col = (i: number) => b.slice(i * 3, i * 3 + 3);
      for (let i = 0; i < 3; i++) {
        expect(Math.hypot(...col(i))).toBeCloseTo(1, 6);
        for (let j = i + 1; j < 3; j++) expect(col(i).reduce((s, v, k) => s + v * col(j)[k], 0)).toBeCloseTo(0, 6);
      }
      // Back (-nose) column.
      expect(-b[6]).toBeCloseTo(Math.sin(yaw) * Math.cos(pitch), 6);
      expect(-b[8]).toBeCloseTo(-Math.cos(yaw) * Math.cos(pitch), 6);
    }
  });
  test("boxes are written whole and the cap holds", () => {
    const w = new BoxWriter(40), parts = airframeParts(mapAircraft.trenches!.types[0]);
    w.begin();
    w.model(crowParts, { x: 0, y: 0, z: 0 }, basisFor(0, 0, 0), 1, 0.5);
    expect(w.count).toBe(crowParts.length);
    w.model(ratParts, { x: 0, y: 0, z: 0 }, basisFor(0, 0, 0), 1);
    w.model(parts, { x: 0, y: 100, z: 0 }, basisFor(0, 0, 0), 1);
    expect(w.count).toBe(40);
    // A rat's box sits where its part says, in world space.
    const first = (crowParts.length) * 24 * 3, xs = [] as number[];
    for (let v = 0; v < 24; v++) xs.push(w.positions[first + v * 3 + 2]);
    expect(Math.min(...xs)).toBeCloseTo(ratParts[0].c[2] - ratParts[0].s[2] / 2, 5);
    expect(Math.max(...xs)).toBeCloseTo(ratParts[0].c[2] + ratParts[0].s[2] / 2, 5);
  });
  test("every airframe fits the frame budget", () => {
    const types = new Set(Object.values(mapAircraft).flatMap((p) => p!.types));
    for (const type of types) expect(airframeParts(type).length * skyLifeCaps.aircraft, type.name).toBeLessThan(skyLifeCaps.boxes / 3);
  });
});
