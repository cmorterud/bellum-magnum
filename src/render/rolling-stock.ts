// Wagons that move during a match (src/rolling-stock.ts), drawn: each rake is
// a mesh standing where the map has it, slid along z with its colliders, its
// engine's smoke, and the flag that rides the trolley.
import * as pc from "playcanvas";
import { groundHeight } from "../map";
import { rollingAt } from "../rolling-stock";
import type { Renderer } from "../rendering";
import type { CampMesh } from "../painted-builder";
import { joined } from "../painted-parts";
import { paintedSquares } from "./painted-show";
import type { RenderScene } from "./scene";

/** A wagon of a rake that can be blown out of it (MomentPlan "burst"): what it is while its box stands, and what is left on the rails after. */
export interface LooseWagon {
  box: string;
  mesh: CampMesh;
  fine?: CampMesh;
  wreck: CampMesh;
}
/** A rake's mesh, and where its engine's smoke leaves it when the map stands it (nothing for a trolley). */
export interface RollingModel {
  id: string;
  mesh: CampMesh;
  /** What is too small to cast a shadow of its own. */
  fine?: CampMesh;
  wagon?: LooseWagon;
  chimney?: { x: number; y: number; z: number };
}
interface RollingView {
  tracks: {
    root: pc.Entity;
    bodies: { id: string; entity: pc.Entity; z: number }[];
    offset: number;
    model: RollingModel;
    puff: number;
    /** The rake before its wagon goes, and after. */
    wagon?: { before: pc.Entity; after: pc.Entity; gone: boolean };
  }[];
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
    const show = (on: pc.Entity, mesh: CampMesh, fine?: CampMesh) => {
      on.addComponent("render", {
        meshInstances: [new pc.MeshInstance(upload(mesh), self.paintedMaterial(), on)],
        castShadows: true,
        receiveShadows: true,
      });
      if (!fine) return;
      const fittings = new pc.Entity(`${on.name} fittings`);
      fittings.addComponent("render", {
        meshInstances: paintedSquares(self, fine, self.paintedMaterial(), fittings),
        castShadows: false,
        receiveShadows: true,
      });
      on.addChild(fittings);
    };
    let wagon: RollingView["tracks"][number]["wagon"];
    if (model.wagon) {
      // The rake twice over, with the wagon and with its wreck, one of them shown: as meshes of
      // their own the wagons cost every frame more draws than the yard has to spare.
      const { mesh, fine, wreck } = model.wagon,
        before = self.joint(`rolling ${model.id} whole`, root),
        after = self.joint(`rolling ${model.id} broken`, root);
      show(before, joined(model.mesh, mesh), model.fine && fine ? joined(model.fine, fine) : (model.fine ?? fine));
      show(after, joined(model.mesh, wreck), model.fine);
      after.enabled = false;
      wagon = { before, after, gone: false };
    } else show(root, model.mesh, model.fine);
    // What bodies and fallen rifles land on. The match's boxes may already
    // stand down the line (a match joined late); these are put right on the first frame.
    const now = rollingAt(track, 0).offset,
      bodies = self.map.boxes
        .filter((b) => track.boxes.includes(b.id!))
        .map((b) => {
          const entity = self.joint(`rolling ${b.id}`, self.mapRoot, b.x, (b.baseY ?? 0) + b.h / 2, b.z);
          entity.addComponent("collision", { type: "box", halfExtents: new pc.Vec3(b.w / 2, b.h / 2, b.d / 2) });
          entity.addComponent("rigidbody", { type: "static", friction: 0.6 });
          return { id: b.id!, entity, z: b.z };
        });
    return { root, bodies, offset: now, model, puff: 0, wagon };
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
    const own = t.wagon && self.map.destruction?.objects[t.model.wagon!.box];
    // Back in its place when the battle begins again.
    if (own && t.wagon!.gone !== (own.stage === 2)) {
      const gone = (t.wagon!.gone = own.stage === 2);
      t.wagon!.before.enabled = !gone;
      t.wagon!.after.enabled = gone;
      for (const { id, entity } of t.bodies) if (id === own.id) entity.enabled = !gone;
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
