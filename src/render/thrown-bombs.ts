// Bombs in the air: each army's own (src/bomb-geometry.ts), tumbling, with
// the smoke of its burning fuse strung out behind so a throw can be followed.
import * as pc from "playcanvas";
import { bombModel, type BombModel, type BombShape } from "../bomb-geometry";
import { grenadeLook } from "../grenade-look";
import type { MapDefinition } from "../map";
import type { Grenade } from "../sim-types";
import type { Renderer } from "../rendering";
import { firedTrail, fuseTrail, wakeId } from "../round-wakes";
import { hangPiece } from "./blender-gun";
import type { RenderScene } from "./scene";

export const thrownBombRules = {
  // Drawn larger than life: a 9 cm bomb is a speck at ten metres.
  scale: 1.8,
  // Long ones need less.
  longScale: 1.35,
  // One charge as heavy as two.
  big: 1.35,
  // Metres flown between sparks from the fuse; slower than `still` (m/s) neither sparks nor smoke.
  sparkSpacing: 0.9,
  still: 1.2,
};

/** What a bomb in the air is: smoke, a rifle grenade and a charge look alike for both sides. */
export function bombInFlight(map: Pick<MapDefinition, "id">, g: Pick<Grenade, "kind" | "team">): { shape: BombShape; model: BombModel } {
  const look = grenadeLook(map, g.team);
  const shape: BombShape =
    g.kind === "smoke" || g.kind === "tin" ? "canister" : g.kind === "rifle" ? "rifle" : g.kind === "charge" ? "charge" : look.shape;
  const body = shape === "canister" ? "#9b9c8a" : shape === "rifle" ? "#4a4c40" : shape === "charge" ? "#5b6357" : look.body;
  return { shape, model: bombModel(shape, body, look.fuse) };
}

/** Hangs a bomb on `parent`: the model made in Blender if it is here (true), or its parts made in code. The meshes and colours are shared. */
export function addBomb(self: Renderer, parent: pc.Entity, shape: BombShape, model: BombModel, scale = 1, held = false) {
  const made = hangPiece(self, "explosives", shape, parent);
  if (made) {
    made.setLocalScale(scale, scale, scale);
    made.render!.castShadows = !held;
    return true;
  }
  for (const part of model.parts) {
    const e = new pc.Entity(`bomb ${part.name}`),
      mesh = self.modelMesh(`bomb-${shape}-${part.name}`, part.mesh);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, self.material(part.tint))], castShadows: !held });
    e.setLocalScale(scale, scale, scale);
    parent.addChild(e);
  }
  return false;
}

type Flight = { model: BombModel; scale: number; shape: BombShape; last: pc.Vec3; seed: number };
const flights = new WeakMap<pc.Entity, Flight>();
const tail = new pc.Vec3();

export function drawGrenades(self: Renderer, g: RenderScene, alpha: number) {
  const active = new Set(g.grenades.map((p) => p.id));
  for (const [id, entity] of self.grenades)
    if (!active.has(id)) {
      entity.destroy();
      self.grenades.delete(id);
    }
  for (const grenade of g.grenades) {
    let entity = self.grenades.get(grenade.id);
    if (!entity) {
      entity = self.joint("grenade", self.app.root);
      const { shape, model } = bombInFlight(g.map, grenade),
        scale =
          shape === "stick" || shape === "charge"
            ? thrownBombRules.longScale * (grenade.big ? thrownBombRules.big : 1)
            : thrownBombRules.scale;
      addBomb(self, entity, shape, model, scale);
      flights.set(entity, { model, shape, scale, last: new pc.Vec3(grenade.x, grenade.y, grenade.z), seed: grenade.id * 17.3 });
      self.grenades.set(grenade.id, entity);
    }
    const previous = self.previousGrenades.get(grenade.id) ?? grenade;
    entity.setPosition(
      previous.x + (grenade.x - previous.x) * alpha,
      previous.y + (grenade.y - previous.y) * alpha,
      previous.z + (grenade.z - previous.z) * alpha,
    );
    const flight = flights.get(entity)!,
      age = g.tick - grenade.bornAt + alpha,
      speed = Math.hypot(grenade.vx, grenade.vy, grenade.vz);
    if (flight.shape === "rifle" && speed > 1) {
      // Out of the cup it flies point first, spinning.
      entity.lookAt(entity.getPosition().x + grenade.vx, entity.getPosition().y + grenade.vy, entity.getPosition().z + grenade.vz);
      entity.rotateLocal(-90, age * 40, 0);
    } else if (flight.shape === "stick" || flight.shape === "charge") {
      // End over end along the throw, the way a stick goes.
      const heading = (Math.atan2(grenade.vx, grenade.vz) * 180) / Math.PI;
      entity.setEulerAngles(0, heading, 0);
      entity.rotateLocal(age * 21, 0, 0);
    } else entity.setEulerAngles(age * 14, age * 8.4, 0);
    // The canister on the ground makes its own cloud (drawSmoke).
    if (speed < thrownBombRules.still || grenade.kind === "tin") continue;
    entity.getWorldTransform().transformPoint(tail.set(0, flight.model.fuse * flight.scale, 0), tail);
    const { core } = self.battle();
    core.wakes.trail(wakeId.bomb(grenade.id), tail, flight.shape === "rifle" || flight.shape === "canister" ? firedTrail : fuseTrail);
    // By flight, not by frame, so a fast display makes no more of them.
    if (flight.last.distance(tail) < thrownBombRules.sparkSpacing) continue;
    flight.last.copy(tail);
    core.fuseSpark(tail, (flight.seed += 1.37));
  }
}
