// The dead as a page draws them: everybody on his feet in two draws, near and
// far, and those put down left lying where they fell. Where they are comes
// packed in a string (src/horde/wire.ts), a few times a second online, and they
// are drawn between the last two of those. Fetched only for Last Trench.
import * as pc from "playcanvas";
import { setMaterialChunk } from "../engine/render/shader-chunks";
import { uploadInstances } from "../engine/render/used-upload";
import { hordeBody } from "../horde/body";
import { bodyDiffusePS, bodyEmissionPS, bodyInstancingVS, bodyNormalVS, bodyStride, bodyTransformVS } from "../horde/body-shader";
import { crowdRules, dead } from "../horde/crowd";
import type { HordeEvent } from "../horde/plan";
import { unpackCrowd, type Seen } from "../horde/wire";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";

export const hordeViewRules = {
  // Metres from the eye within which they are drawn with fingers and faces.
  near: 20,
  // Metres from the eye within which one is left out.
  clear: 0.42,
  // The most left lying, and how long one lies before the mud has him, in seconds.
  lying: 240,
  lies: 75,
  sinks: 6,
  // Metres to a full stride of both legs at a run.
  stride: 2.7,
};

/** How one of them was last drawn. */
interface Man {
  who: number;
  phase: number;
  run: number;
  claw: number;
  eyes: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}
/** One put down. */
interface Body {
  x: number;
  y: number;
  z: number;
  yaw: number;
  seed: number;
  phase: number;
  way: number;
  crawled: boolean;
  tilt: number;
  rest: number;
  age: number;
  vx: number;
  vy: number;
  vz: number;
  landed: boolean;
}
type Bucket = { instance: pc.MeshInstance; buffer: pc.VertexBuffer; data: Float32Array; count: number };

const semantics = [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14];
const most = crowdRules.most + hordeViewRules.lying;
const turnTo = (from: number, to: number, t: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
// A chance of his own for whoever has this row now.
const seedOf = (row: number, who: number) => {
  const s = Math.sin((row * 16 + who) * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

export class HordeView {
  private readonly root = new pc.Entity("horde");
  private readonly near: Bucket;
  private readonly far: Bucket;
  private men: (Man | undefined)[] = [];
  private bodies: Body[] = [];
  private from: { tick: number; rows: (Seen | undefined)[] } | undefined;
  private to: { tick: number; all: Seen[] } | undefined;
  private text = "";
  private at = 0;

  constructor(private readonly self: Renderer) {
    self.app.root.addChild(this.root);
    const material = this.material();
    this.near = this.bucket("near", material, 160);
    this.far = this.bucket("far", material, most);
  }

  private bucket(detail: "near" | "far", material: pc.Material, room: number): Bucket {
    const device = this.self.app.graphicsDevice,
      shape = hordeBody(detail),
      mesh = new pc.Mesh(device);
    mesh.setPositions(shape.positions);
    mesh.setNormals(shape.normals);
    mesh.setVertexStream(pc.SEMANTIC_ATTR8, shape.bones, 4);
    mesh.setVertexStream(pc.SEMANTIC_ATTR9, shape.normals, 3);
    mesh.setIndices(shape.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const node = new pc.Entity(`horde ${detail}`),
      instance = new pc.MeshInstance(mesh, material, node),
      format = new pc.VertexFormat(
        device,
        semantics.map((semantic) => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 })),
      ),
      buffer = new pc.VertexBuffer(device, format, room, { usage: pc.BUFFER_DYNAMIC });
    this.root.addChild(node);
    instance.setInstancing(buffer);
    instance.instancingCount = 0;
    instance.castShadow = false;
    node.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: true });
    return { instance, buffer, data: new Float32Array(room * bodyStride), count: 0 };
  }

  private material() {
    const key = "horde";
    let m = this.self.materials.get(key) as pc.StandardMaterial | undefined;
    if (m) return m;
    m = new pc.StandardMaterial();
    m.gloss = 0.22;
    m.specular = new pc.Color(0.1, 0.11, 0.1);
    m.cull = pc.CULLFACE_NONE;
    m.twoSidedLighting = true;
    // An amber that carries across the field.
    m.setParameter("hordeEye", [1.6, 0.42, 0]);
    setMaterialChunk(m, "transformInstancingVS", bodyInstancingVS);
    setMaterialChunk(m, "transformVS", bodyTransformVS);
    setMaterialChunk(m, "normalVS", bodyNormalVS);
    setMaterialChunk(m, "diffusePS", bodyDiffusePS);
    setMaterialChunk(m, "emissivePS", bodyEmissionPS);
    ["a", "b", "c"].forEach((row, i) => m!.setAttribute(`horde_${row}`, semantics[i]));
    m.setAttribute("horde_bone", pc.SEMANTIC_ATTR8);
    m.setAttribute("horde_normal", pc.SEMANTIC_ATTR9);
    m.update();
    this.self.materials.set(key, m);
    return m;
  }

  /** What the battle has told of them: one goes down. */
  heard(e: HordeEvent) {
    if (e.phase !== "fell") return;
    const row = e.one,
      man = this.men[row],
      crawled = this.to?.all.find((s) => s.row === row)?.state === dead.crawl,
      blast = e.by === "blast",
      push = blast ? 2.5 + e.force * 4 : 0.8 + e.force * 0.8,
      seed = man ? seedOf(row, man.who) : Math.random();
    // He goes over the way he was running unless the blow was the stronger.
    const ahead = e.by !== "blast" && seed < 0.55;
    this.bodies.push({
      x: man?.x ?? e.at.x,
      y: man?.y ?? e.at.y,
      z: man?.z ?? e.at.z,
      yaw: e.yaw,
      seed,
      phase: man?.phase ?? 0,
      way: ahead ? e.yaw + (seed - 0.25) * 1.2 : e.way + (seed - 0.5) * 0.9,
      crawled,
      tilt: crawled ? 0 : 0.02,
      rest: 1.45 + seed * 0.12,
      age: 0,
      vx: Math.sin(e.way) * push + (ahead ? Math.sin(e.yaw) * 2.6 : 0),
      vz: -Math.cos(e.way) * push - (ahead ? Math.cos(e.yaw) * 2.6 : 0),
      vy: blast ? 2 + Math.min(4, e.force * 4) : 0.6,
      landed: false,
    });
    this.men[row] = undefined;
    if (this.bodies.length > hordeViewRules.lying) this.bodies.splice(0, this.bodies.length - hordeViewRules.lying);
  }

  private take(text: string) {
    this.text = text;
    const next = unpackCrowd(text);
    if (this.to && next.tick < this.to.tick) this.clear();
    const rows: (Seen | undefined)[] = [];
    for (const s of this.to?.all ?? []) rows[s.row] = s;
    this.from = this.to && { tick: this.to.tick, rows };
    this.to = next;
  }

  private put(
    x: number,
    y: number,
    z: number,
    eye: pc.Vec3,
    look: pc.Vec3,
    rest: [number, number, number, number, number, number, number, number, number],
  ) {
    const dx = x - eye.x,
      dy = y + 1 - eye.y,
      dz = z - eye.z,
      away = Math.hypot(dx, dy, dz);
    // His eye is inside that one, as when they stand over him once he is down: it would fill the screen with black.
    if (Math.abs(dy) < 1.1 && Math.hypot(dx, dz) < hordeViewRules.clear) return;
    // Behind him.
    if (away > 4 && dx * look.x + dy * look.y + dz * look.z < -2) return;
    const b = away < hordeViewRules.near && this.near.count < this.near.data.length / bodyStride ? this.near : this.far;
    if ((b.count + 1) * bodyStride > b.data.length) return;
    const o = b.count++ * bodyStride;
    b.data[o] = x;
    b.data[o + 1] = y;
    b.data[o + 2] = z;
    b.data.set(rest, o + 3);
  }

  /** Once a frame. `tick` is the moment the rest of the battle is drawn at. */
  frame(g: Pick<RenderScene, "horde">, tick: number) {
    // By the battle's own clock: they stand still when it does.
    const dt = Math.max(0, Math.min(0.5, (tick - this.at) / 30));
    this.at = tick;
    const { self } = this,
      crowd = g.horde?.crowd,
      eye = self.camera.getPosition(),
      look = self.camera.forward;
    if (crowd === undefined) return;
    if (crowd !== this.text) this.take(crowd);
    const { from, to } = this;
    if (to) {
      // Drawn as far behind as the two are apart, so that there is always one to move toward.
      const apart = from ? Math.max(0.5, to.tick - from.tick) : 1,
        t = from ? Math.max(0, Math.min(1.25, (tick - from.tick - Math.max(0, apart - 1)) / apart)) : 1;
      for (const s of to.all) {
        const was = from?.rows[s.row];
        let x = s.x,
          y = s.y,
          z = s.z,
          yaw = s.yaw;
        if (was && was.who === s.who) {
          x = was.x + (s.x - was.x) * t;
          y = was.y + (s.y - was.y) * t;
          z = was.z + (s.z - was.z) * t;
          yaw = turnTo(was.yaw, s.yaw, t);
        }
        let man = this.men[s.row];
        if (!man || man.who !== s.who) {
          const seed = seedOf(s.row, s.who);
          man = this.men[s.row] = { who: s.who, phase: seed * 40, run: 0.5, claw: 0, eyes: 0, x, y, z, yaw };
        }
        const moved = Math.hypot(x - man.x, z - man.z),
          climbs = s.state === dead.climb ? Math.abs(y - man.y) * 2 : 0,
          pace = dt > 0 ? (moved + climbs) / dt : 0,
          ease = Math.min(1, dt * 9);
        // Held up by those in front he runs on the spot and reaches over them: none of them ever stands still.
        const held = s.state === dead.run ? Math.max(0, 1 - pace / 1.6) : 0;
        man.phase += ((moved + climbs) / (s.state === dead.crawl ? 1.1 : hordeViewRules.stride) + held * dt * 1.3) * Math.PI * 2;
        man.run += (Math.max(held * 0.55, Math.min(1, pace / 4.2)) - man.run) * ease;
        man.claw += (Math.max(held * 0.7, Number(s.state === dead.claw || s.state === dead.climb)) - man.claw) * ease;
        man.eyes = Math.min(1, man.eyes + dt * 1.5);
        man.x = x;
        man.y = y;
        man.z = z;
        man.yaw = turnTo(man.yaw, yaw, Math.min(1, dt * 12));
        this.put(x, y, z, eye, look, [
          man.yaw,
          man.phase,
          man.run,
          man.claw,
          seedOf(s.row, s.who),
          0,
          0,
          Number(s.state === dead.crawl),
          man.eyes,
        ]);
      }
    }
    for (const b of this.bodies) this.lie(b, dt, eye, look);
    while (this.bodies.length && this.bodies[0].age > hordeViewRules.lies + hordeViewRules.sinks) this.bodies.shift();
    this.flush();
  }

  private lie(b: Body, dt: number, eye: pc.Vec3, look: pc.Vec3) {
    b.age += dt;
    if (!b.landed) {
      b.vy -= 12 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      const ground = groundHeight(b.x, b.z, this.self.map);
      if (b.y <= ground) {
        b.y = ground;
        b.vy = 0;
        const slow = Math.max(0, 1 - dt * 6);
        b.vx *= slow;
        b.vz *= slow;
      }
      if (!b.crawled) b.tilt = Math.min(b.rest, b.tilt + dt * (1.2 + b.tilt * 6.5));
      b.landed = b.age > 1.6 && b.y <= ground + 0.01;
    }
    const sunk = Math.max(0, b.age - hordeViewRules.lies) / hordeViewRules.sinks,
      // Their eyes go out.
      eyes = Math.max(0, 1 - b.age * 1.6);
    this.put(b.x, b.y - sunk * 0.45, b.z, eye, look, [
      b.yaw,
      b.phase,
      Math.max(0, 1 - b.age * 3),
      0,
      b.seed,
      b.tilt,
      b.way,
      Number(b.crawled),
      eyes,
    ]);
  }

  private flush() {
    for (const b of [this.near, this.far]) {
      b.instance.instancingCount = b.count;
      b.instance.visible = b.count > 0;
      uploadInstances(b.buffer, b.data, b.count);
      b.count = 0;
    }
  }

  /** One of each in front of the warm-up's eye, so that the first rush makes no shader. */
  warm(at: { x: number; y: number; z: number }) {
    for (const b of [this.near, this.far]) {
      b.data.set([at.x, at.y - 1, at.z, 0, 0, 1, 0, 0.3, 0, 0, 0, 1]);
      b.count = 1;
    }
    this.flush();
  }

  /** A battle begun again. */
  clear() {
    this.men = [];
    this.bodies = [];
    this.from = this.to = undefined;
    this.text = "";
    this.flush();
  }

  /** Where they are, for the ear (src/horde/sound.ts). */
  places() {
    const all = this.to?.all ?? [];
    return { top: all.length, state: all.map((s) => s.state), x: all.map((s) => s.x), y: all.map((s) => s.y), z: all.map((s) => s.z) };
  }
  /** How many were drawn last frame, near and far. */
  drawn() {
    return { near: this.near.instance.instancingCount, far: this.far.instance.instancingCount, lying: this.bodies.length };
  }

  destroy() {
    for (const b of [this.near, this.far]) b.buffer.destroy();
    this.root.destroy();
  }
}
