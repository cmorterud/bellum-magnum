// Draws a DebrisField with hardware instancing: one shared unit box, one
// instanced draw per shade in use (two shades a kind), with a transform per
// piece. A crater's worth of one ground's clods is one or two draws however
// many pieces fly, where each piece used to be an entity of its own. The
// per-piece data is a 64-byte matrix, uploaded only when the field changed.
import * as pc from "playcanvas";
import { uploadInstances } from "./engine/render/used-upload";
import { DebrisField, debrisColors, type DebrisChip } from "./debris-field";
import type { DebrisKind } from "./environment-effects";

export const debrisInstanceBytes = 64;

export class DebrisInstances {
  readonly data: Float32Array;
  count = 0;
  private rotation = new pc.Quat();
  private matrix = new pc.Mat4();
  private scale = new pc.Vec3();
  private position = new pc.Vec3();
  constructor(readonly capacity: number) {
    this.data = new Float32Array(capacity * 16);
  }
  // Write each piece's transform, shrunk by its fade; returns how many.
  write(pieces: readonly DebrisChip[]) {
    this.count = 0;
    for (const p of pieces) {
      if (this.count >= this.capacity) break;
      const fade = DebrisField.fade(p);
      if (fade <= 0) continue;
      this.rotation.setFromEulerAngles(p.rotation.x, p.rotation.y, p.rotation.z);
      this.matrix.setTRS(
        this.position.set(p.at.x, p.at.y, p.at.z),
        this.rotation,
        this.scale.set(p.size.x * fade, p.size.y * fade, p.size.z * fade),
      );
      this.data.set(this.matrix.data, this.count * 16);
      this.count++;
    }
    return this.count;
  }
}

// Earth, chalk, sand, stone and concrete fly as lumpy clods; bricks, planks,
// shards and leaves keep the box (visual upgrades idea 4: a scatter of
// perfect cubes read as toy blocks).
export const lumpyDebris: ReadonlySet<DebrisKind> = new Set<DebrisKind>(["earth", "chalk", "sand", "stone", "concrete"]);

// A unit clod: a coarse sphere (radius 0.5, like the unit box) with its
// corners pushed in and out by a fixed hash, then faceted normals. 30
// triangles; the same mesh serves every lumpy kind.
export function clodGeometry() {
  const bands = 4,
    segments = 5,
    positions: number[] = [];
  const hash = (i: number) => {
    const v = Math.sin(i * 91.7 + 3.1) * 43758.5453;
    return v - Math.floor(v);
  };
  const ring: number[][][] = [];
  for (let lat = 0; lat <= bands; lat++) {
    const row: number[][] = [];
    for (let lon = 0; lon < segments; lon++) {
      const t = (lat / bands) * Math.PI,
        p = ((lon + (lat % 2) * 0.5) / segments) * Math.PI * 2;
      const r = 0.5 * (lat === 0 || lat === bands ? 0.75 : 0.78 + hash(lat * 17 + lon) * 0.44);
      row.push([Math.sin(t) * Math.cos(p) * r, Math.cos(t) * r * 0.8, Math.sin(t) * Math.sin(p) * r]);
    }
    ring.push(row);
  }
  const tri = (a: number[], b: number[], c: number[]) => positions.push(...a, ...b, ...c);
  for (let lat = 0; lat < bands; lat++)
    for (let lon = 0; lon < segments; lon++) {
      const a = ring[lat][lon],
        b = ring[lat][(lon + 1) % segments],
        c = ring[lat + 1][lon],
        d = ring[lat + 1][(lon + 1) % segments];
      if (lat > 0) tri(a, b, c);
      if (lat < bands - 1) tri(b, d, c);
    }
  const normals: number[] = [];
  for (let i = 0; i < positions.length; i += 9) {
    const ux = positions[i + 3] - positions[i],
      uy = positions[i + 4] - positions[i + 1],
      uz = positions[i + 5] - positions[i + 2];
    const vx = positions[i + 6] - positions[i],
      vy = positions[i + 7] - positions[i + 1],
      vz = positions[i + 8] - positions[i + 2];
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    // Outward, whichever way the triangle winds.
    const cx = positions[i] + positions[i + 3] + positions[i + 6],
      cy = positions[i + 1] + positions[i + 4] + positions[i + 7],
      cz = positions[i + 2] + positions[i + 5] + positions[i + 8];
    if (nx * cx + ny * cy + nz * cz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
      [positions[i + 3], positions[i + 6]] = [positions[i + 6], positions[i + 3]];
      [positions[i + 4], positions[i + 7]] = [positions[i + 7], positions[i + 4]];
      [positions[i + 5], positions[i + 8]] = [positions[i + 8], positions[i + 5]];
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    for (let k = 0; k < 3; k++) normals.push(nx / l, ny / l, nz / l);
  }
  return { positions, normals };
}

// The shade a piece is drawn in: its kind and which of the kind's two colours.
export const debrisShade = (p: Pick<DebrisChip, "kind" | "tint">) => `${p.kind}:${p.tint}`;

type Layer = { instances: DebrisInstances; buffer: pc.VertexBuffer; meshInstance: pc.MeshInstance; material: pc.StandardMaterial };
export class DebrisView {
  readonly root: pc.Entity;
  private layers = new Map<string, Layer>();
  private mesh: pc.Mesh;
  private clod: pc.Mesh;
  private drawn = -1;
  private buckets = new Map<string, DebrisChip[]>();
  stats = { pieces: 0, peak: 0, draws: 0 };
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    readonly capacity: number,
  ) {
    this.root = new pc.Entity("debris");
    parent.addChild(this.root);
    this.mesh = pc.Mesh.fromGeometry(app.graphicsDevice, new pc.BoxGeometry());
    const clod = clodGeometry();
    this.clod = new pc.Mesh(app.graphicsDevice);
    this.clod.setPositions(clod.positions);
    this.clod.setNormals(clod.normals);
    this.clod.update(pc.PRIMITIVE_TRIANGLES);
  }
  // Built the first time a shade is needed, then kept for the match.
  private layer(shade: string): Layer {
    let layer = this.layers.get(shade);
    if (layer) return layer;
    const [kind, tint] = shade.split(":") as [DebrisKind, string];
    const device = this.app.graphicsDevice;
    const material = new pc.StandardMaterial();
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(debrisColors[kind][Number(tint)].slice(i, i + 2), 16) / 255);
    material.diffuse = new pc.Color(r, g, b);
    material.gloss = kind === "metal" ? 0.35 : 0.1;
    material.update();
    const instances = new DebrisInstances(this.capacity);
    const buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), this.capacity, {
      usage: pc.BUFFER_DYNAMIC,
      data: instances.data,
    });
    const entity = new pc.Entity(`debris ${shade}`);
    this.root.addChild(entity);
    const meshInstance = new pc.MeshInstance(lumpyDebris.has(kind) ? this.clod : this.mesh, material, entity);
    meshInstance.setInstancing(buffer);
    meshInstance.instancingCount = 0;
    // Leaves are too thin to cast a shadow worth drawing.
    const shadow = kind !== "leaf";
    meshInstance.castShadow = shadow;
    // The pieces span the whole battle; never cull the batch.
    meshInstance.cull = false;
    meshInstance.visible = false;
    entity.addComponent("render", { meshInstances: [meshInstance], castShadows: shadow, receiveShadows: true });
    layer = { instances, buffer, meshInstance, material };
    this.layers.set(shade, layer);
    return layer;
  }
  // Draws one unseen piece of each mesh, so the shaders compile before the
  // first shell lands: instanced pieces need programs nothing else uses.
  warm() {
    this.drawn = -1;
    for (const shade of ["brick:0", "earth:0"]) {
      const layer = this.layer(shade);
      layer.instances.data.fill(0, 0, 16);
      layer.buffer.setData(layer.instances.data);
      layer.meshInstance.instancingCount = 1;
      layer.meshInstance.visible = true;
      if (!this.buckets.has(shade)) this.buckets.set(shade, []);
    }
  }
  draw(field: DebrisField) {
    if (field.revision === this.drawn) return;
    this.drawn = field.revision;
    for (const bucket of this.buckets.values()) bucket.length = 0;
    for (const p of field.pieces) {
      const shade = debrisShade(p);
      const bucket = this.buckets.get(shade);
      if (bucket) bucket.push(p);
      else this.buckets.set(shade, [p]);
    }
    let total = 0,
      draws = 0;
    for (const [shade, pieces] of this.buckets) {
      if (!pieces.length && !this.layers.has(shade)) continue;
      const layer = this.layer(shade),
        count = layer.instances.write(pieces);
      total += count;
      if (count) draws++;
      layer.meshInstance.visible = count > 0;
      layer.meshInstance.instancingCount = count;
      uploadInstances(layer.buffer, layer.instances.data, count);
    }
    this.stats.pieces = total;
    this.stats.draws = draws;
    this.stats.peak = Math.max(this.stats.peak, total);
  }
  destroy() {
    this.root.destroy();
    for (const layer of this.layers.values()) {
      layer.buffer.destroy();
      layer.material.destroy();
    }
    this.layers.clear();
    this.mesh.destroy();
  }
}
