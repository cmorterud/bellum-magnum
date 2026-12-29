// The canopy over a man coming down by parachute (Soldier.chute): twelve silk
// gores with their lines, one merged mesh, made when he jumps and taken away
// when he is down. It cracks open above him over a third of a second.
import * as pc from "playcanvas";
import type { Renderer } from "../rendering";

const gores = 12,
  rings = 5,
  radius = 2.7,
  height = 1.5,
  // How far over his boots the rim hangs, and where the lines meet at the back of his neck.
  rim = 6.2,
  harness = 1.5;
export const chuteOpens = { at: 26, over: 10 };

export function canopyGeometry() {
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const at = (ring: number, a: number, puff: number) => {
    const t = (ring / rings) * (Math.PI / 2);
    // Each gore bellies out between its seams and the rim scallops up.
    const r = Math.sin(t) * radius * (1 + puff * 0.045),
      y = rim + Math.cos(t) * height + (ring === rings ? puff * 0.16 : 0);
    return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
  };
  for (let g = 0; g < gores; g++) {
    const shade = g % 2 ? 0.8 : 1;
    for (let half = 0; half < 2; half++) {
      const start = positions.length / 3;
      for (let ring = 0; ring <= rings; ring++)
        for (let k = 0; k < 2; k++) {
          const a = ((g + (half + k) / 2) / gores) * Math.PI * 2;
          const p = at(ring, a, half + k === 1 ? 1 : 0);
          positions.push(...p);
          const n = new pc.Vec3(p[0] / radius, (p[1] - rim) / height + 0.25, p[2] / radius).normalize();
          normals.push(n.x, n.y, n.z);
          uvs.push(k, ring / rings);
          colors.push(shade, shade, shade, 1);
        }
      for (let ring = 0; ring < rings; ring++) {
        const i = start + ring * 2;
        indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
    // A line from each seam down to the harness between his shoulders, as a thin crossed ribbon.
    const a = (g / gores) * Math.PI * 2,
      top = at(rings, a, 0),
      side = Math.cos(a) < 0 ? -0.07 : 0.07;
    for (const [dx, dz] of [
      [0.006, 0],
      [0, 0.006],
    ]) {
      const i = positions.length / 3;
      positions.push(top[0] - dx, top[1], top[2] - dz, top[0] + dx, top[1], top[2] + dz);
      positions.push(side - dx, harness, -dz, side + dx, harness, dz);
      for (let k = 0; k < 4; k++) {
        normals.push(0, 1, 0);
        uvs.push(0, 0);
        colors.push(0.45, 0.42, 0.36, 1);
      }
      indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
    }
  }
  return { positions, normals, uvs, indices, colors };
}

/** How long his canopy has been on its way, in the ticks drawParachute counts: packed on his back until the cord is pulled. */
export const canopySince = (tick: number, jumped: number, cord: number | undefined) =>
  cord === undefined ? Math.min(tick - jumped, chuteOpens.at - 1) : Math.max(0, tick - cord) + chuteOpens.at - 4;

/** Hangs the canopy over him at this tick, or takes it away. */
export function drawParachute(self: Renderer, id: number, at: { x: number; y: number; z: number } | undefined, since = 0) {
  const canopies = self.parachutes;
  const have = canopies.get(id);
  if (!at) {
    if (have) {
      have.destroy();
      canopies.delete(id);
    }
    return;
  }
  let e = have;
  if (!e) {
    let silk = self.materials.get("parachute-silk");
    if (!silk) {
      silk = new pc.StandardMaterial();
      silk.diffuse = new pc.Color(0.86, 0.82, 0.7);
      silk.diffuseVertexColor = true;
      // The sky comes through the silk from behind.
      silk.emissive = new pc.Color(0.16, 0.15, 0.12);
      silk.cull = pc.CULLFACE_NONE;
      silk.twoSidedLighting = true;
      silk.update();
      self.materials.set("parachute-silk", silk);
    }
    e = new pc.Entity("parachute");
    const instance = new pc.MeshInstance(self.modelMesh("parachute", canopyGeometry), silk);
    instance.cull = false;
    e.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    self.mapRoot.addChild(e);
    canopies.set(id, e);
  }
  const open = Math.max(0, Math.min(1, (since - chuteOpens.at) / chuteOpens.over)),
    wide = 0.08 + 0.92 * open * (1 + 0.18 * Math.sin(open * Math.PI));
  // Squashed flat while it is packed it showed as a disc under his boots.
  e.enabled = since >= chuteOpens.at;
  e.setPosition(at.x, at.y, at.z);
  e.setLocalScale(wide, 1, wide);
  e.setEulerAngles(Math.sin(since / 27 + id) * 3.5, id * 40, Math.cos(since / 33 + id) * 3.5);
}
