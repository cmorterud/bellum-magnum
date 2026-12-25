// The aid posts in use (src/aid-posts.ts), drawn: one shared mesh, one draw
// each. They sit on the ground as it is now, so a shell hole takes one down
// with it and none is left in the air.
import * as pc from "playcanvas";
import { aidPostsOpen } from "../aid-posts";
import { aidPostShape } from "../aid-post-shape";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";

const drawnFor = new WeakMap<pc.Entity, { mesh: pc.Mesh; posts: pc.Entity[]; at: number }>();
const refreshTicks = 15;

export function drawAidPosts(self: Renderer, g: Pick<Game, "aidPosts" | "offensive" | "sectors" | "map" | "tick">) {
  if (!g.aidPosts?.length || !self.app.graphicsDevice) return;
  let kept = drawnFor.get(self.mapRoot);
  if (!kept) {
    const shape = aidPostShape(),
      mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(shape.positions);
    mesh.setNormals(shape.normals);
    mesh.setColors(shape.colors);
    mesh.setIndices(shape.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    drawnFor.set(self.mapRoot, (kept = { mesh, posts: [], at: -Infinity }));
  }
  if (g.tick >= kept.at && g.tick - kept.at < refreshTicks) return;
  kept.at = g.tick;
  const open = aidPostsOpen(g);
  open.forEach((post, i) => {
    let entity = kept.posts[i];
    if (!entity) {
      entity = self.joint("aid post", self.mapRoot);
      entity.addComponent("render", {
        meshInstances: [new pc.MeshInstance(kept.mesh, self.paintedMaterial(), entity)],
        castShadows: false,
      });
      kept.posts.push(entity);
    }
    entity.enabled = true;
    entity.setPosition(post.x, groundHeight(post.x, post.z, g.map), post.z);
    // Each faces its own way a little, or they look stamped.
    entity.setEulerAngles(0, ((post.x * 37 + post.z * 17) % 60) - 30, 0);
  });
  for (let i = open.length; i < kept.posts.length; i++) kept.posts[i].enabled = false;
}
