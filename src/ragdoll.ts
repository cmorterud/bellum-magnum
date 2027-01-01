import { battlePerformance } from "./engine/battle-performance";
import { type AmmoPhysicsWorld, Vec2, Vec3, Quat, Mat4, BODYGROUP_STATIC, BODYGROUP_USER_1, BODYGROUP_USER_2 } from "playcanvas";
import { groundHeight, supportHeight, type MapDefinition, type Box } from "./map";
import type { Work } from "./engine/sliced-work";

type Body = ReturnType<AmmoPhysicsWorld["createBody"]>;
type Joint = ReturnType<AmmoPhysicsWorld["createJoint"]>;
type Settings = Parameters<AmmoPhysicsWorld["createJoint"]>[0]["settings"];
export type RagdollPart = {
  name: string;
  position: Vec3;
  rotation: Quat;
  mass: number;
  shape: "box" | "capsule" | "sphere";
  size: Vec3;
  parent?: string;
  anchor?: Vec3;
  axis?: Vec3;
  hinge?: [number, number];
  swing?: number;
  twist?: number;
};

function jointSettings(spec: RagdollPart): Settings {
  const zero = new Vec3(),
    pair = new Vec2();
  return {
    breakImpulse: Infinity,
    enableLimits: true,
    limits: new Vec2(...(spec.hinge ?? [-20, 20])),
    motorSpeed: 0,
    maxMotorForce: 0,
    swingLimitY: spec.swing ?? 55,
    swingLimitZ: spec.swing ?? 55,
    twistLimit: spec.twist ?? 30,
    linearMotionX: "locked",
    linearMotionY: "locked",
    linearMotionZ: "locked",
    linearLimitsX: pair,
    linearLimitsY: pair,
    linearLimitsZ: pair,
    linearStiffness: zero,
    linearDamping: zero,
    linearEquilibrium: zero,
    angularMotionX: "limited",
    angularMotionY: "limited",
    angularMotionZ: "limited",
    angularLimitsX: pair,
    angularLimitsY: pair,
    angularLimitsZ: pair,
    angularStiffness: zero,
    angularDamping: zero,
    angularEquilibrium: zero,
  };
}

// A corpse settles when it holds still for a moment, but on a hillside a
// trunk can creep downhill at a few centimetres a second for its whole
// lifetime and keep every one of its bodies in the solver: on Gallipoli most
// corpses did, which cost a co-op player's page about a third of its time.
// After this long awake, a corpse that is only creeping (no faster than
// creepSpeed) settles where it lies; one still tumbling or falling keeps going.
// Where more than `crowd` are awake at once, they settle after `crowdLimit`.
export const ragdollRestRules = { awakeLimit: 3, creepSpeed: 0.6, crowd: 8, crowdLimit: 1.6 };

// A body with no life in it still folds up where it drops, knees under it and brow on the ground, and balances
// there like a stool. While he goes down, the chest and the shins are eased apart until he lies at some length.
export const sprawlRules = { seconds: 1.3, length: 1.5, push: 300 };

export class Ragdoll {
  readonly bodies: Body[] = [];
  readonly joints: Joint[] = [];
  readonly bind: Mat4[];
  readonly positions: Vec3[];
  readonly rotations: Quat[];
  frozen = false;
  poseVersion = 0;
  private age = 0;
  private restClock = 0;
  private quietTime = 0;
  // Seconds in the solver since it was made or last woken.
  private awake = 0;
  private velocity = new Vec3();
  constructor(
    readonly owner: RagdollPhysics,
    readonly parts: RagdollPart[],
    velocity: Vec3,
    spin?: Vec3,
  ) {
    this.bind = parts.map((p) => new Mat4().setTRS(p.position, p.rotation, Vec3.ONE));
    this.positions = parts.map((p) => p.position.clone());
    this.rotations = parts.map((p) => p.rotation.clone());
    try {
      for (const p of parts) {
        const body = owner.world.createBody({
          type: "dynamic",
          mass: p.mass,
          shape: owner.shape(p),
          position: p.position,
          rotation: p.rotation,
          entity: null,
        });
        body.setFriction(0.85);
        body.setRollingFriction(0.05);
        body.setRestitution(0.02);
        body.setDamping(0.18, 0.4);
        // Turning as he falls, the far ends of him move fastest.
        if (spin) {
          const swept = new Vec3().cross(spin, new Vec3().sub2(p.position, parts[0].position));
          body.setLinearVelocity(swept.add(velocity));
          body.setAngularVelocity(spin);
        } else body.setLinearVelocity(velocity);
        // Corpses collide with earth and cover, never living soldiers, shots,
        // other corpses or their own overlapping anatomical capsules.
        owner.world.addBody(body, BODYGROUP_USER_1, BODYGROUP_STATIC | BODYGROUP_USER_2);
        this.bodies.push(body);
      }
      this.connect();
    } catch (error) {
      this.destroy();
      throw error;
    }
  }
  private connect() {
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (!p.parent || !p.anchor) continue;
      const parent = this.parts.findIndex((q) => q.name === p.parent);
      const rotation = new Quat().setFromDirections(Vec3.RIGHT, p.axis ?? Vec3.UP);
      const frame = new Mat4().setTRS(p.anchor, rotation, Vec3.ONE);
      this.joints.push(
        this.owner.world.createJoint({
          type: p.hinge ? "hinge" : "ball",
          bodyA: this.bodies[parent],
          bodyB: this.bodies[i],
          enableCollision: false,
          frameA: new Mat4().mul2(this.bind[parent].clone().invert(), frame),
          frameB: new Mat4().mul2(this.bind[i].clone().invert(), frame),
          settings: jointSettings(p),
        }),
      );
    }
  }
  // Remove constraints and bodies from the solver, retaining their native
  // allocations and final pose for fast reactivation without remeshing.
  freeze() {
    if (this.frozen) return;
    this.read();
    for (const joint of this.joints.splice(0)) this.owner.world.destroyJoint(joint);
    for (const body of this.bodies) this.owner.world.removeBody(body);
    this.frozen = true;
    battlePerformance.count("ragdollsFrozen");
  }
  readyToFreeze(dt: number, awakeLimit = ragdollRestRules.awakeLimit) {
    if (this.frozen) return false;
    this.age += dt;
    this.restClock += dt;
    this.awake += dt;
    if (this.age < 1.25 || this.restClock < 0.15) return false;
    const elapsed = this.restClock;
    this.restClock = 0;
    if (this.awake >= awakeLimit && this.creeping()) return true;
    // Tiny constrained feet can keep spinning in contact after the rest of him
    // lies still: at a metre a second and more, for good, in one fall of eight
    // on Verdun. They don't count, so that this solver jitter doesn't keep the
    // entire corpse active for its full lifetime.
    for (let i = 0; i < this.bodies.length; i++) {
      const body = this.bodies[i],
        name = this.parts[i].name,
        core = name === "torso" || name === "pelvis";
      if (name.endsWith("foot")) continue;
      body.getLinearVelocity(this.velocity);
      if (this.velocity.lengthSq() > (core ? 0.08 : 0.4) ** 2) {
        this.quietTime = 0;
        return false;
      }
      body.getAngularVelocity(this.velocity);
      if (this.velocity.lengthSq() > (core ? 0.4 : 1.2) ** 2) {
        this.quietTime = 0;
        return false;
      }
    }
    this.quietTime += Math.min(elapsed, 0.2);
    return this.quietTime >= 0.75;
  }
  // Every body but the feet slower than creepSpeed: sliding or twitching, not falling.
  private creeping() {
    const limit = ragdollRestRules.creepSpeed ** 2;
    for (let i = 0; i < this.bodies.length; i++) {
      if (this.parts[i].name.endsWith("foot")) continue;
      this.bodies[i].getLinearVelocity(this.velocity);
      if (this.velocity.lengthSq() > limit) return false;
    }
    return true;
  }
  /** Eases him out of a heap for the next step of the physics, `since` seconds into the frame (sprawlRules). */
  sprawl(since: number) {
    const time = 1 - (this.age + since) / sprawlRules.seconds;
    if (this.frozen || time <= 0) return;
    const at = (name: string) => this.parts.findIndex((p) => p.name === name),
      [head, chest, left, right] = [at("head"), at("torso"), at("left calf"), at("right calf")];
    if (Math.min(head, chest, left, right) < 0) return;
    for (const i of [head, left, right]) this.bodies[i].getTransform(this.positions[i], this.rotations[i]);
    const along = this.velocity.copy(this.positions[head]).mulScalar(2).sub(this.positions[left]).sub(this.positions[right]).mulScalar(0.5),
      short = sprawlRules.length - along.length() - 0.2;
    // Along the ground only: he is laid out, never lifted.
    along.y = 0;
    if (short <= 0 || along.length() < 0.05) return;
    // It dies away towards the end, so a late frame never gives him a last shove.
    along.normalize().mulScalar(sprawlRules.push * ragdollStep * Math.min(1, short * 4, time * 4));
    this.bodies[chest].applyImpulse(along, Vec3.ZERO);
    along.mulScalar(-0.5);
    this.bodies[left].applyImpulse(along, Vec3.ZERO);
    this.bodies[right].applyImpulse(along, Vec3.ZERO);
  }
  // Keeps Bullet from leaving it asleep over ground that has just changed.
  activate() {
    for (const body of this.bodies) body.activate();
  }
  read() {
    if (this.frozen) return;
    this.poseVersion++;
    for (let i = 0; i < this.bodies.length; i++) this.bodies[i].getTransform(this.positions[i], this.rotations[i]);
  }
  hit(impulse: Vec3, at?: Vec3) {
    this.wake();
    this.read();
    let nearest = this.parts.findIndex((p) => p.name === "torso");
    if (at) nearest = this.positions.reduce((best, p, i) => (p.distance(at) < this.positions[best].distance(at) ? i : best), 0);
    const relative = at ? at.clone().sub(this.positions[nearest]) : new Vec3();
    if (relative.length() > 0.35) relative.normalize().mulScalar(0.35);
    this.bodies[nearest].applyImpulse(impulse, relative);
  }
  /** Drawn along by the chest to a place, no faster than a man hauls. */
  haul(to: Vec3) {
    this.wake();
    this.read();
    const chest = Math.max(
      0,
      this.parts.findIndex((p) => p.name === "torso"),
    );
    const pull = to.clone().sub(this.positions[chest]).mulScalar(7);
    if (pull.length() > 3.4) pull.normalize().mulScalar(3.4);
    this.bodies[chest].setLinearVelocity(pull);
  }
  blast(at: Vec3, radius: number, power: number) {
    this.read();
    const center = this.positions[0],
      delta = center.clone().sub(at),
      distance = delta.length();
    if (distance >= radius) return;
    this.wake();
    delta.y = Math.max(0.3, delta.y);
    delta.normalize();
    const strength = (1 - distance / radius) * power;
    const mass = this.parts.reduce((sum, p) => sum + p.mass, 0);
    for (let i = 0; i < this.bodies.length; i++)
      this.bodies[i].applyImpulse(delta.clone().mulScalar((strength * this.parts[i].mass) / mass), Vec3.ZERO);
  }
  wake() {
    if (this.frozen) {
      this.frozen = false;
      for (const body of this.bodies) {
        body.setLinearVelocity(Vec3.ZERO);
        body.setAngularVelocity(Vec3.ZERO);
        this.owner.world.addBody(body, BODYGROUP_USER_1, BODYGROUP_STATIC | BODYGROUP_USER_2);
      }
      this.connect();
      this.owner.reactivated(this);
      battlePerformance.count("ragdollsWoken");
    }
    this.quietTime = this.restClock = this.awake = 0;
    for (const body of this.bodies) body.activate();
  }
  destroy() {
    for (const joint of this.joints.splice(0)) this.owner.world.destroyJoint(joint);
    for (const body of this.bodies.splice(0)) {
      if (!this.frozen) this.owner.world.removeBody(body);
      this.owner.world.destroyBody(body);
    }
    this.owner.ragdolls.delete(this);
  }
}

// Shares the existing native terrain world, whose triangle patches already
// follow excavation. Local cover proxies use a separate collision group and
// are excluded from authoritative gameplay rays.
export const ragdollMaxSubsteps = 2;
const ragdollStep = 1 / 60;
/**
 * With many bodies falling at once a step takes longer than this, in ms. Two of them made a late frame later still, so the
 * next one was late too: on Ypres they took 8 ms and more (2026-12-28). A frame then takes one, and the bodies fall slower.
 */
export const dearRagdollStep = 2;
export class RagdollPhysics {
  readonly ragdolls = new Set<Ragdoll>();
  private shapes = new Map<string, object>();
  private cover = new Map<string, { body: Body; shape: object; signature: string; box: Box }>();
  private supports = new WeakMap<Ragdoll, number[]>();
  private coverAge = Infinity;
  private revision = -1;
  private terrainRevision = -1;
  constructor(
    readonly world: AmmoPhysicsWorld,
    readonly map: MapDefinition,
  ) {
    world.setGravity(new Vec3(0, -9.81, 0));
  }
  shape(p: RagdollPart) {
    const s = p.size.clone();
    s.set(Math.round(s.x * 1000) / 1000, Math.round(s.y * 1000) / 1000, Math.round(s.z * 1000) / 1000);
    const key = `${p.shape}:${s.x}:${s.y}:${s.z}`;
    let shape = this.shapes.get(key);
    if (!shape) {
      shape = this.world.createShape(
        p.shape === "box"
          ? { type: "box", halfExtents: s }
          : p.shape === "sphere"
            ? { type: "sphere", radius: s.x }
            : { type: "capsule", radius: s.x, height: Math.max(s.y, s.x * 2), axis: 1 },
      );
      this.shapes.set(key, shape);
    }
    return shape;
  }
  /** `velocity` (m/s) and `spin` (radians a second about the first part) are the body's own as the solver takes it over. */
  create(parts: RagdollPart[], velocity: Vec3, spin?: Vec3) {
    const doll = new Ragdoll(this, parts, velocity, spin);
    this.ragdolls.add(doll);
    this.coverAge = Infinity;
    return doll;
  }
  reactivated(doll: Ragdoll) {
    this.coverAge = Infinity;
    this.supports.delete(doll);
  }
  private syncCover() {
    const terrainRevision = this.map.destruction?.terrainRevision ?? this.map.destruction?.revision ?? 0;
    const centers = [...this.ragdolls].map((d) => {
      d.read();
      const old = this.supports.get(d);
      const dug = terrainRevision !== this.terrainRevision;
      // A corpse still in the solver already lies on the new ground; waking it
      // would restart its rest clock, and on a busy front (Gallipoli's naval
      // guns dig every few seconds) it would never settle. Its support heights
      // also change as it slides, so they only matter once it has frozen.
      if (!d.frozen) {
        if (dug) d.activate();
      } else if (!old || dug) {
        const heights = d.positions.map((p) => supportHeight(p.x, p.z, this.map, p.y));
        if (old && heights.some((h, i) => Math.abs(h - old[i]) > 0.025)) d.wake();
        this.supports.set(d, heights);
      }
      return d.positions[0];
    });
    this.terrainRevision = terrainRevision;
    const desired = new Map<string, Box>();
    for (let i = 0; i < this.map.boxes.length; i++) {
      const b = this.map.boxes[i];
      if (centers.some((p) => Math.abs(p.x - b.x) < 7 + b.w / 2 && Math.abs(p.z - b.z) < 7 + b.d / 2)) desired.set(b.id ?? `box-${i}`, b);
    }
    for (const [id, entry] of this.cover) {
      const b = desired.get(id);
      if (b && `${b.x}:${b.z}:${b.w}:${b.h}:${b.d}:${b.baseY ?? 0}` === entry.signature) continue;
      for (const doll of this.ragdolls) {
        const p = doll.positions[0],
          old = entry.box;
        if (Math.abs(p.x - old.x) < old.w / 2 + 2 && Math.abs(p.z - old.z) < old.d / 2 + 2) doll.wake();
      }
      this.world.removeBody(entry.body);
      this.world.destroyBody(entry.body);
      this.world.destroyShape(entry.shape);
      this.cover.delete(id);
    }
    for (const [id, box] of desired)
      if (!this.cover.has(id)) {
        const shape = this.world.createShape({ type: "box", halfExtents: new Vec3(box.w / 2, box.h / 2, box.d / 2) });
        const body = this.world.createBody({
          type: "static",
          mass: 0,
          shape,
          position: new Vec3(box.x, (box.baseY ?? 0) + box.h / 2, box.z),
          rotation: new Quat().setFromEulerAngles(0, 0, ((box.architecture?.roofPitch ?? 0) * 180) / Math.PI),
          entity: null,
        });
        this.world.addBody(body, BODYGROUP_USER_2, BODYGROUP_USER_1);
        this.cover.set(id, { body, shape, box: { ...box }, signature: `${box.x}:${box.z}:${box.w}:${box.h}:${box.d}:${box.baseY ?? 0}` });
      }
  }
  // The step a busy frame left for the next one, in seconds.
  private owed = 0;
  // How far Bullet is into its next step, in seconds.
  private part = 0;
  private fresh = true;
  // What a step has taken lately, in ms.
  private stepMs = 0;
  now = () => performance.now();
  /** `busy`: this frame is late already, so of two steps it takes one and owes the other. It never owes more than one. */
  step(dt: number, busy = false) {
    if (dt <= 0) return;
    const updateStart = battlePerformance.begin();
    const revision = this.map.destruction?.revision ?? 0;
    this.coverAge += dt;
    if (this.coverAge >= 0.25 || revision !== this.revision) {
      this.syncCover();
      this.coverAge = 0;
      this.revision = revision;
    }
    const start = battlePerformance.begin();
    // At most two physics steps a frame. After a slow frame the bodies fall a
    // little behind real time instead of running six steps at once, which
    // would make the next frame slow too.
    let awake = 0;
    for (const doll of this.ragdolls) if (!doll.frozen) awake++;
    if (awake) {
      const most = ragdollStep * ragdollMaxSubsteps;
      let time = Math.min(dt, 0.1) + this.owed;
      if (this.stepMs > dearRagdollStep) {
        time = Math.min(dt, ragdollStep);
        this.owed = 0;
      } else if (this.owed) {
        if (time >= most + ragdollStep) time = most;
        else this.owed = 0;
      } else if (busy && time >= most) time = this.owed = ragdollStep;
      const began = this.now();
      // A step a call, so that easing them out of a heap comes out the same at any frame rate.
      const all = Math.min(time, most);
      for (let done = 0; done < all - 1e-6; done += ragdollStep) {
        const part = Math.min(all - done, ragdollStep);
        // Once for each step Bullet takes, right after the one before: several fast frames may share one.
        if (this.fresh) for (const doll of this.ragdolls) doll.sprawl(done);
        this.part += part;
        this.fresh = this.part > ragdollStep - 1e-6;
        if (this.fresh) this.part = Math.max(0, this.part - ragdollStep);
        this.world.step(part, 1, ragdollStep);
      }
      // Eased, so that one slow frame of the machine's own doesn't count.
      this.stepMs += ((this.now() - began) / Math.max(1, Math.min(time, most) / ragdollStep) - this.stepMs) * 0.2;
    } else this.owed = this.stepMs = 0;
    battlePerformance.end("ragdollPhysics", start);
    const { crowd, crowdLimit, awakeLimit } = ragdollRestRules,
      limit = awake > crowd ? crowdLimit : awakeLimit;
    let frozen = 0;
    for (const doll of this.ragdolls)
      if (doll.readyToFreeze(Math.min(dt, 0.1), limit) && frozen < 2) {
        doll.freeze();
        frozen++;
        this.supports.set(
          doll,
          doll.positions.map((p) => supportHeight(p.x, p.z, this.map, p.y)),
        );
      }
    battlePerformance.end("ragdollUpdate", updateStart);
  }
  destroy() {
    for (const doll of [...this.ragdolls]) doll.destroy();
    for (const { body, shape } of this.cover.values()) {
      this.world.removeBody(body);
      this.world.destroyBody(body);
      this.world.destroyShape(shape);
    }
    this.cover.clear();
    for (const shape of this.shapes.values()) this.world.destroyShape(shape);
    this.shapes.clear();
  }
}

// The browser runs the physics slowly until it has seen it work a while. Left
// to the battle, the first bodies cost 15 to 20 ms a frame at worst and half a
// second to get quick. So while loading, one falls out of sight, from standing
// until he lies on the ground.
export const rehearsal = { steps: 75, slice: 3 };
/** `parts` may stand anywhere: they are moved to `at`. */
export function* rehearseFall(world: AmmoPhysicsWorld, map: MapDefinition, parts: RagdollPart[], at: { x: number; z: number }): Work {
  const move = new Vec3(at.x, groundHeight(at.x, at.z, map) + 1, at.z).sub(parts[0].position);
  for (const { position, anchor } of parts) {
    position.add(move);
    anchor?.add(move);
  }
  const physics = new RagdollPhysics(world, map);
  try {
    physics.create(parts, new Vec3(0.5, 0, 1.5));
    for (let i = 0; i < rehearsal.steps; i++) {
      physics.step(1 / 60);
      if (i % rehearsal.slice === 0) yield "a fall";
    }
  } finally {
    physics.destroy();
  }
}
