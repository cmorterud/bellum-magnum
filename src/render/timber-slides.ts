// The timber slides (src/timber-slides.ts), drawn: each track one mesh, and a
// sledge under every man riding one, with one more waiting at each head.
import * as pc from "playcanvas";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import { slidePose } from "../timber-slides";
import { sledge, slideTrack } from "../timber-slide-mesh";
import type { CampMesh } from "../painted-builder";
import type { RenderScene } from "./scene";

interface SlideView {
  sledge: pc.Mesh;
  root: pc.Entity;
  pool: pc.Entity[];
}
const views = new WeakMap<Renderer, SlideView>();
const degrees = 180 / Math.PI;

export function* buildTimberSlides(self: Renderer) {
  views.delete(self);
  const { map } = self;
  if (!map.slides) return;
  const upload = (data: CampMesh) => {
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  };
  const root = self.joint("timber slides", self.mapRoot);
  for (const slide of map.slides) {
    const track = self.joint(slide.name, root);
    track.addComponent("render", {
      meshInstances: [new pc.MeshInstance(upload(slideTrack(slide, (x, z) => groundHeight(x, z, map))), self.paintedMaterial(), track)],
      castShadows: true,
      receiveShadows: true,
    });
    yield "slides";
  }
  const mesh = upload(sledge());
  mesh.incRefCount();
  views.set(self, { sledge: mesh, root, pool: [] });
}

export function drawTimberSlides(self: Renderer, g: RenderScene, alpha: number) {
  const view = views.get(self);
  if (!view) return;
  const tick = self.drawTick(g, alpha);
  let used = 0;
  const place = (pose: ReturnType<typeof slidePose>) => {
    let e = view.pool[used];
    if (!e) {
      e = view.pool[used] = self.joint("sledge", view.root);
      e.addComponent("render", {
        meshInstances: [new pc.MeshInstance(view.sledge, self.paintedMaterial(), e)],
        castShadows: true,
        receiveShadows: true,
      });
    }
    used++;
    e.enabled = true;
    e.setLocalPosition(pose.x, pose.y, pose.z);
    e.setLocalEulerAngles(pose.pitch * degrees, -pose.yaw * degrees, 0);
  };
  self.map.slides!.forEach((slide, i) => {
    let fresh = Infinity;
    for (const p of g.players)
      if (p.slide?.id === i && p.hp > 0) {
        const since = tick - p.slide.since;
        fresh = Math.min(fresh, since);
        place(slidePose(slide, since / 30));
      }
    // The next man's sledge, once the last has cleared the head.
    if (fresh > 20) place(slidePose(slide, 0));
  });
  for (let i = used; i < view.pool.length; i++) view.pool[i].enabled = false;
}
