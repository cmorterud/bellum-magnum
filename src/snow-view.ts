import * as pc from "playcanvas";
import { christmasTree, treeStacks } from "./christmas-trees";
import { drawQuads, FxQuads } from "./engine/render/fx-quads";
import type { Box, MapDefinition } from "./map";
import { flakeAt, flakeBox, flakeCount, snowCaps, snowOnBoughs, snowTops, type SnowMesh } from "./snow";
import type { Wind } from "./wind";

/** Glows round the candles of the trees. */
const mostGlows = 200;
type Quality = keyof typeof flakeCount;
export interface SnowMaterials {
  /** Coloured at each corner. */
  painted: pc.Material;
  leaves: pc.Material;
  glow(hex: string): pc.Material;
}

/** Two cells side by side: a flake, and the soft glow round a candle. */
function flakePixels(size = 32) {
  const out = new Uint8Array(size * 2 * size * 4).fill(255);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size * 2; x++) {
      const r = Math.hypot((x % size) + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2),
        full = x < size ? (1 - r) * 1.8 : Math.max(0, 1 - r) ** 1.6;
      out[(y * size * 2 + x) * 4 + 3] = Math.max(0, Math.min(1, full)) * 255;
    }
  return out;
}

// Snow on a battlefield (src/snow.ts): flakes round the viewer as quads in one
// draw, a cap on every wall and roof in one more, and the Christmas trees.
export class SnowView {
  readonly root: pc.Entity;
  private quads = new FxQuads(flakeCount.high + mostGlows, 2, 1);
  private falling: pc.Mesh;
  private flake: pc.Texture;
  private caps: pc.Mesh | undefined;
  private tops: Box[] = [];
  private trees: { root: pc.Entity; stack: Box; glows: number[][] }[] = [];
  private meshes: pc.Mesh[] = [];
  private roofs: Box[];
  private over: Box[] = [];
  private revision = 0;
  private at = [0, 0, 0];
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    private map: MapDefinition,
    private quality: Quality,
    private wind: Wind,
    materials: SnowMaterials,
  ) {
    const device = app.graphicsDevice;
    this.root = new pc.Entity("snow");
    parent.addChild(this.root);
    const flake = (this.flake = new pc.Texture(device, {
      name: "snowflake",
      width: 64,
      height: 32,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    }));
    (flake.lock() as Uint8Array).set(flakePixels());
    flake.unlock();
    // The same sort of material as the rain's drops (src/rain-view.ts).
    const white = new pc.StandardMaterial();
    white.diffuse = new pc.Color(0, 0, 0);
    white.emissive = new pc.Color(1, 1, 1);
    white.emissiveVertexColor = true;
    white.emissiveVertexColorChannel = "rgb";
    white.opacityMap = flake;
    white.opacityMapChannel = "a";
    white.opacityVertexColor = true;
    white.opacityVertexColorChannel = "a";
    white.blendType = pc.BLEND_NORMAL;
    white.depthWrite = false;
    white.cull = pc.CULLFACE_NONE;
    white.useLighting = false;
    white.update();
    const mesh = (this.falling = new pc.Mesh(device)),
      normals = new Float32Array(this.quads.capacity * 12).map((_, i) => (i % 3 === 1 ? 1 : 0));
    mesh.setPositions(this.quads.positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, this.quads.uvs);
    mesh.setColors32(this.quads.colors);
    mesh.setIndices(this.quads.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const flakes = new pc.Entity("falling snow"),
      instance = new pc.MeshInstance(mesh, white, flakes);
    // The box follows the eye; never cull it.
    instance.cull = false;
    flakes.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    this.root.addChild(flakes);
    this.tops = snowTops(map);
    const caps = new pc.Entity("snow on walls and roofs");
    this.caps = this.meshOf(snowCaps(this.tops));
    caps.addComponent("render", { meshInstances: [new pc.MeshInstance(this.caps, materials.painted, caps)], castShadows: false });
    this.root.addChild(caps);
    this.roofs = map.boxes.filter((b) => /roof/.test(b.id ?? ""));
    for (const [i, stack] of treeStacks(map).entries()) this.plant(stack, i, materials);
  }
  private meshOf(data: SnowMesh & { uvs?: number[] }) {
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    if (data.uvs) mesh.setUvs(0, data.uvs);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    this.meshes.push(mesh);
    return mesh;
  }
  private plant(stack: Box, variant: number, materials: SnowMaterials) {
    const tree = christmasTree(this.map, stack, variant),
      root = new pc.Entity("Christmas tree");
    snowOnBoughs(tree.boughs.colors, 1.3, 0.42);
    root.setLocalPosition(tree.x, tree.y, tree.z);
    const boughs = new pc.MeshInstance(this.meshOf(tree.boughs), materials.leaves, root),
      wood = new pc.MeshInstance(this.meshOf(tree.wood), materials.painted, root);
    root.addComponent("render", { meshInstances: [boughs, wood], castShadows: true });
    const lights = new pc.Entity("candles");
    lights.addComponent("render", {
      meshInstances: tree.lights.map((l) => new pc.MeshInstance(this.meshOf(l.mesh), materials.glow(l.color), lights)),
      castShadows: false,
      receiveShadows: false,
    });
    root.addChild(lights);
    this.root.addChild(root);
    this.trees.push({ root, stack, glows: tree.candles.map(([x, y, z]) => [x + tree.x, y + tree.y, z + tree.z]) });
  }
  /** The same battlefield as it was built, as another match's own copy of it. */
  follow(map: MapDefinition) {
    this.map = map;
  }
  setQuality(quality: Quality) {
    this.quality = quality;
  }
  // What was blown down takes its snow with it, and a tree goes with its stack.
  private followBlasts() {
    const revision = this.map.destruction?.revision ?? 0;
    if (revision === this.revision) return;
    this.revision = revision;
    const gone = new Set<string>();
    for (const o of Object.values(this.map.destruction?.objects ?? {})) if (o.stage > 0) gone.add(o.original.id ?? o.id);
    const tops = snowTops(this.map).filter((b) => !gone.has(b.id ?? ""));
    for (const t of this.trees) t.root.enabled = !gone.has(t.stack.id ?? "");
    this.roofs = this.map.boxes.filter((b) => /roof/.test(b.id ?? "") && !gone.has(b.id ?? ""));
    if (!this.caps || (tops.length === this.tops.length && tops.every((b, i) => b.id === this.tops[i].id))) return;
    this.tops = tops;
    const data = snowCaps(tops);
    this.caps.setPositions(data.positions);
    this.caps.setNormals(data.normals);
    this.caps.setColors(data.colors);
    this.caps.setIndices(data.indices);
    this.caps.update(pc.PRIMITIVE_TRIANGLES);
  }
  draw(eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3, seconds: number) {
    this.followBlasts();
    const q = this.quads,
      at = this.at,
      reach = flakeBox.span / 2,
      drift = { x: this.wind.dir.x * this.wind.strength * 1.6, z: this.wind.dir.z * this.wind.strength * 1.6 };
    this.over = this.roofs.filter((b) => Math.abs(b.x - eye.x) < b.w / 2 + reach && Math.abs(b.z - eye.z) < b.d / 2 + reach);
    q.begin([eye.x, eye.y, eye.z], [right.x, right.y, right.z], [up.x, up.y, up.z]);
    for (let i = 0; i < flakeCount[this.quality]; i++) {
      flakeAt(i, eye, seconds, drift, at);
      const far = Math.hypot(at[0] - eye.x, at[1] - eye.y, at[2] - eye.z);
      // None right before the eye, and the farthest fade away.
      if (far < 0.9 || far > reach || this.sheltered(at)) continue;
      const size = 0.02 + far * 0.003;
      q.sprite(
        at[0],
        at[1],
        at[2],
        size,
        size,
        0,
        0,
        0.93,
        0.95,
        0.98,
        Math.min(1, (far - 0.9) / 1.5) * Math.min(1, (reach - far) / 4) * 0.85,
      );
    }
    for (const t of this.trees)
      if (t.root.enabled)
        for (const [i, [x, y, z]] of t.glows.entries()) {
          // Each flickers in its own time; the star burns steady.
          const beat = i ? 0.8 + 0.2 * Math.sin(seconds * (5 + (i % 7)) + i * 2.4) : 1.2,
            wide = i ? 0.34 : 1.1;
          q.sprite(x, y, z, wide, wide, 0, 1, 1, 0.76, 0.38, 0.75 * beat);
        }
    q.end();
    drawQuads(this.falling, q);
  }
  private sheltered(at: number[]) {
    for (const b of this.over)
      if (at[1] < (b.baseY ?? 0) + b.h && Math.abs(at[0] - b.x) < b.w / 2 && Math.abs(at[2] - b.z) < b.d / 2) return true;
    return false;
  }
  destroy() {
    this.root.destroy();
    this.falling.destroy();
    this.flake.destroy();
    for (const mesh of this.meshes) mesh.destroy();
  }
}
