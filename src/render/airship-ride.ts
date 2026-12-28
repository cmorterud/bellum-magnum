// The aeroplanes of the ride in to the airship (src/missions/airship-ride.ts):
// a French two-seater for each player and one more, which is hit on the way
// and goes down burning. Built with the ship and gone once they have flown on.
import * as pc from "playcanvas";
import { airman, brisfit, brisfitBody, brisfitElevator, brisfitRudder, french, propeller } from "../flight/aircraft";
import type { Shape } from "../flight/shape";
import { escort, machine, onMachine, rideRules, rideTime, type Flown } from "../missions/airship-ride";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";

interface RideView {
  root: pc.Entity;
  /** One for each place, and the escort last. */
  machines: { body: pc.Entity; prop: pc.Entity }[];
  burst: boolean;
  /** One more, that comes down on her later (src/render/airship-crash.ts). */
  spare: { body: pc.Entity; prop: pc.Entity };
}
const views = new WeakMap<Renderer, RideView>();

export function readyRide(self: Renderer) {
  const device = self.app.graphicsDevice;
  if (!device || !self.map.mission) return;
  const material = new pc.StandardMaterial();
  material.diffuseVertexColor = true;
  material.gloss = 0.28;
  material.cull = pc.CULLFACE_NONE;
  material.update();
  const mesh = (s: Shape) => {
    const m = new pc.Mesh(device);
    m.setPositions(s.positions);
    m.setNormals(s.normals);
    m.setColors(s.colors);
    m.setIndices(s.indices);
    m.update(pc.PRIMITIVE_TRIANGLES);
    return m;
  };
  const parts = {
    body: mesh(brisfitBody(french)),
    rudder: mesh(brisfitRudder()),
    elevator: mesh(brisfitElevator(french)),
    prop: mesh(propeller()),
    pilot: mesh(airman()),
    gunner: mesh(airman(true)),
  };
  const root = new pc.Entity("the ride in");
  self.mapRoot.addChild(root);
  const put = (name: string, m: pc.Mesh, on: pc.Entity, at = { x: 0, y: 0, z: 0 }) => {
    const e = new pc.Entity(name);
    e.addComponent("render", { meshInstances: [new pc.MeshInstance(m, material, e)], castShadows: false, receiveShadows: false });
    on.addChild(e);
    e.setLocalPosition(at.x, at.y, at.z);
    return e;
  };
  const build = (on: pc.Entity) => {
    const body = put("aeroplane", parts.body, on);
    put("rudder", parts.rudder, body, brisfit.rudder);
    put("elevator", parts.elevator, body, brisfit.elevator);
    put("pilot", parts.pilot, body, brisfit.pilotEye);
    put("observer", parts.gunner, body, brisfit.gunnerEye);
    return { body, prop: put("propeller", parts.prop, body, brisfit.prop) };
  };
  const machines = Array.from({ length: self.map.mission.seats + 1 }, () => build(root)),
    spare = build(self.mapRoot);
  // Drawn with the first pictures of the field, so nothing is built as they come into sight.
  views.set(self, { root, machines, burst: false, spare });
}

export const spareMachine = (self: Renderer) => views.get(self)?.spare;

const turned = new pc.Mat4(),
  turn = new pc.Quat(),
  axis = [new pc.Vec3(), new pc.Vec3(), new pc.Vec3()];
/** How she lies in the air, from where her right, up and tail point. */
export function lieOf(p: Flown, out = turn) {
  [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: 0, z: 1 },
  ].forEach((v, i) => {
    const at = onMachine(p, v);
    axis[i].set(at.x - p.x, at.y - p.y, at.z - p.z);
  });
  const [x, y, z] = axis;
  turned.set([x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1]);
  return out.setFromMat4(turned);
}

export function drawRide(self: Renderer, g: RenderScene, tick: number, dt: number) {
  const view = views.get(self),
    m = g.mission;
  if (!view) return;
  const t = m?.tally.ride === undefined ? Infinity : Math.max(0, rideTime(m, tick));
  view.root.enabled = t < rideRules.gone;
  if (!view.root.enabled) return;
  const core = self.battle().core,
    seats = self.map.mission!.seats,
    taken = Math.max(1, ...g.humanPlayerIds.map((id) => ((g.players[id]?.teamIndex ?? 0) % seats) + 1));
  view.machines.forEach(({ body, prop }, i) => {
    const lost = i === seats,
      at = lost ? escort(t) : machine(i, t);
    body.enabled = lost ? t < rideRules.lost + 9 : i < taken;
    if (!body.enabled) return;
    body.setLocalPosition(at.x, at.y, at.z);
    body.setLocalRotation(lieOf(at));
    prop.setLocalEulerAngles(0, 0, (tick * 197 + i * 40) % 360);
  });
  const { hit, ...at } = escort(t);
  if (hit > 0 && hit < 9) {
    if (!view.burst) core.flak(at, 91);
    core.skyFire(4760, onMachine(at, { x: 0, y: 0.4, z: -0.6 }), 1, dt, 0.32);
  }
  view.burst = hit > 0;
}
