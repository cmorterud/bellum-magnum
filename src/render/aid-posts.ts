// The aid posts in use (src/aid-posts.ts), drawn: one mesh, one draw for all of
// them. They sit on the ground as it is now, so a shell hole takes one down
// with it and none is left in the air.
import * as pc from "playcanvas";
import { aidPostsOpen } from "../aid-posts";
import { aidPostShape } from "../aid-post-shape";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";

const drawnFor = new WeakMap<pc.Entity, { entity: pc.Entity; mesh: pc.Mesh; as: string; at: number }>();
const refreshTicks = 15;

type Place = { x: number; y: number; z: number };

/** Every post where it stands. Each faces its own way a little, or they look stamped. */
export function aidPostsShape(places: readonly Place[], shape = aidPostShape()) {
  const positions: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (const { x, y, z } of places) {
    const turn = ((((x * 37 + z * 17) % 60) - 30) * Math.PI) / 180,
      sin = Math.sin(turn),
      cos = Math.cos(turn),
      first = positions.length / 3;
    for (let i = 0; i < shape.positions.length; i += 3) {
      const [px, py, pz] = [shape.positions[i], shape.positions[i + 1], shape.positions[i + 2]],
        [nx, ny, nz] = [shape.normals[i], shape.normals[i + 1], shape.normals[i + 2]];
      positions.push(x + px * cos + pz * sin, y + py, z - px * sin + pz * cos);
      normals.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);
    }
    for (const c of shape.colors) colors.push(c);
    for (const i of shape.indices) indices.push(first + i);
  }
  return { positions, normals, colors, indices };
}

export function drawAidPosts(self: Renderer, g: RenderScene) {
  if (!g.aidPosts?.length || !self.app.graphicsDevice) return;
  let kept = drawnFor.get(self.mapRoot);
  if (!kept) {
    const mesh = new pc.Mesh(self.app.graphicsDevice),
      entity = self.joint("aid posts", self.mapRoot);
    drawnFor.set(self.mapRoot, (kept = { entity, mesh, as: "", at: -Infinity }));
  }
  if (g.tick >= kept.at && g.tick - kept.at < refreshTicks) return;
  kept.at = g.tick;
  const places = aidPostsOpen(g).map(({ x, z }) => ({ x, y: groundHeight(x, z, g.map), z })),
    as = places.map((p) => `${p.x},${p.y},${p.z}`).join(" ");
  if (as === kept.as) return;
  kept.as = as;
  kept.entity.enabled = places.length > 0;
  if (!places.length) return;
  const shape = aidPostsShape(places),
    { entity, mesh } = kept;
  mesh.setPositions(shape.positions);
  mesh.setNormals(shape.normals);
  mesh.setColors(shape.colors);
  mesh.setIndices(shape.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  if (!entity.render)
    entity.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, self.paintedMaterial(), entity)], castShadows: false });
}
