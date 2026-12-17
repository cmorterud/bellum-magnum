// Kit-building collapse you can watch. A piece that has lost its support
// leans and trembles through its warning, shedding grit, then goes over (a
// wall) or drops tilted (a floor or roof) and lands in a burst of chunks and
// a dust cloud that drifts downwind. The motion comes from src/kit-fall.ts,
// the same plan the simulation uses to hurt whoever a wall lands on.
//
// Draw calls stay bounded: only the pieces nearest the camera are lifted out
// of their static batch to move (each is one to three draws), the rest fall
// as before in a puff of debris, and the dust is a small pool of clouds.
import * as pc from "playcanvas";
import type { Box, MapDefinition } from "./map";
import type { DebrisKind } from "./environment-effects";
import type { DebrisSpawn } from "./debris-field";
import { kitFall, kitFallPose, kitWarningPose, type KitFall, type KitFallPose } from "./kit-fall";
import { driftSpeed, type Wind } from "./wind";

export const kitCollapseRules = {
  // Pieces moving at once, and how far from the camera one may.
  moving: 18,
  range: 120,
  // Seconds between grit trickles off a leaning piece, and how many of the
  // pieces nearest the camera trickle (the debris pool is shared).
  grit: 0.42,
  trickling: 8,
  // Dust clouds alive at once, puffs each, seconds each lasts.
  clouds: 5,
  puffs: 7,
  dustLife: 4.2,
  // A landing this close to a young cloud swells it instead of starting one.
  mergeDistance: 4.5,
};

export interface KitCollapseHost {
  root: pc.Entity;
  map: MapDefinition;
  wind: Wind;
  camera(): pc.Vec3;
  // Lift a piece's visual out of the world (and its batch); null if it has none.
  take(id: string): pc.Entity | null;
  debris(at: { x: number; y: number; z: number }, kind: DebrisKind, count: number, seed: number, options?: DebrisSpawn): void;
  debrisKind(b: Box): DebrisKind;
  dustMaterial(hex: string): pc.StandardMaterial;
  faceCamera(e: pc.Entity, roll: number): void;
}

interface Moving {
  id: string;
  box: Box;
  fall: KitFall;
  pivot: pc.Entity;
  kind: DebrisKind;
  seed: number;
  start: number;
  due: number;
  // Seconds since the warning began, and since the piece let go (-1 before).
  age: number;
  falling: number;
  grit: number;
  // Place by distance from the camera among the pieces taken together.
  rank: number;
}

interface Cloud {
  root: pc.Entity;
  puffs: pc.Entity[];
  material: pc.StandardMaterial;
  at: { x: number; y: number; z: number };
  size: number;
  age: number;
  seed: number;
}

const dustTint: Partial<Record<DebrisKind, string>> = { brick: "#9c7a68", wood: "#8f8169", chalk: "#cfc9bb", concrete: "#9d9a92" };
const hash = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 3);

export class KitCollapseView {
  private moving = new Map<string, Moving>();
  // Failing pieces passed over (too far or too many); not retried while failing.
  private passed = new Set<string>();
  private clouds: Cloud[] = [];
  private quat = new pc.Quat();
  private axis = new pc.Vec3();
  stats = { leaning: 0, falling: 0, clouds: 0, peak: 0, landed: 0 };
  constructor(private host: KitCollapseHost) {}

  holds(id: string) {
    return this.moving.has(id);
  }

  // Lift newly failing pieces near the camera out of the world to lean them.
  private adopt(failing: Record<string, number>, tick: number) {
    for (const id of this.passed) if (!(id in failing)) this.passed.delete(id);
    const fresh = Object.keys(failing).filter((id) => !this.moving.has(id) && !this.passed.has(id));
    if (!fresh.length) return;
    const camera = this.host.camera(),
      objects = this.host.map.destruction!.objects;
    const distance = (id: string) => {
      const b = objects[id]?.original;
      return b ? Math.hypot(b.x - camera.x, b.z - camera.z) : Infinity;
    };
    fresh.sort((a, b) => distance(a) - distance(b));
    for (const id of fresh) {
      const b = objects[id]?.original;
      if (
        !b?.architecture ||
        this.moving.size >= kitCollapseRules.moving ||
        distance(id) > kitCollapseRules.range ||
        !this.lift(id, b, tick, failing[id])
      ) {
        this.passed.add(id);
      }
    }
  }

  private lift(id: string, box: Box, tick: number, due: number) {
    const visual = this.host.take(id);
    if (!visual) return false;
    const fall = kitFall(this.host.map, box);
    const pivot = new pc.Entity("collapsing " + id);
    this.host.root.addChild(pivot);
    pivot.setPosition(fall.hinge.x, fall.hinge.y, fall.hinge.z);
    visual.reparent(pivot);
    visual.setLocalPosition(-fall.hinge.x, -fall.hinge.y, -fall.hinge.z);
    visual.setLocalEulerAngles(0, 0, 0);
    // Nothing on a moving piece should still block the camera or a ray.
    for (const body of visual.findComponents("rigidbody")) body.entity.destroy();
    for (const body of visual.findComponents("collision")) body.entity.destroy();
    this.moving.set(id, {
      id,
      box,
      fall,
      pivot,
      kind: this.host.debrisKind(box),
      seed: hash(id),
      start: tick,
      due: Math.max(due, tick + 1),
      age: 0,
      falling: -1,
      grit: 0,
      rank: this.moving.size,
    });
    return true;
  }

  // The simulation let these pieces go (a structural collapse).
  letGo(ids: string[], tick: number) {
    for (const id of ids) {
      let m = this.moving.get(id);
      if (!m) {
        // A piece that fell without a warning we saw: drop it if there's room.
        const b = this.host.map.destruction!.objects[id]?.original;
        const camera = this.host.camera();
        if (
          !b?.architecture ||
          b.architecture.part === "detail" ||
          this.moving.size >= kitCollapseRules.moving ||
          Math.hypot(b.x - camera.x, b.z - camera.z) > kitCollapseRules.range ||
          !this.lift(id, b, tick, tick)
        )
          continue;
        m = this.moving.get(id)!;
      }
      if (m.falling >= 0) continue;
      m.falling = 0;
      // The snap as it lets go.
      this.host.debris({ x: m.fall.hinge.x, y: m.fall.hinge.y + 0.15, z: m.fall.hinge.z }, m.kind, 3, m.seed, { scale: 0.45, speed: 0.7 });
    }
  }

  // Blown apart or rebuilt by something else: stop moving it.
  release(id: string) {
    const m = this.moving.get(id);
    if (!m) return;
    m.pivot.destroy();
    this.moving.delete(id);
  }

  update(dt: number, tick: number, alpha: number) {
    const failing = this.host.map.destruction?.failing;
    if (failing) this.adopt(failing, tick);
    let leaning = 0,
      falling = 0;
    for (const m of [...this.moving.values()]) {
      m.age += dt;
      let pose: KitFallPose;
      if (m.falling < 0) {
        leaning++;
        const progress = (tick + alpha - m.start) / Math.max(1, m.due - m.start);
        pose = kitWarningPose(m.fall, progress, m.age, m.seed % 17);
        m.grit -= dt;
        if (m.grit <= 0 && m.rank < kitCollapseRules.trickling) {
          m.grit = kitCollapseRules.grit * (0.6 + ((m.seed + Math.floor(m.age * 10)) % 7) / 7);
          const b = m.box,
            top = m.fall.mode === "topple" ? (b.baseY ?? 0) + b.h : (b.baseY ?? 0);
          const along = ((m.seed >> 3) % 9) / 8 - 0.5 + Math.sin(m.age * 5) * 0.3;
          const x = b.x + (b.w >= b.d ? along * b.w : 0),
            z = b.z + (b.w >= b.d ? 0 : along * b.d);
          this.host.debris({ x, y: top - 0.05, z }, m.kind, 1, m.seed + Math.floor(m.age * 97), { scale: 0.3, speed: 0.25, litter: 12 });
        }
        // A piece the simulation dropped without our hearing of it.
        if (failing && !(m.id in failing) && this.host.map.destruction!.objects[m.id]?.stage === 2) this.letGo([m.id], tick);
      } else {
        falling++;
        m.falling += dt;
        pose = kitFallPose(m.fall, m.box.h, m.falling);
        if (pose.landed) {
          this.land(m);
          continue;
        }
      }
      this.place(m, pose);
    }
    this.drawClouds(dt);
    this.stats.leaning = leaning;
    this.stats.falling = falling;
    this.stats.clouds = this.clouds.length;
    this.stats.peak = Math.max(this.stats.peak, leaning + falling);
  }

  private place(m: Moving, pose: KitFallPose) {
    // Turning about (dir.z, 0, -dir.x) carries "up" toward dir.
    this.axis.set(m.fall.dir.z, 0, -m.fall.dir.x);
    this.quat.setFromAxisAngle(this.axis, pose.angle);
    m.pivot.setRotation(this.quat);
    m.pivot.setPosition(m.fall.hinge.x + m.fall.dir.x * pose.out, m.fall.hinge.y - pose.drop, m.fall.hinge.z + m.fall.dir.z * pose.out);
  }

  private land(m: Moving) {
    const { fall, box } = m;
    const floor = fall.floor + 0.25;
    // Chunks along the line it struck: a toppled wall's length, a slab's span.
    const reach = fall.mode === "topple" ? fall.reach : Math.max(box.w, box.d) * 0.5;
    const centre =
      fall.mode === "topple"
        ? { x: fall.hinge.x + fall.dir.x * (reach - box.h * 0.5), y: floor, z: fall.hinge.z + fall.dir.z * (reach - box.h * 0.5) }
        : { x: box.x, y: floor, z: box.z };
    const across = { x: -fall.dir.z, z: fall.dir.x };
    for (const s of [-0.45, 0.45]) {
      const at = { x: centre.x + across.x * s * fall.halfSpan, y: floor, z: centre.z + across.z * s * fall.halfSpan };
      this.host.debris(at, m.kind, 4, m.seed + Math.round(s * 20), { scale: 1.5, speed: 0.55, lift: 0.8 });
    }
    this.dust(centre, Math.max(1.6, fall.halfSpan * 1.1 + reach * 0.35), m.kind, m.seed);
    m.pivot.destroy();
    this.moving.delete(m.id);
    this.stats.landed++;
  }

  private dust(at: { x: number; y: number; z: number }, size: number, kind: DebrisKind, seed: number) {
    const young = this.clouds.find((c) => c.age < 0.7 && Math.hypot(c.at.x - at.x, c.at.z - at.z) < kitCollapseRules.mergeDistance);
    if (young) {
      young.size = Math.min(6, Math.max(young.size, size) + 0.4);
      return;
    }
    if (this.clouds.length >= kitCollapseRules.clouds) this.dropCloud(this.clouds[0]);
    const root = new pc.Entity("collapse dust");
    this.host.root.addChild(root);
    root.setPosition(at.x, at.y, at.z);
    const material = this.host.dustMaterial(dustTint[kind] ?? "#a1978a");
    const puffs = Array.from({ length: kitCollapseRules.puffs }, (_, i) => {
      const e = new pc.Entity("collapse dust puff " + i);
      e.addComponent("render", { type: "plane", material, castShadows: false, receiveShadows: false });
      root.addChild(e);
      return e;
    });
    this.clouds.push({ root, puffs, material, at: { ...at }, size, age: 0, seed });
  }

  private dropCloud(cloud: Cloud) {
    cloud.root.destroy();
    cloud.material.destroy();
    this.clouds = this.clouds.filter((c) => c !== cloud);
  }

  private drawClouds(dt: number) {
    const wind = this.host.wind,
      pace = 0.15 + 0.5 * driftSpeed(wind.strength);
    for (const cloud of [...this.clouds]) {
      cloud.age += dt;
      const t = cloud.age,
        life = kitCollapseRules.dustLife;
      if (t >= life) {
        this.dropCloud(cloud);
        continue;
      }
      // Billows out low and fast, then rises slowly and thins downwind.
      const swell = 1 - Math.exp(-t * 2.2);
      cloud.root.setPosition(cloud.at.x + wind.dir.x * pace * t, cloud.at.y, cloud.at.z + wind.dir.z * pace * t);
      cloud.material.opacity = Math.min(0.85, t * 6) * (1 - t / life) ** 1.4;
      cloud.material.update();
      for (let i = 0; i < cloud.puffs.length; i++) {
        const angle = i * 2.39996 + cloud.seed * 0.01,
          ring = i === 0 ? 0 : 0.35 + (i % 3) * 0.25;
        const spread = cloud.size * ring * swell;
        const puff = cloud.puffs[i];
        puff.setLocalPosition(Math.sin(angle) * spread, 0.4 + swell * (0.6 + (i % 2) * 0.5) + t * 0.18, Math.cos(angle) * spread);
        this.host.faceCamera(puff, angle * 57 + t * 8);
        const r = cloud.size * (0.55 + swell * 0.7) * (i === 0 ? 1.2 : 0.9);
        puff.setLocalScale(r, 1, r * 0.8);
      }
    }
  }

  // Lift a piece and drop it as if its warning just ended (render review).
  review(id: string, tick: number) {
    const b = this.host.map.destruction?.objects[id]?.original;
    if (!b || this.moving.has(id) || !this.lift(id, b, tick, tick + 30)) return false;
    return true;
  }

  clear() {
    for (const m of this.moving.values()) m.pivot.destroy();
    this.moving.clear();
    this.passed.clear();
    for (const c of [...this.clouds]) this.dropCloud(c);
  }
}
