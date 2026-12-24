import * as pc from "playcanvas";
import { FxQuads } from "./engine/render/fx-quads";
import { fortVaultHeight } from "./fort-vaux-map";
import type { MapDefinition } from "./map";
import { dustPoints, type DustPoint } from "./fort-marks";
import { fortThumps } from "./fort-siege";

const hash = (n: number) => {
  const s = Math.sin(n * 78.233 + 1.1) * 43758.5453;
  return s - Math.floor(s);
};
export const dustRules = { reach: 12, life: 2.6, motes: 12, cap: 420 } as const;

// Dust shaken from the fort's ceilings by each thump (src/fort-siege.ts):
// a puff at the joint and a trickle of motes falling through the lamplight,
// near the viewer only. Worked out afresh each frame from the timetable, so
// it keeps no state; one dynamic quad mesh, one draw.
export class FortDustView {
  readonly root: pc.Entity;
  private quads = new FxQuads(dustRules.cap, 2, 1);
  private mesh: pc.Mesh;
  private texture: pc.Texture;
  private points: DustPoint[];
  stats = { quads: 0 };
  constructor(app: pc.AppBase, parent: pc.Entity, map: MapDefinition) {
    const device = app.graphicsDevice;
    this.points = map.fort ? dustPoints(map.fort, fortVaultHeight) : [];
    this.root = new pc.Entity("vault dust");
    parent.addChild(this.root);
    const size = 32,
      pixels = new Uint8Array(size * 2 * size * 4);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size * 2; x++) {
        const u = ((x % size) + 0.5) / size - 0.5,
          v = (y + 0.5) / size - 0.5,
          r = Math.hypot(u, v) * 2;
        // Cell 0: a soft puff; cell 1: a small hard mote.
        const a = x < size ? Math.max(0, 1 - r) ** 1.6 * (0.75 + 0.25 * Math.sin(u * 19 + v * 23)) : Math.max(0, 1 - r * 1.4) ** 0.7;
        pixels.set([255, 255, 255, Math.round(Math.min(1, a) * 255)], (y * size * 2 + x) * 4);
      }
    this.texture = new pc.Texture(device, {
      name: "vault dust",
      width: size * 2,
      height: size,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    (this.texture.lock() as Uint8Array).set(pixels);
    this.texture.unlock();
    // Lit by the lamps: dust is seen where the light catches it.
    const m = new pc.StandardMaterial();
    m.diffuse = new pc.Color(1, 1, 1);
    m.diffuseVertexColor = true;
    // A little light of its own, so it shows in the gloom between lamps.
    m.emissive = new pc.Color(0.22, 0.2, 0.17);
    m.opacityMap = this.texture;
    m.opacityMapChannel = "a";
    m.opacityVertexColor = true;
    m.opacityVertexColorChannel = "a";
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    const mesh = (this.mesh = new pc.Mesh(device));
    mesh.setPositions(this.quads.positions);
    const normals = new Float32Array(this.quads.capacity * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    mesh.setNormals(normals);
    mesh.setUvs(0, this.quads.uvs);
    mesh.setColors32(this.quads.colors);
    mesh.setIndices(this.quads.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const e = new pc.Entity("falling vault dust"),
      instance = new pc.MeshInstance(mesh, m, e);
    instance.cull = false;
    e.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    this.root.addChild(e);
  }
  draw(tick: number, eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3, standTo = 0) {
    const q = this.quads;
    q.begin([eye.x, eye.y, eye.z], [right.x, right.y, right.z], [up.x, up.y, up.z]);
    const near = this.points.filter(
      (p) => eye.y > p.floor && eye.y < p.floor + 4.4 && Math.hypot(p.x - eye.x, p.z - eye.z) < dustRules.reach,
    );
    for (const t of fortThumps(tick - dustRules.life * 30, tick, standTo)) {
      const elapsed = (tick - t.tick) / 30;
      for (const p of near) {
        const k = t.tick * 0.13 + p.x * 3.1 + p.z * 1.7;
        // Not every joint lets go: more of them for a heavier shell.
        if (hash(k) > t.strength * 0.8 * (1 / (1 + Math.hypot(t.x - p.x, t.z - p.z) / 90))) continue;
        const delay = hash(k + 1) * 0.35,
          age = elapsed - delay;
        if (age <= 0) continue;
        const fade = Math.max(0, 1 - age / dustRules.life);
        q.sprite(
          p.x,
          p.y - 0.15 - age * 0.12,
          p.z,
          0.35 + age * 0.55,
          0.3 + age * 0.4,
          hash(k + 2) * 6,
          0,
          0.7,
          0.67,
          0.6,
          0.45 * fade * fade,
        );
        // A thin curtain pouring from the joint, lengthening as it falls.
        const length = Math.min(p.y - p.floor - 0.1, 0.4 + age * 1.6);
        q.axial(p.x, p.y - length, p.z, 0, 1, 0, length, 0.1 + age * 0.05, 0, 0.75, 0.71, 0.63, 0.3 * fade);
        for (let i = 0; i < dustRules.motes; i++) {
          const j = k + 10 + i,
            a = age - hash(j) * 0.4;
          if (a <= 0) continue;
          // Grit falls fast, flour-fine dust drifts: a slowed fall.
          const fall = 0.9 * a + 1.1 * a * a,
            y = p.y - 0.05 - fall;
          if (y < p.floor + 0.05) continue;
          q.sprite(
            p.x + (hash(j + 1) - 0.5) * 0.6 + Math.sin(a * 3 + j) * 0.03,
            y,
            p.z + (hash(j + 2) - 0.5) * 0.6,
            0.035,
            0.035,
            0,
            1,
            0.8,
            0.76,
            0.68,
            0.85 * fade,
          );
        }
      }
    }
    this.stats.quads = q.end();
    this.mesh.setPositions(q.positions);
    this.mesh.setUvs(0, q.uvs);
    this.mesh.setColors32(q.colors);
    this.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  destroy() {
    this.root.destroy();
    this.mesh.destroy();
    this.texture.destroy();
  }
}
