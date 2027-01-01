// Wagons that move during a match (src/rolling-stock.ts), drawn: each rake is
// a mesh standing where the map has it, slid along z with its colliders, its
// engine's smoke, and the flag that rides the trolley.
import * as pc from "playcanvas";
import { groundHeight } from "../map";
import { rollingAt } from "../rolling-stock";
import type { Renderer } from "../rendering";
import type { CampMesh } from "../painted-builder";
import { paintedSquares } from "./painted-show";
import type { RenderScene } from "./scene";

/** A rake's mesh, and where its engine's smoke leaves it when the map stands it (nothing for a trolley). */
export interface RollingModel {
  id: string;
  mesh: CampMesh;
  /** What is too small to cast a shadow of its own. */
  fine?: CampMesh;
  chimney?: { x: number; y: number; z: number };
}
interface RollingView {
  tracks: { root: pc.Entity; bodies: { entity: pc.Entity; z: number }[]; offset: number; model: RollingModel; puff: number }[];
}
const views = new WeakMap<Renderer, RollingView>();

export function buildRollingStock(self: Renderer, models: RollingModel[] | undefined) {
  views.delete(self);
  if (!models?.length || !self.map.rollingStock) return;
  const upload = (data: CampMesh) => {
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setColors(data.colors);
    mesh.setIndices(data.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    return mesh;
  };
  const tracks = models.map((model) => {
    const track = self.map.rollingStock!.find((t) => t.id === model.id)!,
      root = self.joint(`rolling ${model.id}`, self.mapRoot);
    root.addComponent("render", {
      meshInstances: [new pc.MeshInstance(upload(model.mesh), self.paintedMaterial(), root)],
      castShadows: true,
      receiveShadows: true,
    });
    if (model.fine) {
      const fittings = new pc.Entity(`rolling ${model.id} fittings`);
      fittings.addComponent("render", {
        meshInstances: paintedSquares(self, model.fine, self.paintedMaterial(), fittings),
        castShadows: false,
        receiveShadows: true,
      });
      root.addChild(fittings);
    }
    // What bodies and fallen rifles land on. The match's boxes may already
    // stand down the line (a match joined late); these are put right on the first frame.
    const now = rollingAt(track, 0).offset,
      bodies = self.map.boxes
        .filter((b) => track.boxes.includes(b.id!))
        .map((b) => {
          const entity = self.joint(`rolling ${b.id}`, self.mapRoot, b.x, (b.baseY ?? 0) + b.h / 2, b.z);
          entity.addComponent("collision", { type: "box", halfExtents: new pc.Vec3(b.w / 2, b.h / 2, b.d / 2) });
          entity.addComponent("rigidbody", { type: "static", friction: 0.6 });
          return { entity, z: b.z };
        });
    return { root, bodies, offset: now, model, puff: 0 };
  });
  views.set(self, { tracks });
}

export function drawRollingStock(self: Renderer, g: RenderScene, alpha: number, dt: number) {
  const view = views.get(self);
  if (!view) return;
  const tick = self.drawTick(g, alpha);
  for (const t of view.tracks) {
    const track = self.map.rollingStock!.find((q) => q.id === t.model.id)!,
      at = rollingAt(track, tick);
    if (at.offset !== t.offset) {
      t.offset = at.offset;
      t.root.setLocalPosition(0, 0, at.offset);
      for (const { entity, z } of t.bodies) {
        const p = entity.getPosition();
        entity.rigidbody!.teleport(p.x, p.y, z + at.offset);
        // Bullet holes are marks on the world, not on the wagon: they go rather than hang in the air.
        const { halfExtents: half } = entity.collision!;
        for (let k = -half.z; k <= half.z; k += 1.5)
          self.battle().core.clearHoles({ x: p.x, y: p.y, z: p.z + k }, Math.hypot(half.x, half.y) + 0.2);
      }
    }
    if (track.flag && g.scoring === "domination") {
      const i = g.sectors.findIndex((s) => s.id === track.flag),
        ring = self.rings[i],
        home = self.map.sectors[i];
      if (ring && home) ring.setPosition(home.x, groundHeight(home.x, home.z + at.offset, self.map) + 0.04, home.z + at.offset);
    }
    if (!t.model.chimney || dt <= 0) continue;
    // Wisps while it stands; hard, dark puffs when it shoves; white from the whistle.
    t.puff += dt;
    const { chimney } = t.model,
      mouth = { x: chimney.x, y: chimney.y, z: chimney.z + at.offset },
      core = self.battle().core;
    if (t.puff < (at.moving ? 0.22 : at.whistled ? 0.12 : 0.7)) continue;
    t.puff = 0;
    core.exhaust(mouth, { x: 0, y: 0, z: 0 }, at.moving ? 1 : 0.35, tick * 13 + chimney.x);
    if (at.whistled && at.next > 3.4 * 30)
      core.steam({ ...mouth, y: mouth.y - 0.4, z: mouth.z - Math.sign(chimney.z) * 1.6 }, tick * 7 + chimney.x);
  }
}
