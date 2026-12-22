import { expect, it } from "vitest";
import { detailedRifleParts, detailedBoltParts, rifleGeometry, type RifleShape } from "./rifle-geometry";
import { weaponSurfaceMaps } from "./weapon-surfaces";
const rifleSurfacePixels = (kind: "walnut" | "steel", size: number) => weaponSurfaceMaps(kind, size).diffuse;

const shapes: RifleShape[] = [
  "stock",
  "handguard",
  "steel",
  "barrel",
  "band",
  "guard",
  "hood",
  "sling",
  "buttplate",
  "screw",
  "knob",
  "shroud",
  "notch",
  "pin",
  "slot",
  "crescent",
  "berthierStock",
  "gewehrStock",
];

it("builds finite UV-mapped rifle meshes with outward faces and unit normals", () => {
  for (const shape of shapes) {
    const g = rifleGeometry(shape);
    expect(g.positions.length).toBe(g.normals.length);
    expect(g.uvs.length).toBe((g.positions.length / 3) * 2);
    expect(g.positions.every((v) => Number.isFinite(v) && Math.abs(v) <= (shape.toLowerCase().endsWith("stock") ? 0.751 : 0.601))).toBe(
      true,
    );
    expect(g.uvs.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBe(true);
    for (let i = 0; i < g.normals.length; i += 3)
      expect(Math.hypot(...g.normals.slice(i, i + 3)), `${shape} vertex${i / 3}`).toBeCloseTo(1);
    for (let i = 0; i < g.indices.length; i += 3) {
      const ids = g.indices.slice(i, i + 3);
      expect(ids.every((id) => id >= 0 && id < g.positions.length / 3)).toBe(true);
      const [a, b, c] = ids.map((id) => g.positions.slice(id * 3, id * 3 + 3));
      const u = b.map((v, j) => v - a[j]),
        v = c.map((v, j) => v - a[j]);
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const normal = [0, 1, 2].map((axis) => ids.reduce((sum, id) => sum + g.normals[id * 3 + axis], 0));
      expect(
        cross.reduce((sum, value, axis) => sum + value * normal[axis], 0),
        `${shape} triangle${i / 3}`,
      ).toBeGreaterThanOrEqual(-1e-10);
    }
  }
});

it("provides roughly four times the previous service-rifle triangles while sharing a bounded catalog", () => {
  // Previous detailed gun-only count: 4,444 triangles (excludes hands/clip).
  // Fixed new meshes: front post, magazine, bayonet+guard, trigger, port, safety.
  const fixed = 204;
  const triangles =
    fixed +
    detailedRifleParts.reduce((sum, p) => sum + rifleGeometry(p.shape).indices.length / 3, 0) +
    detailedBoltParts.reduce((sum, p) => sum + rifleGeometry(p.shape).indices.length / 3, 0);
  expect(triangles).toBeGreaterThanOrEqual(4444 * 3.8);
  // View blocks are rounded boxes (machined edges), a few hundred triangles each.
  expect(triangles).toBeLessThanOrEqual(4444 * 4.8);
  expect(shapes.length).toBeLessThanOrEqual(18); // One shared curved magazine mesh added.
});

it("carves the side finger grooves into the stock geometry", () => {
  const g = rifleGeometry("stock");
  const sides: number[] = [];
  for (let i = 0; i < g.positions.length; i += 3)
    if (Math.abs(g.positions[i + 1] + 0.12) < 1e-8 && Math.abs(g.positions[i + 2] + 0.02) < 1e-8) sides.push(Math.abs(g.positions[i]));
  expect(sides.length).toBeGreaterThanOrEqual(2);
  expect(sides.every((x) => x < 0.4 && x > 0.37)).toBe(true);
});

it("keeps the trigger guard, front hood and rear V-notch open along their viewing axes", () => {
  for (const shape of ["guard", "hood", "sling"] as const) {
    const g = rifleGeometry(shape);
    for (let i = 0; i < g.positions.length; i += 3) expect(Math.hypot(g.positions[i + 1], g.positions[i + 2])).toBeGreaterThan(0.29);
  }
  const notch = rifleGeometry("notch");
  // Every triangle at the center is below the V's root; the aimed ray at
  // local y .343 passes through the cutout, above its .12 root.
  for (let i = 0; i < notch.indices.length; i += 3) {
    const vertices = notch.indices.slice(i, i + 3).map((id) => notch.positions.slice(id * 3, id * 3 + 3));
    if (vertices.every((p) => Math.abs(p[0]) < 1e-8)) expect(Math.max(...vertices.map((p) => p[1]))).toBeLessThanOrEqual(0.12);
  }
});

it("generates distinct deterministic walnut grain and steel surfaces", () => {
  for (const kind of ["walnut", "steel"] as const) {
    const a = rifleSurfacePixels(kind, 32),
      b = rifleSurfacePixels(kind, 32);
    expect(a).toEqual(b);
    expect(a.length).toBe(32 * 32 * 4);
    expect(new Set(a.filter((_, i) => i % 4 === 0)).size).toBeGreaterThan(8);
    expect(a.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  }
  expect(rifleSurfacePixels("walnut", 32)).not.toEqual(rifleSurfacePixels("steel", 32));
});

it("keeps every reduced world/distant weapon surface finite and smaller than the close view", () => {
  for (const shape of shapes)
    for (const detail of ["world", "far"] as const) {
      const mesh = rifleGeometry(shape, detail);
      expect(mesh.positions.length).toBe(mesh.normals.length);
      expect(mesh.normals.every(Number.isFinite)).toBe(true);
      expect(mesh.indices.length).toBeLessThanOrEqual(rifleGeometry(shape).indices.length);
      for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.hypot(...mesh.normals.slice(i, i + 3))).toBeCloseTo(1);
    }
});

it("its own unit box is PlayCanvas's, vertex for vertex", async () => {
  const { BoxGeometry } = await import("playcanvas");
  const { unitBox } = await import("./rifle-geometry");
  const engine = new BoxGeometry(),
    own = unitBox();
  expect(own.positions).toEqual(engine.positions);
  expect(own.normals).toEqual(engine.normals);
  expect(own.uvs).toEqual(engine.uvs);
  expect(own.indices).toEqual(engine.indices);
});
