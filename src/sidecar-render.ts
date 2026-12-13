// The sidecar motorcycle's model and per-frame pose (src/sidecar.ts holds the
// simulation). Built from boxes and cylinders like the props: a 1915 belt-
// driven twin in olive drab with a wicker-and-steel sidecar tub on its right
// and a light machine gun on a pintle at the tub's nose. Wheels turn with the
// distance travelled, the front fork turns with the steering, the frame
// leans a touch into turns and shakes with the engine. A wreck is charred and
// sits low on burst tyres. Local -Z is forward, +X to the right.
import * as pc from "playcanvas";
import { angleDelta } from "./awareness";
import type { Game } from "./simulation";
import { gunPivot, sidecarRules, type Sidecar } from "./sidecar";

type Cube = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, c: string, solid?: boolean, parent?: pc.Entity) => pc.Entity;
type Material = (c: string) => pc.StandardMaterial;

const wheelRadius = 0.36;
const palette = {
  blue: { paint: "#4f5a4a", trim: "#34392f" },
  red: { paint: "#555447", trim: "#3a382f" },
  steel: "#2c2d2c",
  tyre: "#1d1c1b",
  leather: "#4a3424",
  brass: "#8a7240",
  tub: "#5c5a45",
};

interface BikeMesh {
  root: pc.Entity;
  frame: pc.Entity;
  fork: pc.Entity;
  wheels: pc.Entity[];
  gun: pc.Entity;
  wrecked: boolean;
  lean: number;
}

export class SidecarView {
  private meshes = new Map<number, BikeMesh>();
  constructor(private app: pc.Application, private cube: Cube, private material: Material) {}

  reset() {
    for (const m of this.meshes.values()) m.root.destroy();
    this.meshes.clear();
  }

  private cylinder(name: string, parent: pc.Entity, x: number, y: number, z: number, radius: number, length: number, c: string, axis: "x" | "y" | "z") {
    const e = new pc.Entity(name);
    e.addComponent("render", { type: "cylinder", material: this.material(c), castShadows: true, receiveShadows: true });
    e.setLocalPosition(x, y, z);
    e.setLocalScale(radius * 2, length, radius * 2);
    if (axis === "x") e.setLocalEulerAngles(0, 0, 90);
    if (axis === "z") e.setLocalEulerAngles(90, 0, 0);
    parent.addChild(e);
    return e;
  }

  private wheel(parent: pc.Entity, x: number, z: number) {
    const hub = new pc.Entity("wheel");
    hub.setLocalPosition(x, wheelRadius, z);
    parent.addChild(hub);
    this.cylinder("tyre", hub, 0, 0, 0, wheelRadius, 0.11, palette.tyre, "x");
    this.cylinder("rim", hub, 0, 0, 0, wheelRadius * 0.78, 0.12, palette.steel, "x");
    // Spokes so the turning reads.
    for (let i = 0; i < 4; i++) {
      const s = this.cube("spoke", 0, 0, 0, 0.03, wheelRadius * 1.5, 0.03, "#8d8a80", false, hub);
      s.setLocalEulerAngles(i * 45, 0, 0);
    }
    this.cylinder("hub", hub, 0, 0, 0, 0.06, 0.16, palette.brass, "x");
    return hub;
  }

  private build(b: Sidecar): BikeMesh {
    const root = new pc.Entity("sidecar motorcycle");
    this.app.root.addChild(root);
    const frame = new pc.Entity("frame");
    root.addChild(frame);
    const paint = palette[b.team].paint, trim = palette[b.team].trim;
    const back = -sidecarRules.back + wheelRadius, front = sidecarRules.front - wheelRadius;
    // Rear wheel and stand, frame tubes, tank, engine, saddles.
    const wheels = [this.wheel(frame, 0, -back)];
    this.cube("rear guard", 0, wheelRadius * 2 + 0.03, -back, 0.16, 0.04, 0.62, paint, false, frame);
    this.cube("frame top tube", 0, 0.82, 0.05, 0.06, 0.06, 1.1, trim, false, frame);
    this.cube("frame down tube", 0, 0.55, -0.35, 0.06, 0.06, 0.6, trim, false, frame).setLocalEulerAngles(-35, 0, 0);
    this.cube("fuel tank", 0, 0.86, -0.15, 0.24, 0.2, 0.62, paint, false, frame);
    this.cube("tank stripe", 0, 0.97, -0.15, 0.25, 0.02, 0.5, palette.brass, false, frame);
    this.cube("engine", 0, 0.48, -0.05, 0.3, 0.32, 0.44, palette.steel, false, frame);
    this.cylinder("cylinder fore", frame, 0, 0.64, -0.2, 0.07, 0.2, "#4b4b47", "y");
    this.cylinder("cylinder aft", frame, 0, 0.64, 0.1, 0.07, 0.2, "#4b4b47", "y");
    this.cylinder("exhaust", frame, -0.18, 0.3, 0.35, 0.035, 0.9, palette.steel, "z");
    this.cube("belt", 0.17, 0.42, 0.45, 0.03, 0.12, 0.8, "#3d2e22", false, frame);
    this.cube("saddle", 0, 0.92, 0.18, 0.24, 0.08, 0.36, palette.leather, false, frame);
    this.cube("pillion pad", 0, 0.9, 0.68, 0.22, 0.07, 0.3, palette.leather, false, frame);
    this.cube("carrier", 0, 0.82, 0.72, 0.26, 0.03, 0.42, trim, false, frame);
    this.cube("footboard left", -0.22, 0.28, 0.1, 0.16, 0.03, 0.5, trim, false, frame);
    // The fork turns with the bars and carries the front wheel and lamp.
    const fork = new pc.Entity("fork");
    fork.setLocalPosition(0, 0, -front);
    frame.addChild(fork);
    wheels.push(this.wheel(fork, 0, 0));
    this.cube("front guard", 0, wheelRadius * 2 + 0.03, 0, 0.15, 0.04, 0.5, paint, false, fork);
    this.cube("fork leg left", -0.08, 0.62, 0.12, 0.03, 0.62, 0.03, palette.steel, false, fork).setLocalEulerAngles(-18, 0, 0);
    this.cube("fork leg right", 0.08, 0.62, 0.12, 0.03, 0.62, 0.03, palette.steel, false, fork).setLocalEulerAngles(-18, 0, 0);
    this.cube("handlebar", 0, 1.02, 0.3, 0.7, 0.035, 0.035, palette.steel, false, fork);
    this.cube("grip left", -0.33, 1.02, 0.3, 0.1, 0.05, 0.05, palette.leather, false, fork);
    this.cube("grip right", 0.33, 1.02, 0.3, 0.1, 0.05, 0.05, palette.leather, false, fork);
    this.cylinder("lamp", fork, 0, 0.92, 0.02, 0.09, 0.14, palette.brass, "z");
    // The sidecar: chassis tubes out to its own wheel, the tub and the gun.
    const s = gunPivot.s;
    wheels.push(this.wheel(frame, s, 0.1));
    this.cube("chassis fore", s / 2, 0.36, -0.35, s, 0.05, 0.05, trim, false, frame);
    this.cube("chassis aft", s / 2, 0.36, 0.45, s, 0.05, 0.05, trim, false, frame);
    this.cube("tub", s, 0.58, 0.05, 0.62, 0.42, 1.45, palette.tub, false, frame);
    this.cube("tub nose", s, 0.52, -0.82, 0.5, 0.3, 0.3, palette.tub, false, frame).setLocalEulerAngles(25, 0, 0);
    this.cube("tub rim", s, 0.8, 0.05, 0.66, 0.04, 1.49, trim, false, frame);
    this.cube("tub seat", s, 0.66, 0.38, 0.5, 0.06, 0.5, palette.leather, false, frame);
    this.cube("side guard", s, wheelRadius * 2 + 0.02, 0.1, 0.14, 0.04, 0.5, paint, false, frame);
    this.cube("pintle", s, 0.92, -gunPivot.f + 0.1, 0.05, 0.3, 0.05, palette.steel, false, frame);
    const gun = new pc.Entity("sidecar gun");
    gun.setLocalPosition(s, gunPivot.y, -gunPivot.f);
    frame.addChild(gun);
    this.cube("gun body", 0, 0, 0.05, 0.1, 0.13, 0.5, "#2f302d", false, gun);
    this.cylinder("gun jacket", gun, 0, 0.01, -0.42, 0.045, 0.5, "#3a3b37", "z");
    this.cylinder("gun drum", gun, 0, 0.11, -0.05, 0.12, 0.05, "#3a3b37", "y");
    this.cube("gun stock", 0, -0.04, 0.38, 0.07, 0.11, 0.28, "#5b3f28", false, gun);
    this.cube("gun grip", 0, -0.12, 0.22, 0.04, 0.12, 0.04, "#5b3f28", false, gun);
    return { root, frame, fork, wheels, gun, wrecked: false, lean: 0 };
  }

  draw(g: Game, alpha: number) {
    const list = g.sidecars?.list ?? [];
    for (const [id, m] of this.meshes)
      if (!list.some((b) => b.id === id)) { m.root.destroy(); this.meshes.delete(id); }
    for (const b of list) {
      let m = this.meshes.get(b.id);
      if (!m) this.meshes.set(b.id, (m = this.build(b)));
      const p = b.previous, lerp = (a: number, c: number) => a + (c - a) * alpha;
      const yaw = p.yaw + angleDelta(p.yaw, b.yaw) * alpha;
      const wreck = b.state === "wreck";
      // A touch of lean into turns; an engine shake while it runs.
      const want = wreck ? 0 : -b.steer * Math.min(1, Math.abs(b.speed) / 8) * 0.18;
      m.lean += (want - m.lean) * 0.2;
      const shake = wreck ? 0 : Math.sin((g.tick + alpha) * 2.7 + b.id) * (0.004 + 0.006 * b.effort);
      m.root.setPosition(lerp(p.x, b.x), lerp(p.y, b.y) + shake - (wreck ? 0.12 : 0), lerp(p.z, b.z));
      m.root.setEulerAngles(0, (-yaw * 180) / Math.PI, 0);
      m.frame.setLocalEulerAngles((lerp(p.pitch, b.pitch) * 180) / Math.PI, 0, ((-lerp(p.roll, b.roll) + m.lean + (wreck ? 0.12 : 0)) * 180) / Math.PI);
      m.fork.setLocalEulerAngles(0, (-b.steer * 180) / Math.PI, 0);
      const spin = ((b.travel - (b.speed / 30) * (1 - alpha)) / wheelRadius) * (180 / Math.PI);
      for (const w of m.wheels) w.setLocalEulerAngles(-spin, 0, 0);
      const rel = angleDelta(b.yaw, b.aimYaw);
      m.gun.setLocalEulerAngles((b.aimPitch * 180) / Math.PI, (-rel * 180) / Math.PI, 0);
      if (wreck && !m.wrecked) {
        m.wrecked = true;
        for (const render of m.root.findComponents("render") as pc.RenderComponent[])
          for (const mi of render.meshInstances) mi.material = this.material("#2b2723");
      }
    }
  }
}
