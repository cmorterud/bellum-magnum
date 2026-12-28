// Thorn bushes, tufts and stones on the open plain, in a ring that goes along
// with the rider: what tells the eye how fast the ground is going by. The
// laid-out field has its own (src/ground-scatter.ts); this is for past its edge.
import * as pc from "playcanvas";
import { uploadInstances } from "../engine/render/used-upload";
import { hillHeight, type MapDefinition } from "../map";
import { Builder } from "../painted-builder";
import { rock } from "./plain-dressing";

const rules = { cell: 4.2, reach: 92, step: 7, share: 0.62 };
const hash = (x: number, z: number, k: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const leaf = (["#7a7350", "#8a7f58", "#6c6646"] as const).map(
  (hex) => [1, 3, 5].map((i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number],
);
function kinds(): Builder["mesh"][] {
  const bush = new Builder(),
    tuft = new Builder(),
    stone = new Builder();
  // Camel thorn: a low dome of grey twigs, fine and tangled, with small dry leaf at their ends.
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4,
      out = Math.sqrt((i + 0.5) / 30),
      long = 0.3 + 0.16 * hash(i, 3, 1),
      way = lean(a, 0.15 + out * 1.7),
      foot: [number, number, number] = [Math.cos(a) * 0.08 * out, 0, Math.sin(a) * 0.08 * out];
    bush.frustum(foot, way, 0.011, 0.003, long, 3, ["#6a5a40", "#75654a", "#5c4e38"][i % 3], false);
    for (let k = 0; k < 4; k++) {
      const t = long * (0.55 + 0.15 * k),
        q = a + k * 1.9,
        s = 0.035 + 0.025 * hash(i, k, 2),
        [x, y, z] = [foot[0] + way[0] * t, way[1] * t, foot[2] + way[2] * t];
      bush.face(
        [
          [x, y, z],
          [x + Math.cos(q) * s * 2, y + s * 0.9, z + Math.sin(q) * s * 2],
          [x + Math.cos(q + 0.9) * s * 1.7, y + s * 0.2, z + Math.sin(q + 0.9) * s * 1.7],
        ],
        leaf[(i + k) % 3],
        [x, y - 3, z],
      );
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    tuft.frustum(
      [Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07],
      lean(a, 0.45),
      0.018,
      0.002,
      0.22 + (i % 3) * 0.07,
      3,
      i % 2 ? "#8f7c4c" : "#7d6b40",
      false,
    );
  }
  rock(stone, 0, -0.03, 0, 0.5, 0.24, "#7d6a4b", 2);
  rock(stone, 0.34, -0.02, 0.18, 0.24, 0.12, "#6f5d41", 5);
  rock(stone, -0.22, -0.02, 0.27, 0.15, 0.08, "#76644a", 9);
  return [bush.mesh, tuft.mesh, stone.mesh];
}
const lean = (a: number, s: number): [number, number, number] => {
  const l = Math.hypot(s, 1);
  return [(Math.cos(a) * s) / l, 1 / l, (Math.sin(a) * s) / l];
};

export class PlainScatter {
  readonly root = new pc.Entity("plain scatter");
  private pieces: { mesh: pc.Mesh; instance: pc.MeshInstance; buffer: pc.VertexBuffer; data: Float32Array; count: number }[] = [];
  private at?: { x: number; z: number };
  constructor(
    app: pc.AppBase,
    parent: pc.Entity,
    private map: MapDefinition,
    material: pc.Material,
    private density: number,
  ) {
    parent.addChild(this.root);
    const device = app.graphicsDevice,
      room = Math.ceil(((rules.reach * 2) / rules.cell + 2) ** 2 * 0.5);
    for (const data of kinds()) {
      const mesh = new pc.Mesh(device);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      const entity = new pc.Entity("plain scatter piece"),
        instance = new pc.MeshInstance(mesh, material, entity),
        buffer = new pc.VertexBuffer(device, pc.VertexFormat.getDefaultInstancingFormat(device), room, { usage: pc.BUFFER_DYNAMIC });
      this.root.addChild(entity);
      instance.castShadow = false;
      instance.cull = false;
      instance.setInstancing(buffer);
      instance.instancingCount = 0;
      entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: true });
      this.pieces.push({ mesh, instance, buffer, data: new Float32Array(room * 16), count: 0 });
    }
  }
  /** Lays the ring again once the eye has gone a few metres on. */
  update(x: number, z: number) {
    if (this.at && Math.hypot(this.at.x - x, this.at.z - z) < rules.step) return;
    this.at = { x, z };
    for (const p of this.pieces) p.count = 0;
    const { cell, reach } = rules,
      bank = this.map.terrain?.bankHeight ?? 0,
      hx = this.map.width / 2,
      hz = this.map.depth / 2;
    for (let i = Math.floor((x - reach) / cell); i <= (x + reach) / cell; i++)
      for (let k = Math.floor((z - reach) / cell); k <= (z + reach) / cell; k++) {
        if (hash(i, k, 1) > rules.share * this.density) continue;
        const px = (i + hash(i, k, 2)) * cell,
          pz = (k + hash(i, k, 3)) * cell,
          d = Math.hypot(px - x, pz - z);
        if (d > reach || (Math.abs(px) < hx && Math.abs(pz) < hz)) continue;
        const kind = hash(i, k, 4),
          piece = this.pieces[kind < 0.24 ? 0 : kind < 0.72 ? 1 : 2];
        if ((piece.count + 1) * 16 > piece.data.length) continue;
        const a = hash(i, k, 5) * 6.283,
          // Far pieces shrink away instead of popping up.
          s = (0.7 + hash(i, k, 6) * 0.9) * Math.min(1, (reach - d) / 14),
          c = Math.cos(a) * s,
          n = Math.sin(a) * s;
        piece.data.set([c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, px, bank + hillHeight(px, pz, this.map) - 0.02, pz, 1], piece.count++ * 16);
      }
    for (const p of this.pieces) {
      p.instance.instancingCount = p.count;
      p.instance.visible = p.count > 0;
      uploadInstances(p.buffer, p.data, p.count);
    }
  }
  destroy() {
    this.root.destroy();
    for (const p of this.pieces) p.buffer.destroy();
  }
}
