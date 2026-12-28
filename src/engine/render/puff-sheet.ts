import * as pc from "playcanvas";
import { refillMesh } from "./used-upload";

// One cloud of puffs that turn to face the camera, drawn at once. A plane of
// its own for each puff was a draw each: a handful of smoke grenades made some
// 120 of Spring Offensive's draws for as long as the smoke hung (2026-12-28).
// The puffs share a material and are laid from the far one to the near one,
// as the engine sorted the planes.

export interface Puff {
  /** From the middle of the cloud. */
  x: number;
  y: number;
  z: number;
  /** Degrees, about the line of sight. */
  roll: number;
  wide: number;
  high: number;
}

export class PuffSheet {
  readonly entity: pc.Entity;
  readonly puffs: Puff[];
  private mesh: pc.Mesh;
  private corners: Float32Array;
  constructor(device: pc.GraphicsDevice, parent: pc.Entity, name: string, material: pc.Material, count: number) {
    this.puffs = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, roll: 0, wide: 0, high: 0 }));
    this.mesh = planes(device, count);
    this.corners = new Float32Array(count * 12);
    this.entity = new pc.Entity(name);
    parent.addChild(this.entity);
    const instance = new pc.MeshInstance(this.mesh, material, this.entity);
    instance.castShadow = false;
    instance.receiveShadow = false;
    this.entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
  }

  /** Lays the puffs out as they now are, to face this camera. */
  face(camera: pc.GraphNode) {
    const { right, up, forward } = camera,
      out = this.corners,
      deep = (p: Puff) => p.x * forward.x + p.y * forward.y + p.z * forward.z;
    let reach = 0,
      at = 0;
    for (const p of [...this.puffs].sort((a, b) => deep(b) - deep(a))) {
      const c = Math.cos(p.roll * pc.math.DEG_TO_RAD),
        s = Math.sin(p.roll * pc.math.DEG_TO_RAD);
      for (const [cx, cz] of plane) {
        const x = cx * p.wide * c + cz * p.high * s,
          y = cx * p.wide * s - cz * p.high * c;
        out[at++] = p.x + right.x * x + up.x * y;
        out[at++] = p.y + right.y * x + up.y * y;
        out[at++] = p.z + right.z * x + up.z * y;
      }
      reach = Math.max(reach, Math.hypot(p.x, p.y, p.z) + Math.hypot(p.wide, p.high) / 2);
    }
    refillMesh(this.mesh, { [pc.SEMANTIC_POSITION]: out }, this.puffs.length * 4);
    this.mesh.aabb.halfExtents.set(reach, reach, reach);
  }

  destroy() {
    // Its mesh goes with it.
    this.entity.destroy();
  }
}

// The engine's own plane: its corners as they lie, and everything else its
// vertices carry, so that the material keeps the shader it has for planes.
const flat = new pc.PlaneGeometry({ widthSegments: 1, lengthSegments: 1 }),
  plane = [0, 1, 2, 3].map((i) => [flat.positions![i * 3], flat.positions![i * 3 + 2]]);
function planes(device: pc.GraphicsDevice, count: number) {
  const each = (values: ArrayLike<number>) => Array.from({ length: count }, () => Array.from(values)).flat();
  const all = new pc.Geometry();
  all.positions = each(flat.positions!);
  all.normals = each(flat.normals!);
  all.uvs = each(flat.uvs!);
  if (flat.uvs1) all.uvs1 = each(flat.uvs1);
  if (flat.tangents) all.tangents = each(flat.tangents);
  all.indices = Array.from({ length: count }, (_, q) => Array.from(flat.indices!, (i) => i + q * 4)).flat();
  return pc.Mesh.fromGeometry(device, all);
}
