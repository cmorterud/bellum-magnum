// The charge on the screen: the player's own horse under him or before the
// eye, the lines of riders, the horses that fell or run loose, their dust, and
// the small things on the plain going by. Where the riders are is worked out
// from the clock (course.ts), so a page needs only the mission's state.
import * as pc from "playcanvas";
import type { BattleFxCore } from "../battle-fx";
import { angleDelta } from "../awareness";
import type { V3 } from "../engine/vec";
import { groundHeight, type MapDefinition } from "../map";
import { behindHim, placeBehind } from "../missions/pillion";
import { chargeSetting, fellAt, rideSeconds } from "../missions/charge";
import type { Event, Soldier } from "../sim-types";
import type { MissionState } from "../missions/types";
import { BatteryLine } from "./battery";
import { isPlayerPlace, riderAt, type CourseRider } from "./course";
import { clipRow, gaits, riderRow, type HorseClip, type RiderClip } from "./gait";
import { horseRules, leapShare, plainHeight, rideGround, type Horse } from "./horse";
import { plainDressing } from "./plain-dressing";
import { PlainScatter } from "./plain-scatter";
import { RidersView, type Mounted, type RiderSurfaces } from "./riders-view";
import { RideAudio, type Heard } from "./sound";
import type { BattleAudio } from "../battle-audio";

export const chargeViewRules = {
  // The eye from behind: how far back and up.
  chase: { back: 5.6, up: 1.55 },
  // How much of the horse's own rise and fall the eye takes: a rider's back takes the rest.
  bob: 0.42,
  // Dust: puffs a second at a full gallop, how far off they are worth drawing, and how many metres a puff stands for.
  dust: { rate: 170, reach: 110 },
  // Sand on the wind: sheets a second, and how near and far from the eye they rise.
  sand: { rate: 7, from: 14, to: 75 },
  // Seconds a fallen horse and man take to lie still.
  fall: 1.5,
  tumble: 1.35,
  // Seconds after the last well before the eye goes to the horses drinking.
  finale: { after: 2 },
  blend: 0.22,
};
const R = chargeViewRules;
/** The pace a horse is drawn at for how fast he goes. */
const clipFor = (speed: number): HorseClip =>
  speed < 0.35 ? "stand" : speed < 2.9 ? "walk" : speed < 5.6 ? "trot" : speed < 9.3 ? "canter" : "gallop";
interface Legs {
  clip: HorseClip;
  from: number;
  at: number;
  row: number;
}
/** A horse whose own steps the page carries on between ticks. */
interface Followed {
  x: number;
  z: number;
  yaw: number;
  run: number;
  lean: number;
  seen: number;
  legs: Legs;
}
interface Frame {
  mission: MissionState | undefined;
  players: readonly Soldier[];
  /** Where a soldier is drawn this frame. */
  at(id: number): V3;
  /** The player's own soldier as his page has carried him on. */
  own: Soldier;
  local: number;
  first: boolean;
  /** Whether the page looks through the player's own eyes, whatever he rides. */
  eyes: boolean;
  camera: pc.Entity;
  core: BattleFxCore;
  /** The match clock with the part of a tick on top. */
  tick: number;
  dt: number;
}

export class ChargeView {
  private riders: RidersView;
  private scatter: PlainScatter;
  private guns: BatteryLine;
  private dressing = new pc.Entity("plain dressing");
  private ear: V3 = { x: 0, y: 0, z: 0 };
  private sandDue = 0;
  private legs = new Map<string, Legs>();
  private followed = new Map<string, Followed>();
  private dustDue = 0;
  private seed = 1;
  private jolt = 0;
  private kick = 0;
  private audio = new RideAudio();
  private heard: Heard = { speed: 0, mass: 0, pace: 0 };
  private cutAt = 0;
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    private map: MapDefinition,
    private material: pc.Material,
    look: { blue: string; red: string; dust: string },
    surfaces: RiderSurfaces,
    quality: "low" | "medium" | "high",
  ) {
    this.riders = new RidersView(app, parent, 160, look, surfaces, quality !== "low");
    this.scatter = new PlainScatter(app, parent, map, material, { low: 0.45, medium: 0.75, high: 1 }[quality]);
    this.guns = new BatteryLine(app, parent, map, chargeSetting(map), material);
    parent.addChild(this.dressing);
  }

  /** What there is to make before it can be drawn, in steps. */
  *build() {
    yield* this.riders.build();
    this.guns.build();
    yield "the guns";
    const instances: pc.MeshInstance[] = [];
    for (const data of yield* plainDressing(this.map, chargeSetting(this.map))) {
      const mesh = new pc.Mesh(this.app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setColors(data.colors);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      instances.push(new pc.MeshInstance(mesh, this.material, this.dressing));
      yield "the plain";
    }
    this.dressing.addComponent("render", { meshInstances: instances, castShadows: true, receiveShadows: true });
  }

  /** The rows of a horse's legs, easing from one pace into the next. */
  private step(key: string, speed: number, run: number, own: number, seconds: number) {
    const clip = clipFor(speed),
      t =
        clip === "stand" || clip === "drink" ? seconds / 8 + own : clip === "jump" || clip === "fall" ? 0 : run / gaits[clip].stride + own,
      row = clipRow(clip, t);
    let legs = this.legs.get(key);
    if (!legs) this.legs.set(key, (legs = { clip, from: row, at: -9, row }));
    if (legs.clip !== clip) {
      legs.clip = clip;
      legs.from = legs.row;
      legs.at = seconds;
    }
    legs.row = row;
    return { row, from: legs.from, blend: Math.min(1, Math.max(0, (seconds - legs.at) / R.blend)), clip, t };
  }
  private follow(key: string, h: { x: number; z: number; yaw: number; run: number; speed: number }, dt: number, tick: number): Followed {
    let f = this.followed.get(key);
    if (!f || Math.abs(f.run - h.run) > 6) {
      f = { x: h.x, z: h.z, yaw: h.yaw, run: h.run, lean: 0, seen: tick, legs: { clip: "stand", from: 0, at: 0, row: 0 } };
      this.followed.set(key, f);
    }
    f.seen = tick;
    const turn = angleDelta(f.yaw, h.yaw) * (1 - Math.exp(-dt * 16));
    f.yaw += turn;
    // He leans into a turn, the more the faster.
    const lean = dt > 0 ? Math.max(-0.2, Math.min(0.2, ((turn / dt) * h.speed) / 42)) : 0;
    f.lean += (lean - f.lean) * (1 - Math.exp(-dt * 6));
    f.run += h.speed * dt;
    f.run += (h.run - f.run) * (1 - Math.exp(-dt * 5));
    return f;
  }
  /** The way the ground slopes under a horse, nose up. */
  private slope(x: number, z: number, yaw: number) {
    const fx = Math.sin(yaw) * 1.1,
      fz = -Math.cos(yaw) * 1.1;
    return Math.atan2(plainHeight(x + fx, z + fz, this.map) - plainHeight(x - fx, z - fz, this.map), 2.2);
  }
  private man(h: Horse, tick: number, clip: HorseClip, t: number) {
    if (h.cut) return riderRow(h.cut.side > 0 ? "cutRight" : "cutLeft", (tick - h.cut.at) / horseRules.cutTicks);
    const pose: RiderClip = h.low
      ? "low"
      : h.point
        ? "point"
        : clip === "gallop" || clip === "canter"
          ? "carry"
          : clip === "trot"
            ? "post"
            : "easy";
    return riderRow(pose, t);
  }

  /** Where the player's eye goes: in the saddle, or behind his horse. False when he is not riding. */
  look(
    f: Pick<Frame, "camera" | "own" | "first" | "dt" | "mission" | "tick"> & { shake: boolean },
    visual: V3,
    view: { yaw: number; pitch: number },
  ) {
    if (
      f.mission?.result === "won" &&
      f.tick - f.mission.since > R.finale.after * 30 &&
      this.finale(f.camera, f.mission, (f.tick - f.mission.since) / 30)
    )
      return true;
    const h = f.own.horse;
    if (f.own.hp > 0 && f.own.thrown !== undefined) return this.fallen(f.camera, visual, view);
    if (!h || f.own.hp <= 0) return false;
    const clip = clipFor(h.speed),
      g = clip === "stand" || clip === "jump" || clip === "fall" || clip === "drink" ? undefined : gaits[clip],
      run = this.followed.get(`man ${f.own.id}`)?.run ?? h.run,
      share = f.shake ? 1 : 0.25,
      beat = g ? Math.cos(Math.PI * 2 * g.bobs * (run / g.stride - g.high)) : 0,
      rock = g ? Math.cos(Math.PI * 2 * (run / g.stride - 0.05)) : 0,
      up = g && h.air === undefined ? g.bob * beat * R.bob * share : 0;
    this.jolt *= Math.exp(-f.dt * 7);
    this.kick *= Math.exp(-f.dt * 5);
    const dir = {
      x: Math.sin(view.yaw) * Math.cos(view.pitch),
      y: Math.sin(view.pitch),
      z: -Math.cos(view.yaw) * Math.cos(view.pitch),
    };
    if (f.first) {
      const low = h.low ? 1 : 0,
        // Low on his neck the eye goes down and forward.
        fx = Math.sin(h.yaw),
        fz = -Math.cos(h.yaw);
      f.camera.setPosition(
        visual.x + fx * (0.1 + low * 0.24),
        visual.y + 1.66 + up - low * 0.42 - this.jolt * 0.16,
        visual.z + fz * (0.1 + low * 0.24),
      );
    } else {
      const { back, up: over } = R.chase,
        x = visual.x - dir.x * back,
        z = visual.z - dir.z * back,
        floor = groundHeight(x, z, this.map) + 0.5;
      f.camera.setPosition(x, Math.max(floor, visual.y + over - dir.y * back + up * 0.3), z);
    }
    const p = f.camera.getPosition();
    f.camera.lookAt(p.x + dir.x * 20, p.y + dir.y * 20, p.z + dir.z * 20);
    if (f.first)
      f.camera.rotateLocal(
        rock * (g?.rock ?? 0) * 7 * share - this.jolt * 3,
        0,
        -(this.followed.get(`man ${f.own.id}`)?.lean ?? 0) * 34 * share + this.kick,
      );
    return true;
  }

  /** The last look: the horses come in to a well that was saved, and drink. */
  private finale(camera: pc.Entity, m: MissionState, age: number) {
    const s = chargeSetting(this.map),
      i = [1, 0, 2].find((w) => s.wells[w] && !m.ride!.blown.includes(w));
    if (i === undefined) return false;
    const well = s.wells[i],
      t = age - R.finale.after,
      a = 0.45 + t * 0.045,
      far = 13.5 - t * 0.35,
      at = { x: well.x, z: well.z + 3.6 },
      x = at.x + Math.cos(a) * far,
      z = at.z + Math.sin(a) * far;
    camera.setPosition(x, groundHeight(x, z, this.map) + 1.9 + t * 0.06, z);
    camera.lookAt(at.x, groundHeight(at.x, at.z, this.map) + 1.7, at.z);
    return true;
  }
  /** Thrown, he is seen from behind: rolling in the dust from his own eyes only sickens. */
  private fallen(camera: pc.Entity, at: V3, view: { yaw: number; pitch: number }) {
    const back = 4.6,
      x = at.x - Math.sin(view.yaw) * back,
      z = at.z + Math.cos(view.yaw) * back;
    camera.setPosition(x, Math.max(groundHeight(x, z, this.map) + 0.8, at.y + 2.1), z);
    camera.lookAt(at.x + Math.sin(view.yaw) * 2.5, at.y + 0.9, at.z - Math.cos(view.yaw) * 2.5);
    return true;
  }
  /** Shells, and a horse coming down, jar the eye. */
  event(e: Extract<Event, { type: "mission" }>, core: BattleFxCore, eye: V3, local: number) {
    if (e.phase === "burst") {
      const seed = this.seed++,
        d = Math.hypot(e.at.x - eye.x, e.at.z - eye.z);
      if (e.kind === "shrapnel") core.flak(e.at, seed);
      else if (e.kind === "well") core.blast(e.at, "heavy", seed, 2);
      else core.blast(e.at, "field", seed, 1.25);
      if (d < 40) this.kick += (seed % 2 ? 1 : -1) * 3.2 * (1 - d / 40);
    } else if (e.phase === "horse" && e.news === "cut") core.exhaust(e.at, { x: 0, y: 0.4, z: 0 }, 0.1, this.seed++);
    else if (e.phase === "horse" && e.news === "trod") {
      for (let i = 0; i < 3; i++) core.exhaust({ ...e.at, y: e.at.y - 0.4 * i }, { x: 0, y: 0.5, z: 0 }, 0.2, this.seed++);
      if (e.actor === local) this.kick += this.seed % 2 ? 2.4 : -2.4;
    } else if (e.phase === "horse" && e.news === "thrown" && e.actor === local) this.jolt = 1;
  }

  draw(f: Frame) {
    const m = f.mission,
      r = m?.ride,
      eye = f.camera.getPosition(),
      ahead = f.camera.forward;
    this.scatter.update(eye.x, eye.z);
    this.riders.begin(f.tick / 30, eye);
    this.heard.own = undefined;
    this.heard.speed = 0;
    if (!m || !r) return this.riders.end();
    const s = chargeSetting(this.map),
      seconds = f.tick / 30,
      ride = rideSeconds(r, f.tick),
      dustFrom: { x: number; z: number; yaw: number; speed: number; d: number }[] = [];
    const add = (q: Mounted, near = 2.4) => {
      const dx = q.x - eye.x,
        dy = q.y + 1 - eye.y,
        dz = q.z - eye.z,
        d = Math.hypot(dx, dy, dz),
        front = dx * ahead.x + dy * ahead.y + dz * ahead.z;
      if (d > 1450) return;
      this.riders.add(q, d, front > -near);
    };
    const own = f.at(f.local);
    // ---- the lines
    for (let i = 0; i < r.fell.length; i++) {
      if (isPlayerPlace(s, i)) continue;
      const fell = fellAt(r, i),
        q = riderAt(s, i, Math.max(0, ride), fell);
      const alone = r.fell[i] < 0;
      this.line(q, i, seconds, alone, m, own, add);
      if (q.down === undefined && q.speed > 3)
        dustFrom.push({ x: q.x, z: q.z, yaw: q.yaw, speed: q.speed, d: Math.hypot(q.x - eye.x, q.z - eye.z) });
      else if (q.down !== undefined && q.down < 0.5)
        dustFrom.push({ x: q.x, z: q.z, yaw: q.yaw, speed: 14, d: Math.hypot(q.x - eye.x, q.z - eye.z) });
    }
    // ---- the guns behind them
    this.ear = { x: eye.x, y: eye.y, z: eye.z };
    this.guns.draw({ seconds, ride, eye, over: !!m.result, core: f.core }, (q, d, seen) => this.riders.add(q, d, seen), ahead);
    // ---- the players and their horses
    for (const id of f.players.keys()) {
      const p = id === f.local ? f.own : f.players[id];
      if (p.horse && p.hp > 0) this.mounted(p, f, seconds, add, dustFrom, eye);
      else if (p.thrown !== undefined) this.thrown(p, f, m, add);
    }
    for (const h of r.shot) {
      const age = (f.tick - h.at) / 30;
      const slid = h.speed * 0.5 * (1 - Math.exp(-age / 0.4)),
        x = h.x + Math.sin(h.yaw) * slid,
        z = h.z - Math.cos(h.yaw) * slid;
      add({ ...plain, x, y: rideGround(x, z, this.map).y, z, yaw: h.yaw, coat: h.coat, row: clipRow("fall", age / R.fall), rider: false });
    }
    for (const h of r.loose) {
      const q = this.follow(`loose ${h.id}`, h, f.dt, f.tick),
        k = Math.min(1, f.dt * 9);
      q.x += Math.sin(h.yaw) * h.speed * f.dt + (h.x - q.x) * k;
      q.z -= Math.cos(h.yaw) * h.speed * f.dt - (h.z - q.z) * k;
      const legs = this.step(`loose ${h.id}`, h.speed, q.run, 0.3, seconds);
      add({
        ...plain,
        x: q.x,
        y: rideGround(q.x, q.z, this.map).y,
        z: q.z,
        yaw: q.yaw,
        lean: q.lean,
        coat: h.coat,
        row: legs.row,
        from: legs.from,
        blend: legs.blend,
        blow: Math.min(1, h.speed / 10),
        rider: false,
      });
    }
    if (m.result === "won") this.watering(m, f, seconds, add);
    this.riders.end();
    const close = dustFrom.filter((q) => q.d < 75);
    this.heard.mass += (Math.min(1, close.reduce((sum, q) => sum + 1 / (1 + q.d / 22), 0) / 9) - this.heard.mass) * Math.min(1, f.dt * 3);
    if (close.length) this.heard.pace = close.reduce((sum, q) => sum + q.speed, 0) / close.length;
    this.dust(dustFrom, f);
    this.sand(eye, f);
    for (const [key, q] of this.followed) if (f.tick - q.seen > 60 || f.tick < q.seen - 5) this.followed.delete(key);
  }
  private line(q: CourseRider, i: number, seconds: number, alone: boolean, m: MissionState, own: V3, add: (q: Mounted) => void) {
    // Nobody rides through the player: they give him room, as they would.
    let { x, z } = q;
    const dx = x - own.x,
      dz = z - own.z,
      d = Math.hypot(dx * 0.6, dz);
    if (q.down === undefined && d < 2.4 && Math.abs(dx) < 5) z += (dz < 0 ? -1 : 1) * (2.4 - d);
    const y = rideGround(x, z, this.map).y + q.up,
      blow = Math.min(1, q.speed / 11);
    if (q.down !== undefined) {
      const share = q.down / R.fall;
      add({ ...plain, x, y, z, yaw: q.yaw, own: q.own, coat: i % 4, row: clipRow("fall", share), rider: false });
      // The man goes on over his horse's head and lies where he rolled to.
      const t = Math.min(1, q.down / R.tumble),
        far = 3.6 * (1 - (1 - t) ** 2) + 0.5,
        mx = x + Math.sin(q.yaw) * far,
        mz = z - Math.cos(q.yaw) * far;
      add({
        ...plain,
        x: mx,
        y: rideGround(mx, mz, this.map).y,
        z: mz,
        yaw: q.yaw,
        own: q.own,
        row: clipRow("stand", 0),
        riderRow: riderRow("thrown", t),
        horse: false,
      });
      return;
    }
    const legs = this.step(`line ${i}`, q.speed, q.run, q.own, seconds),
      gallop = legs.clip === "gallop",
      // Swords come out as the canter becomes a gallop, one after another.
      drawn = m.stage !== "muster" && (q.through || q.speed > 8.2 - q.own);
    add({
      ...plain,
      x,
      y,
      z,
      yaw: q.yaw,
      pitch: this.slope(x, z, q.yaw) * (q.leap === undefined ? 1 : 0),
      size: 0.96 + q.own * 0.08,
      own: q.own,
      coat: (i * 7) % 4,
      row: q.leap === undefined ? legs.row : clipRow("jump", q.leap),
      from: legs.from,
      blend: q.leap === undefined ? legs.blend : 1,
      riderRow: riderRow(gallop ? (q.own < 0.6 ? "point" : "carry") : drawn ? "carry" : legs.clip === "trot" ? "post" : "easy", legs.t),
      blow,
      rider: !alone,
    });
  }
  private mounted(
    p: Soldier,
    f: Frame,
    seconds: number,
    add: (q: Mounted, near?: number) => void,
    dustFrom: { x: number; z: number; yaw: number; speed: number; d: number }[],
    eye: V3,
  ) {
    const h = p.horse!,
      at = f.at(p.id),
      q = this.follow(`man ${p.id}`, { ...h, x: at.x, z: at.z }, f.dt, f.tick),
      legs = this.step(`man ${p.id}`, h.speed, q.run, 0, seconds),
      leap = leapShare(h),
      local = p.id === f.local;
    if (local) {
      this.heard.speed = h.speed;
      this.heard.own = h.air === undefined ? { clip: legs.clip, strides: legs.t } : undefined;
    }
    const x = at.x,
      y = at.y - horseRules.saddle,
      z = at.z;
    add(
      {
        ...plain,
        x,
        y,
        z,
        yaw: q.yaw,
        pitch: leap === undefined ? this.slope(x, z, q.yaw) : 0,
        lean: q.lean,
        coat: h.coat,
        row: leap === undefined ? legs.row : clipRow("jump", leap),
        from: legs.from,
        blend: leap === undefined ? legs.blend : 1,
        riderRow: this.man(h, f.tick, legs.clip, legs.t),
        blow: Math.min(1, h.speed / 11),
        bare: local && f.first,
      },
      4,
    );
    // Whoever is up behind him goes with the horse as it is drawn here, and holds on to the rider.
    const friend = behindHim(f, p);
    if (friend && !(friend.id === f.local && f.eyes))
      add(
        {
          ...plain,
          ...placeBehind({ x, y, z }, q.yaw),
          yaw: q.yaw,
          lean: q.lean,
          own: 0.3,
          row: clipRow("stand", 0),
          riderRow: riderRow("easy", legs.t),
          blow: Math.min(1, h.speed / 11),
          horse: false,
        },
        4,
      );
    if (h.speed > 3 && h.air === undefined && !(local && f.first))
      dustFrom.push({ x, z, yaw: q.yaw, speed: h.speed, d: Math.hypot(x - eye.x, z - eye.z) });
  }
  private thrown(p: Soldier, f: Frame, m: MissionState, add: (q: Mounted) => void) {
    const shot = m.ride!.shot.filter((q) => q.rider === p.id).at(-1);
    if (!shot) return;
    const at = f.at(p.id),
      t = Math.min(1, (f.tick - p.thrown!) / 30 / R.tumble);
    add({ ...plain, x: at.x, y: at.y, z: at.z, yaw: shot.yaw, row: clipRow("stand", 0), riderRow: riderRow("thrown", t), horse: false });
  }
  /** At the end the horses come in to the troughs and drink. */
  private watering(m: MissionState, f: Frame, seconds: number, add: (q: Mounted) => void) {
    const s = chargeSetting(this.map),
      age = (f.tick - m.since) / 30;
    for (const [w, well] of s.wells.entries()) {
      if (m.ride!.blown.includes(w)) continue;
      for (let k = 0; k < 8; k++) {
        const own = ((w * 8 + k) * 0.37) % 1,
          side = k % 2 ? 1 : -1,
          place = { x: well.x + side * 2.05, z: well.z + 4.4 + ((k >> 1) - 1.5) * 1.15 },
          // They trot in from the plain side and drop to a walk.
          far = Math.max(0, 15 + own * 9 - age * 4.4),
          yaw = side > 0 ? -Math.PI / 2 : Math.PI / 2,
          x = place.x + (side > 0 ? 1 : 0.55) * side * far,
          z = place.z + far * 0.22 * (k - 3.5) * 0.4,
          legs = this.step(`water ${w} ${k}`, far > 0 ? 4.4 : 0, -far, own, seconds),
          dips = age - (15 + own * 9) / 4.4;
        const drinks = far === 0 && dips > 0.3 + own;
        add({
          ...plain,
          x,
          y: groundHeight(x, z, this.map),
          z,
          yaw,
          own,
          coat: (w + k) % 4,
          row: drinks ? clipRow("drink", seconds / 5 + own) : legs.row,
          from: legs.from,
          blend: drinks ? 1 : legs.blend,
          riderRow: riderRow("easy", legs.t),
          blow: 0.1,
          rider: k % 3 !== 1,
        });
      }
    }
  }
  /** Dust from whoever gallops near enough to see it, as much as the whole field may raise and no more. */
  private dust(from: { x: number; z: number; yaw: number; speed: number; d: number }[], f: Frame) {
    const at = f.camera.getPosition(),
      look = f.camera.forward,
      // Before the eye and near it: dust behind his back is wasted.
      near = from.filter((q) => q.d < R.dust.reach && (q.x - at.x) * look.x + (q.z - at.z) * look.z > -4);
    if (!near.length || f.dt <= 0) return;
    const pace = near.reduce((sum, q) => sum + Math.min(1.2, q.speed / 11.6), 0) / near.length;
    this.dustDue = Math.min(14, this.dustDue + R.dust.rate * pace * Math.min(1, near.length / 20) * f.dt);
    while (this.dustDue >= 1) {
      this.dustDue--;
      const seed = this.seed++,
        q = near[Math.floor(((((Math.sin(seed * 12.9898) * 43758.5453) % 1) + 1) % 1) * near.length)];
      // It hangs behind his hocks and drifts off with the wind; none right in the player's face.
      const back = 1.2 + (seed % 5) * 0.5,
        x = q.x - Math.sin(q.yaw) * back,
        z = q.z + Math.cos(q.yaw) * back;
      if (Math.hypot(x - at.x, z - at.z) < 5) continue;
      f.core.hoofDust(
        { x, y: plainHeight(x, z, this.map), z },
        { x: -Math.sin(q.yaw) * 0.6, y: 0, z: Math.cos(q.yaw) * 0.6 },
        Math.min(1.1, q.speed / 11),
        seed,
      );
    }
  }
  /** The evening wind lifts a little of the plain, whoever rides over it: low sheets of dust that drift across his way. */
  private sand(eye: V3, f: Frame) {
    if (f.dt <= 0) return;
    this.sandDue = Math.min(3, this.sandDue + R.sand.rate * f.dt);
    while (this.sandDue >= 1) {
      this.sandDue--;
      const seed = this.seed++,
        a = seed * 2.39996,
        d = R.sand.from + (R.sand.to - R.sand.from) * ((seed * 0.618) % 1),
        x = eye.x + Math.cos(a) * d,
        z = eye.z + Math.sin(a) * d;
      f.core.hoofDust({ x, y: plainHeight(x, z, this.map) - 0.4, z }, { x: 1.4, y: 0, z: 0.25 }, 0.62, seed);
    }
  }
  /** Every frame of play: the hooves, the wind and the blade. */
  hear(audio: BattleAudio, own: Soldier) {
    this.audio.update(audio, this.heard);
    this.guns.hear(audio, this.ear);
    const cut = own.horse?.cut?.at ?? 0;
    if (cut > this.cutAt) this.audio.swing(audio);
    this.cutAt = cut;
  }
  heardEvent(audio: BattleAudio, e: Extract<Event, { type: "mission" }>, local: number) {
    this.audio.event(audio, e, local);
  }
  drawn() {
    return this.riders.drawn();
  }
  destroy() {
    this.audio.destroy();
    this.riders.destroy();
    this.scatter.destroy();
    this.guns.destroy();
    this.dressing.destroy();
  }
}
const plain: Mounted = {
  x: 0,
  y: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  lean: 0,
  size: 1,
  own: 0.5,
  row: 0,
  from: 0,
  blend: 1,
  riderRow: 0,
  coat: 0,
  ours: true,
  blow: 0,
  horse: true,
  rider: true,
};
