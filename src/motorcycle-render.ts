// The solo motorcycle drawn (src/sidecar.ts drives it, src/motorcycle-geometry.ts
// shapes it): it leans into its turns, the fork and bars go with the steering,
// the wheels with the way it has come. A wreck lies on its side. A part of
// SidecarView (src/sidecar-render.ts), which owns the meshes and material.
import * as pc from "playcanvas";
import { angleDelta } from "./awareness";
import type { Sidecar } from "./car-rules";
import {
  motorcycleBodyGeometry,
  motorcycleForkGeometry,
  motorcycleGrips,
  motorcycleHead,
  motorcycleWheelGeometry,
  motorcycleWheelRadius,
} from "./motorcycle-geometry";
import { rulesOf } from "./car-rules";
import type { GlbPart } from "./glb-read";
import { blenderMotorcycle, blenderMotorcycleWreck } from "./render/blender-motorcycle";
import type { TankMeshData } from "./tank-geometry";

interface Machine {
  root: pc.Entity;
  frame: pc.Entity;
  fork: pc.Entity;
  wheels: pc.Entity[];
  lean: number;
  /** The burnt one lies in its place. */
  burnt?: pc.Entity;
}
/** How SidecarView makes a part of a machine. */
export type MakePart = (
  name: string,
  parent: pc.Entity,
  key: string,
  shape: () => TankMeshData | GlbPart,
  x?: number,
  y?: number,
  z?: number,
) => pc.Entity;

const degrees = 180 / Math.PI;
const hold = new pc.Vec3();

export class MotorcycleView {
  private machines = new Map<number, Machine>();
  constructor(
    private app: pc.Application,
    private part: MakePart,
  ) {}

  reset() {
    for (const m of this.machines.values()) m.root.destroy();
    this.machines.clear();
  }

  private build(b: Sidecar): Machine {
    blenderMotorcycleWreck();
    // Made in Blender, once it is here: those already in the field are built anew when it comes.
    const own = blenderMotorcycle(() => {
        for (const [id, m] of this.machines)
          if (!m.burnt) {
            m.root.destroy();
            this.machines.delete(id);
          }
      }),
      made = own ? "own " : "";
    const root = new pc.Entity("motorcycle"),
      frame = new pc.Entity("frame"),
      fork = new pc.Entity("fork"),
      axle = rulesOf(b).wheelbase / 2,
      R = motorcycleWheelRadius,
      [hx, hy, hz] = motorcycleHead;
    this.app.root.addChild(root);
    root.addChild(frame);
    frame.addChild(fork);
    fork.setLocalPosition(hx, hy, hz);
    this.part("machine", frame, `${made}solo:${b.team}`, () => own?.body(b.team) ?? motorcycleBodyGeometry(b.team));
    this.part("bars", fork, `${made}solo fork:${b.team}`, () => own?.fork(b.team) ?? motorcycleForkGeometry(b.team));
    const wheel = () => own?.wheel ?? motorcycleWheelGeometry();
    const wheels = [
      this.part("wheel", frame, `${made}solo wheel`, wheel, 0, R, axle),
      this.part("wheel", fork, `${made}solo wheel`, wheel, 0, R - hy, -axle - hz),
    ];
    return { root, frame, fork, wheels, lean: 0 };
  }

  /** The driver's hands, in the world, as last drawn (left first). */
  handHolds(id: number, seat: string): [pc.Vec3, pc.Vec3] | undefined {
    const m = this.machines.get(id);
    if (!m || seat !== "driver") return undefined;
    const t = m.fork.getWorldTransform();
    return [
      t.transformPoint(hold.set(...motorcycleGrips[0]), new pc.Vec3()),
      t.transformPoint(hold.set(...motorcycleGrips[1]), new pc.Vec3()),
    ];
  }

  draw(list: Sidecar[], tick: number, alpha: number) {
    for (const [id, m] of this.machines)
      if (!list.some((b) => b.solo && b.id === id)) {
        m.root.destroy();
        this.machines.delete(id);
      }
    for (const b of list) {
      if (!b.solo) continue;
      let m = this.machines.get(b.id);
      if (!m) this.machines.set(b.id, (m = this.build(b)));
      const p = b.previous,
        lerp = (a: number, c: number) => a + (c - a) * alpha,
        wreck = b.state === "wreck",
        ridden = b.seats.driver !== undefined || b.seats.pillion !== undefined;
      const burnt = wreck && !m.burnt && blenderMotorcycleWreck();
      if (burnt) {
        for (const child of [...m.frame.children]) child.enabled = false;
        m.burnt = this.part("burnt motorcycle", m.frame, "solo wreck", () => burnt);
        m.lean = 0;
      }
      // Into the turn, further the faster; propped on its stand with nobody up; flat when wrecked.
      const want = m.burnt
        ? 0
        : wreck
          ? 1.35
          : ridden
            ? Math.max(-0.6, Math.min(0.6, b.steer * Math.min(1, Math.abs(b.speed) / 9) * 1.1))
            : -0.14;
      m.lean += (want - m.lean) * 0.18;
      const shake = wreck || !ridden ? 0 : Math.sin((tick + alpha) * 3.1 + b.id) * (0.002 + 0.003 * b.effort);
      m.root.setPosition(lerp(p.x, b.x), lerp(p.y, b.y) + shake + (wreck && !m.burnt ? 0.12 : 0), lerp(p.z, b.z));
      m.root.setEulerAngles(0, -(p.yaw + angleDelta(p.yaw, b.yaw) * alpha) * degrees, 0);
      m.frame.setLocalEulerAngles(lerp(p.pitch, b.pitch) * degrees, 0, -m.lean * degrees);
      m.fork.setLocalEulerAngles(0, -b.steer * 0.8 * degrees, 0);
      const spin = ((b.travel - (b.speed / 30) * (1 - alpha)) / motorcycleWheelRadius) * degrees;
      for (const w of m.wheels) w.setLocalEulerAngles(-spin, 0, 0);
    }
  }
}
