import { describe, expect, test } from "vitest";
import { beershebaMap } from "./beersheba-map";
import { battlefields } from "./battlefields";
import { groundHeight } from "./map";
import { aircraftAt, aircraftDrone, fighters, mapAircraft, RatPack, ratRules, twoSeaters, type Aircraft } from "./sky-life";
import { basisFor, BoxWriter } from "./sky-boxes";
import { ratParts, skyLifeCaps } from "./sky-life-view";
import { finish } from "./engine/sliced-work";
import { airframe } from "./sky-plane-shape";

const map = (id: string) => [...battlefields, beershebaMap].find((m) => m.id === id)!;
const sweep = (id: string, from: number, to: number, step = 1) => {
  const seen: Aircraft[] = [];
  for (let t = from; t < to; t += step) seen.push(...aircraftAt(map(id), t).map((a) => ({ ...a })));
  return seen;
};

describe("aircraft", () => {
  test("every daylight front gets passes, the Zeppelin French scouts; night and the fort get none", () => {
    for (const id of ["trenches", "spring-offensive", "verdun", "gallipoli", "village", "training", "zeppelin"])
      expect(sweep(id, 0, 600).length, id).toBeGreaterThan(20);
    expect(new Set(sweep("zeppelin", 0, 600).map((a) => a.type.marking))).toEqual(new Set(["cocarde"]));
    for (const id of ["st-eloi", "fort-vaux", "zeppelin"]) {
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
    const ahead = { x: plane.x + plane.vx * 3, y: 2, z: plane.z + plane.vz * 3 },
      behind = { x: plane.x - plane.vx * 3, y: 2, z: plane.z - plane.vz * 3 };
    expect(aircraftDrone([plane], ahead).pitch).toBeGreaterThan(1);
    expect(aircraftDrone([plane], behind).pitch).toBeLessThan(1);
    expect(aircraftDrone([plane], { x: plane.x, y: 0, z: plane.z }).level).toBeGreaterThan(
      aircraftDrone([plane], { x: plane.x + 600, y: 0, z: plane.z }).level,
    );
    expect(aircraftDrone([], ahead)).toEqual({ level: 0, pitch: 1 });
  });
});

describe("rats", () => {
  test("keep to the trench floors near the viewer, within their cap", () => {
    const m = map("trenches"),
      pack = new RatPack(m, ratRules.count.high),
      eye = { x: -28, y: 1.6, z: -60 };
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
    const pack = new RatPack(map("trenches"), 1),
      eye = { x: -28, y: 1.6, z: -60 };
    pack.update(1 / 30, 0, eye, []);
    const rat = pack.rats[0],
      z = rat.z,
      man = { x: rat.x, y: 0, z: rat.z - 1 };
    for (let i = 0; i < 10; i++) pack.update(1 / 30, 1 + i / 30, eye, [man]);
    expect(rat.running).toBe(true);
    expect(rat.z).toBeGreaterThan(z);
  });
  test("none on maps without trenches", () => {
    for (const id of ["fort-vaux", "zeppelin"]) {
      const pack = new RatPack(map(id), 8);
      pack.update(1 / 30, 0, { x: 0, y: 0, z: 0 }, []);
      expect(pack.rats).toEqual([]);
    }
  });
});

describe("drawing", () => {
  test("a heading's basis is orthonormal and points the nose along the flight", () => {
    for (const [yaw, pitch, roll] of [
      [0, 0, 0],
      [1.2, 0.1, -0.3],
      [-2.5, -0.2, 0.4],
    ]) {
      const b = basisFor(yaw, pitch, roll),
        col = (i: number) => b.slice(i * 3, i * 3 + 3);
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
    const cap = ratParts.length + 1,
      w = new BoxWriter(cap),
      parts = [...ratParts];
    w.begin();
    w.model(ratParts, { x: 0, y: 0, z: 0 }, basisFor(0, 0, 0), 1);
    expect(w.count).toBe(ratParts.length);
    w.model(parts, { x: 0, y: 100, z: 0 }, basisFor(0, 0, 0), 1);
    expect(w.count).toBe(cap);
    // A rat's box sits where its part says, in world space.
    const first = 0,
      xs = [] as number[];
    for (let v = 0; v < 24; v++) xs.push(w.positions[first + v * 3 + 2]);
    expect(Math.min(...xs)).toBeCloseTo(ratParts[0].c[2] - ratParts[0].s[2] / 2, 5);
    expect(Math.max(...xs)).toBeCloseTo(ratParts[0].c[2] + ratParts[0].s[2] / 2, 5);
  });
  test("every aeroplane overhead is a whole, light one", () => {
    const types = new Set([
      ...Object.values(mapAircraft).flatMap((p) => p!.types),
      ...Object.values(fighters),
      ...Object.values(twoSeaters),
    ]);
    for (const type of types) {
      const s = finish(airframe(type)),
        xs = s.positions.filter((_, i) => i % 3 === 0);
      expect(s.indices.length / 3, type.name).toBeLessThan(9000);
      expect(s.positions.every(Number.isFinite), type.name).toBe(true);
      expect(Math.max(...s.indices), type.name).toBeLessThan(s.positions.length / 3);
      expect(Math.max(...xs), type.name).toBeCloseTo(-Math.min(...xs), 5);
    }
  });
});
