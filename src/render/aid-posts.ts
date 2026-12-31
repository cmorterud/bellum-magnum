// The aid posts in use (src/aid-posts.ts) and each side's telephone
// (src/telephones.ts), drawn: one mesh, one draw for all of them. They sit on the ground as it is now, so a shell hole takes one down
// with it and none is left in the air.
import * as pc from "playcanvas";
import { aidPostsOpen } from "../aid-posts";
import { bagsOut } from "../bandage-bag";
import { bandageBagShape } from "../bandage-bag-shape";
import { aidPostShape } from "../aid-post-shape";
import { groundHeight } from "../map";
import { telephoneShape } from "../telephone-shape";
import { lineCut, telephoneOf } from "../telephones";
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

function together(shapes: ReturnType<typeof aidPostsShape>[]) {
  const all = shapes[0];
  for (const more of shapes.slice(1)) {
    const first = all.positions.length / 3;
    for (const key of ["positions", "normals", "colors"] as const) for (const n of more[key]) all[key].push(n);
    for (const i of more.indices) all.indices.push(first + i);
  }
  return all;
}

export function drawAidPosts(self: Renderer, g: RenderScene) {
  if (
    (!(g.aidPosts?.length || g.telephones?.length || g.players.some((p) => p.bandageBag)) && !drawnFor.get(self.mapRoot)?.as) ||
    !self.app.graphicsDevice
  )
    return;
  let kept = drawnFor.get(self.mapRoot);
  if (!kept) {
    const mesh = new pc.Mesh(self.app.graphicsDevice),
      entity = self.joint("aid posts", self.mapRoot);
    drawnFor.set(self.mapRoot, (kept = { entity, mesh, as: "", at: -Infinity }));
  }
  if (g.tick >= kept.at && g.tick - kept.at < refreshTicks) return;
  kept.at = g.tick;
  const places = aidPostsOpen(g).map(({ x, z }) => ({ x, y: groundHeight(x, z, g.map), z })),
    sets = (["blue", "red"] as const).flatMap((team) => {
      const set = telephoneOf(g, team);
      return set ? [{ x: set.x, y: groundHeight(set.x, set.z, g.map), z: set.z, cut: lineCut(g, team) }] : [];
    }),
    bags = bagsOut(g.players).map(({ bag }) => bag),
    as = [...places, ...sets, ...bags].map((p) => `${p.x},${p.y},${p.z}${"cut" in p && p.cut ? "x" : ""}`).join(" ");
  if (as === kept.as) return;
  kept.as = as;
  kept.entity.enabled = as !== "";
  if (!as) return;
  const shape = together([
      aidPostsShape(places),
      aidPostsShape(bags, bandageBagShape()),
      ...[false, true].map((cut) =>
        aidPostsShape(
          sets.filter((s) => s.cut === cut),
          telephoneShape(cut),
        ),
      ),
    ]),
    { entity, mesh } = kept;
  mesh.setPositions(shape.positions);
  mesh.setNormals(shape.normals);
  mesh.setColors(shape.colors);
  mesh.setIndices(shape.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  if (!entity.render)
    entity.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, self.paintedMaterial(), entity)], castShadows: false });
}
