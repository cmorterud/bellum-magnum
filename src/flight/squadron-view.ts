// The company the players keep in the Dawn Patrol, drawn: the crews of the
// squadron's other machines, the leader's streamers, arm and coloured lights,
// the mechanic who swings the propeller, and the balloon crews under their
// parachutes. src/flight/view.ts draws the machines themselves.
import * as pc from "playcanvas";
import type { BattleFxCore as BattleFx } from "../battle-fx";
import type { V3 } from "../engine/vec";
import { patrolSeconds } from "../missions/dawn/squadron";
import { crewPlanes, planeOf } from "../missions/dawn/state";
import { rails } from "../missions/dawn/rules";
import type { AirState, MissionState, Plane } from "../missions/types";
import { ringGun, ringMount } from "./aircraft";
import { brisfit } from "./brisfit";
import { balloonSites, landHeight } from "./land";
import { Shape, type Solid, tint } from "./shape";

/** What it needs of the view it is part of: a shape made once, and a thing put up. */
export interface Stage {
  shape: (kind: string, make: () => Solid) => pc.Mesh;
  /** A part of the squadron's machine made in Blender, unless it is drawn in code today. */
  made: (part: string) => Solid | undefined;
  place: (name: string, mesh: pc.Mesh, parent?: pc.Entity, shadows?: boolean, material?: pc.StandardMaterial) => pc.Entity;
}
const deg = 180 / Math.PI;
const lights = { green: [0.25, 1, 0.35], red: [1, 0.2, 0.12] } as const;
const lightSeconds = 4.5;

/** A mechanic in overalls, his feet at the bottom of him, looking toward -z. His right arm swings by itself. */
export function mechanic(dress = "#5d5a45", helmet?: string) {
  const s = new Shape(),
    cloth = tint(dress),
    boots = tint("#2a221a");
  for (const side of [-1, 1]) {
    s.tube([side * 0.13, 0.1, 0.02], [side * 0.1, 0.86, 0], 0.08, cloth, 8, 0.1);
    s.box(side * 0.13, 0.06, -0.04, 0.11, 0.12, 0.28, boots);
  }
  s.tube([0, 0.84, 0], [0, 1.4, 0], 0.17, cloth, 10, 0.2);
  s.ball([0, 1.42, 0], 0.22, 0.09, 0.14, cloth, 10, 6);
  s.tube([-0.22, 1.4, 0], [-0.27, 1.12, -0.06], 0.06, cloth, 8, 0.05);
  s.tube([-0.27, 1.12, -0.06], [-0.24, 0.9, -0.2], 0.05, cloth, 8, 0.04);
  s.ball([0, 1.62, 0], 0.095, 0.125, 0.11, tint("#c39a78"), 10, 7);
  // A cap, or an airman's leather helmet.
  if (helmet) s.ball([0, 1.645, 0.025], 0.108, 0.13, 0.115, tint(helmet), 10, 7);
  else {
    s.tube([0, 1.68, 0], [0, 1.76, 0], 0.115, tint("#6a6448"), 10, 0.125, true);
    s.box(0, 1.69, -0.12, 0.17, 0.02, 0.1, tint("#4a4632"));
  }
  return s;
}
/** An arm hanging from the shoulder, at zero. */
function arm(cloth = "#5d5a45") {
  const s = new Shape();
  s.tube([0, 0, 0], [0, -0.3, 0], 0.06, tint(cloth), 8, 0.05);
  s.tube([0, -0.3, 0], [0, -0.56, 0], 0.05, tint(cloth), 8, 0.04);
  s.ball([0, -0.61, 0], 0.045, 0.06, 0.045, tint("#c39a78"), 8, 6);
  return s;
}
/** A man under a parachute, his feet at zero. */
function parachute() {
  const s = new Shape(),
    silk = tint("#e2dac2"),
    fold = tint("#c9bf9f");
  const ring = (y: number, r: number) =>
    Array.from({ length: 16 }, (_, k) => {
      const t = (k / 16) * Math.PI * 2,
        q = r * (k % 2 ? 0.95 : 1);
      return [Math.cos(t) * q, y, Math.sin(t) * q] as const;
    });
  s.loft([ring(10.2, 0.3), ring(9.8, 1.7), ring(8.8, 2.9), ring(7.7, 3.2)], (_, k) => (k % 4 < 2 ? silk : fold));
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2;
    s.tube([Math.cos(t) * 3.1, 7.7, Math.sin(t) * 3.1], [0, 1.5, 0], 0.02, tint("#8f8870"), 3);
  }
  s.tube([0, 0.8, 0], [0, 1.45, 0], 0.17, tint("#5c6457"), 8, 0.2, true);
  for (const side of [-1, 1]) s.tube([side * 0.1, 0.8, 0], [side * 0.13, 0, 0.05], 0.08, tint("#4c5248"), 6, 0.06);
  s.ball([0, 1.62, 0], 0.11, 0.13, 0.11, tint("#4a2f1c"), 8, 6);
  return s;
}
function streamer() {
  const s = new Shape();
  for (let i = 0; i < 4; i++)
    s.quad(
      [0, 0.07, i * 0.45],
      [0, -0.07, i * 0.45],
      [Math.sin(i * 1.7 + 1.7) * 0.05, -0.06, (i + 1) * 0.45],
      [Math.sin(i * 1.7 + 1.7) * 0.05, 0.06, (i + 1) * 0.45],
      tint("#d9d2bc"),
      [1, 0, 0],
    );
  return s;
}

export class SquadronView {
  private light: Record<keyof typeof lights, pc.StandardMaterial>;
  private balls: { e: pc.Entity; at: V3; born: number }[] = [];
  private smoke = 0;
  private now = 0;
  private men = new Map<number, { root: pc.Entity; arm: pc.Entity }>();
  private leader?: { arm: pc.Entity; tails: pc.Entity[] };
  private signalled = -100;
  private chutes: pc.Entity[] = [];
  private crowd: { root: pc.Entity; arm: pc.Entity; x: number; z: number }[] = [];
  private jumped = new Map<number, number>();
  constructor(
    private stage: Stage,
    materials: pc.StandardMaterial[],
  ) {
    const make = ([r, g, b]: readonly [number, number, number]) => {
      const m = new pc.StandardMaterial();
      m.diffuse = new pc.Color(0, 0, 0);
      m.emissive = new pc.Color(r, g, b);
      m.emissiveIntensity = 4;
      m.useLighting = false;
      m.useFog = false;
      m.blendType = pc.BLEND_ADDITIVEALPHA;
      m.opacity = 0.9;
      m.depthWrite = false;
      m.update();
      materials.push(m);
      return m;
    };
    this.light = { green: make(lights.green), red: make(lights.red) };
  }
  /** What her crew have about them in one of the squadron's machines, as far as it is seen from the next one. The men are part of her (src/flight/view.ts). */
  crew(p: Plane, root: pc.Entity) {
    const { shape, place } = this.stage;
    const sit = (name: string, make: () => Solid, o: V3, turned = false) => {
      const e = place(name, shape(name, make), root);
      e.setLocalPosition(o.x, o.y, o.z);
      if (turned) e.setLocalEulerAngles(0, 180, 0);
      return e;
    };
    sit("gun ring", ringMount, brisfit.ring, true);
    sit("ring gun", ringGun, { x: 0, y: brisfit.gunnerEye.y - 0.2, z: brisfit.gunnerEye.z + 0.88 }, true);
    // The leader is known by the streamers on his wings, and lifts his arm.
    if (p.id !== 2) return;
    const tails = [-1, 1].map((side) => sit("streamer", streamer, { x: side * 4.6, y: 0.5, z: 1.1 })),
      up = sit("leader's arm", () => arm("#3f2b1c"), { x: -0.24, y: brisfit.pilotEye.y - 0.32, z: brisfit.pilotEye.z });
    this.leader = { arm: up, tails };
  }
  /** One of the leader's lights goes up. */
  fire(colour: keyof typeof lights, at: V3) {
    const e = this.stage.place(
      `${colour} light`,
      this.stage.shape("signal light", () => {
        const s = new Shape();
        s.ball([0, 0, 0], 0.5, 0.5, 0.5, [1, 1, 1], 10, 7);
        return s;
      }),
      undefined,
      false,
      this.light[colour],
    );
    this.balls.push({ e, at: { ...at }, born: this.now });
    this.signalled = this.now;
  }
  draw(m: MissionState, a: AirState, core: BattleFx, tick: number, dt: number) {
    const t = tick / 30;
    this.now = t;
    this.drawLights(core, t, dt);
    for (const id of crewPlanes) this.drawMechanic(m, id, tick);
    this.drawChutes(a, core, tick, dt);
    this.drawCrowd(m, a, tick);
    const lead = m.planes?.find((p) => p.id === 2);
    if (!this.leader || !lead) {
      this.leader = undefined;
      return;
    }
    const since = t - this.signalled,
      raised = since < 3 ? Math.min(1, since * 3, (3 - since) * 2) : 0;
    this.leader.arm.setLocalEulerAngles(0, 0, raised * 165 + Math.sin(t * 9) * raised * 9);
    this.leader.arm.enabled = raised > 0;
    // They hang till there is wind to stream them.
    const wind = Math.min(1, Math.hypot(lead.vx, lead.vz) * 1.5);
    this.leader.tails.forEach((e, i) => e.setLocalEulerAngles(80 * (1 - wind) + Math.sin(t * 23 + i) * 5, Math.sin(t * 31 + i * 2) * 9, 0));
  }
  private drawLights(core: BattleFx, t: number, dt: number) {
    this.smoke += dt;
    const puff = this.smoke > 0.07;
    if (puff) this.smoke = 0;
    this.balls = this.balls.filter((q, i) => {
      const age = t - q.born;
      if (age < 0 || age > lightSeconds) {
        q.e.destroy();
        return false;
      }
      // Up in an arc from the leader's cockpit, then slowly down.
      const y = q.at.y + 2 + (age < 1.6 ? 34 * (age - (age * age) / 3.2) : 27.2 - (age - 1.6) * 4),
        at = { x: q.at.x + age * 3, y, z: q.at.z };
      q.e.setPosition(at.x, at.y, at.z);
      q.e.setLocalScale(pc.Vec3.ONE.clone().mulScalar(Math.min(1, (lightSeconds - age) * 1.5) * (1 + 0.12 * Math.sin(t * 60))));
      if (puff) core.exhaust(at, { x: 0, y: 0, z: 0 }, 0.5, i * 31 + Math.round(t * 20));
      return true;
    });
  }
  // One to each of the players' machines: he swings the propeller, then gets out of the way and watches her go.
  private drawMechanic(m: MissionState, id: number, tick: number) {
    const s = patrolSeconds(m, tick),
      own = planeOf(m, { id }),
      here = m.stage === "takeoff" && !!own;
    if (!here) {
      const gone = this.men.get(id);
      if (gone) gone.root.enabled = false;
      return;
    }
    let man = this.men.get(id);
    if (!man) {
      const { shape, place } = this.stage,
        root = place("mechanic", shape("mechanic", mechanic)),
        a = place("mechanic's arm", shape("mechanic's arm", arm), root);
      a.setLocalPosition(0.23, 1.4, 0);
      this.men.set(id, (man = { root, arm: a }));
      root.setPosition(own.x, own.y, own.z);
    }
    if (s > rails.roll) return;
    const away = Math.max(0, Math.min(1, (s - rails.swing - 0.3) / 2.6)),
      // Out in front of her nose, then off to her left, clear of the wing.
      ahead = -brisfit.prop.z + 0.85 + away * 13,
      left = 0.35 + away * 8.5,
      n = Math.sin(own.yaw),
      c = Math.cos(own.yaw),
      x = own.x + n * ahead - c * left,
      z = own.z - c * ahead - n * left;
    man.root.enabled = true;
    man.root.setPosition(x, landHeight(x, z), z);
    // Facing her, then the way he walks, then her again.
    const walking = away > 0 && away < 1;
    man.root.setEulerAngles(0, (-own.yaw + (walking ? Math.PI * 0.45 : Math.PI + (away ? -0.9 : 0))) * deg, 0);
    const pull = s - rails.swing + 0.6,
      reach = s < 0 ? 0.4 : pull < 0 ? 2.5 : pull < 0.6 ? 2.5 - pull * 3.6 : away >= 1 ? 2.8 + Math.sin(s * 5) * 0.25 : 0.4;
    man.arm.setLocalEulerAngles(reach * deg, 0, 0);
  }
  // Everybody on the field runs out to her, and waves when he gets there.
  private drawCrowd(m: MissionState, a: AirState, tick: number) {
    // To the first of the players' machines down.
    const c = a.crews.filter((q) => q.landed !== undefined).sort((x, y) => x.landed! - y.landed!)[0],
      own = planeOf(m, c);
    if (c?.landed === undefined || !own) {
      for (const q of this.crowd) q.root.enabled = false;
      return;
    }
    const s = (tick - c.landed) / 30;
    for (let i = 0; i < 6; i++) {
      let q = this.crowd[i];
      if (!q) {
        const { shape, place } = this.stage,
          root = place("ground crew", shape("mechanic", mechanic)),
          hand = place("ground crew's arm", shape("mechanic's arm", arm), root);
        hand.setLocalPosition(0.23, 1.4, 0);
        q = this.crowd[i] = { root, arm: hand, x: 0, z: 0 };
      }
      // From the hangars, making for where she will have rolled to.
      const roll = Math.min(100, (Math.hypot(own.vx, own.vz) * 30) ** 2 / 7);
      if (s < 0.1 || !q.x) Object.assign(q, { x: own.x + Math.sin(own.yaw) * roll - 24 + i * 9, z: own.z + 40 + (i % 3) * 7 });
      const by = 0.5 + i * 0.36,
        to = { x: own.x + Math.cos(by) * 7.5, z: own.z + Math.sin(by) * 7.5 },
        far = Math.hypot(to.x - q.x, to.z - q.z),
        k = Math.min(1, Math.max(0, s - 0.4 - i * 0.15) / Math.min(9, far / 6.2)),
        x = q.x + (to.x - q.x) * k,
        z = q.z + (to.z - q.z) * k,
        there = k >= 1;
      q.root.enabled = true;
      q.root.setPosition(x, landHeight(x, z) + Math.abs(Math.sin(s * (there ? 5 : 9) + i)) * (there ? 0.16 : 0.09), z);
      q.root.setEulerAngles(there ? 0 : -9, -Math.atan2(own.x - x, z - own.z) * deg, 0);
      q.arm.setLocalEulerAngles((there ? 2.9 + Math.sin(s * 9 + i * 2) * 0.35 : Math.sin(s * 9 + i) * 0.9) * deg, 0, 0);
    }
  }
  // Two men go over the side of each basket as she catches, and come down slowly with the wind.
  private drawChutes(a: AirState, core: BattleFx, tick: number, dt: number) {
    a.balloons.forEach((b, i) => {
      if (b.burnt === undefined) {
        this.jumped.delete(i);
        for (const k of [0, 1]) if (this.chutes[i * 2 + k]) this.chutes[i * 2 + k].enabled = false;
        return;
      }
      if (!this.jumped.has(i)) this.jumped.set(i, b.y - 14);
      for (const k of [0, 1]) {
        const age = (tick - b.burnt) / 30 - 0.3 - k * 1.1,
          s = balloonSites[b.id],
          x = s.x + 3 + k * 4 + Math.max(0, age) * 2.2,
          z = s.z + (k ? 5 : -4),
          fallen = age < 1.2 ? 4.9 * age * age : 7 + (age - 1.2) * 4.6,
          y = Math.max(landHeight(x, z), this.jumped.get(i)! - fallen);
        let e = this.chutes[i * 2 + k];
        if (!e) e = this.chutes[i * 2 + k] = this.stage.place("parachute", this.stage.shape("parachute", parachute), undefined, false);
        e.enabled = age > 0 && y > landHeight(x, z) + 0.2;
        if (!e.enabled) continue;
        const open = Math.max(0.12, Math.min(1, (age - 0.7) * 1.6));
        e.setPosition(x, y, z);
        e.setLocalScale(open, 1, open);
        e.setEulerAngles(Math.sin(age * 1.7 + k) * 9, i * 50, Math.sin(age * 1.3) * 7);
      }
    });
    a.winches.forEach((hp, i) => {
      const s = balloonSites[i];
      if (hp <= 0) core.skyFire(8300 + i, { x: s.x, y: landHeight(s.x, s.z) + 1.5, z: s.z }, 0.1, dt, 0.4);
    });
  }
}
