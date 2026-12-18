// The landing page's live battle (src/showcase.ts) is filmed by this director:
// a camera that finds where the fighting is and cuts between a handful of
// shots, the way a war film's second unit would. It only reads positions, so it
// is a pure function of what it is shown and the time.
import type { Vec } from "./engine/vec";

export interface V3 {
  x: number;
  y: number;
  z: number;
}
export interface FilmShot extends V3 {
  tx: number;
  ty: number;
  tz: number;
  fov: number;
}
export type ShowTeam = "blue" | "red";
export interface ShowcaseSoldier extends V3 {
  id: number;
  yaw: number;
  hp: number;
  team: ShowTeam;
}
export interface ShowcaseScene {
  soldiers: readonly ShowcaseSoldier[];
  /** Recent explosions, with the time (seconds) they burst. */
  blasts: readonly (V3 & { at: number })[];
  /** Height of the ground; NaN where there is none (an airship's sky). */
  ground(x: number, z: number): number;
  /** Nearest obstruction between two points, as a fraction of the way. */
  ray(from: V3, to: V3): number;
  spawn: Record<ShowTeam, Vec>;
  /** Half the fought-over rectangle, centred on the origin. */
  extent: { x: number; z: number };
  /** Rooms and passages under a roof (Fort Vaux): only shoulder shots fit. */
  enclosed: boolean;
}
export type ShotKind = "establish" | "crane" | "track" | "shoulder" | "sweep";
export interface Shot {
  kind: ShotKind;
  start: number;
  length: number;
  /** The side whose leading soldiers the shot is about. */
  team: ShowTeam;
  /** Which way the camera travels or turns: 1 or -1. */
  turn: 1 | -1;
  angle: number;
  subject?: number;
}

export const showcaseRules = {
  /** Seconds of black dip either side of a cut. */
  dip: 0.4,
  /** How quickly the focus follows the fighting, in seconds. */
  focusLag: 2.4,
  /** How quickly the camera follows its shot, in seconds. */
  cameraLag: 0.7,
  /** On open ground, how quickly the camera closes in when a ruin hides the
   * fighting, and how slowly it drifts back out once the view clears. */
  pullIn: 0.5,
  pullOut: 2.6,
  /** Soldiers this close to an enemy count as in contact. */
  contact: 40,
  /** How many of a side's leading soldiers make its front. */
  leaders: 6,
  /** Explosions this recent draw the camera when nobody is in contact. */
  blastMemory: 4,
};

const openShots: ShotKind[] = ["crane", "track", "shoulder", "sweep"];
const lengths: Record<ShotKind, [number, number]> = {
  establish: [9, 9],
  crane: [9, 12],
  track: [8, 10],
  shoulder: [7, 10],
  sweep: [8, 10],
};

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const other = (team: ShowTeam): ShowTeam => (team === "blue" ? "red" : "blue");
const ease = (u: number) => u * u * (3 - 2 * u);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Distance from each living soldier to the nearest living enemy. */
export function contactDistances(soldiers: readonly ShowcaseSoldier[]) {
  const alive = soldiers.filter((s) => s.hp > 0),
    out = new Map<number, number>();
  for (const s of alive) {
    let best = Infinity;
    for (const e of alive) if (e.team !== s.team) best = Math.min(best, Math.hypot(e.x - s.x, e.z - s.z));
    out.set(s.id, best);
  }
  return out;
}

/** Where a side's leading soldiers are: the few closest to the enemy. */
export function frontOf(scene: ShowcaseScene, team: ShowTeam, distances = contactDistances(scene.soldiers)) {
  const leaders = scene.soldiers
    .filter((s) => s.hp > 0 && s.team === team && distances.has(s.id))
    .sort((a, b) => distances.get(a.id)! - distances.get(b.id)!)
    .slice(0, showcaseRules.leaders);
  if (!leaders.length) return null;
  const n = leaders.length;
  return {
    x: leaders.reduce((t, s) => t + s.x, 0) / n,
    y: leaders.reduce((t, s) => t + s.y, 0) / n,
    z: leaders.reduce((t, s) => t + s.z, 0) / n,
    gap: distances.get(leaders[0].id)!,
    leaders,
  };
}

/** The point the camera should be about, for a shot on `team`'s front. */
export function hotspot(scene: ShowcaseScene, team: ShowTeam, now: number): V3 | null {
  const distances = contactDistances(scene.soldiers);
  const front = frontOf(scene, team, distances) ?? frontOf(scene, other(team), distances);
  const recent = scene.blasts.filter((b) => now - b.at <= showcaseRules.blastMemory);
  // A bombardment with nobody in contact yet (zero hour): watch the shells.
  if ((!front || front.gap > showcaseRules.contact) && recent.length) {
    const n = recent.length,
      blast = {
        x: recent.reduce((t, b) => t + b.x, 0) / n,
        y: recent.reduce((t, b) => t + b.y, 0) / n,
        z: recent.reduce((t, b) => t + b.z, 0) / n,
      };
    if (!front) return blast;
    // Keep the leading soldiers in the frame as well as the bursts.
    return { x: (front.x + blast.x * 2) / 3, y: front.y, z: (front.z + blast.z * 2) / 3 };
  }
  return front && { x: front.x, y: front.y, z: front.z };
}

/** Where the subject of a wide shot sits on screen: right of centre and above
 * it, as fractions of the half-frame, clear of the title (bottom left) and the
 * battlefield card (bottom right). */
export const framing = { right: 0.2, up: 0.3, aspect: 16 / 9 };

/** Turn a camera aimed straight at its subject so the subject sits at `framing`. */
export function compose(c: FilmShot): FilmShot {
  let dx = c.tx - c.x,
    dz = c.tz - c.z;
  const flat = Math.hypot(dx, dz),
    dy = c.ty - c.y,
    reach = Math.hypot(flat, dy);
  if (flat < 1e-3) return c;
  dx /= flat;
  dz /= flat;
  const half = (c.fov * Math.PI) / 360,
    across = Math.atan(Math.tan(half) * framing.aspect);
  // Looking left of the subject puts it right of centre; looking below it, above.
  const turn = Math.atan(framing.right * Math.tan(across)),
    dip = Math.atan(framing.up * Math.tan(half));
  const hx = dx * Math.cos(turn) + dz * Math.sin(turn),
    hz = dz * Math.cos(turn) - dx * Math.sin(turn);
  const pitch = Math.atan2(dy, flat) - dip;
  return { ...c, tx: c.x + hx * Math.cos(pitch) * reach, ty: c.y + Math.sin(pitch) * reach, tz: c.z + hz * Math.cos(pitch) * reach };
}

export class ShowcaseDirector {
  shot: Shot;
  private next: () => number;
  private focus: V3 | null = null;
  private camera: FilmShot | null = null;
  private subjectYaw = 0;
  private held: FilmShot | null = null;
  private lastTime = 0;
  private count = 0;
  // How far along the camera-to-subject line the camera stands (1 = where
  // the shot wants it), eased so a ruin passing in front never jolts it.
  private pull = { at: 1, rate: 0 };
  // Height added to clear a ridge in the line of sight, eased the same way.
  private lift = { at: 0, rate: 0 };
  private step = { dt: 0, cut: true };

  constructor(
    private enclosed: boolean,
    seed = 1,
  ) {
    this.next = random(seed);
    this.shot = this.plan(0, enclosed ? "shoulder" : "establish");
  }

  private plan(start: number, kind?: ShotKind): Shot {
    const previous = this.shot as Shot | undefined;
    const pick =
      kind ??
      (() => {
        const choices = this.enclosed ? ["shoulder" as const] : openShots.filter((k) => k !== previous?.kind);
        return choices[Math.floor(this.next() * choices.length)];
      })();
    const [lo, hi] = lengths[pick];
    // Alternate sides from shot to shot, so both armies get their turn.
    const team: ShowTeam = previous ? other(previous.team) : this.next() < 0.5 ? "blue" : "red";
    this.count++;
    return {
      kind: pick,
      start,
      length: lo + (hi - lo) * this.next(),
      team,
      turn: this.next() < 0.5 ? 1 : -1,
      angle: this.next() * Math.PI * 2,
    };
  }

  /** Opacity of the black dip at a cut: 1 at the cut, 0 away from it. */
  dip(now: number) {
    if (this.count <= 1 && now < this.shot.start + this.shot.length - showcaseRules.dip) return 0;
    const sinceCut = now - this.shot.start,
      toCut = this.shot.start + this.shot.length - now;
    const near = Math.min(this.count > 1 ? sinceCut : Infinity, toCut);
    return clamp(1 - near / showcaseRules.dip, 0, 1);
  }

  /** The camera for this moment. `dt` is the real time since the last frame. */
  frame(scene: ShowcaseScene, now: number, dt = now - this.lastTime): FilmShot {
    this.lastTime = now;
    let cut = this.camera === null;
    if (now >= this.shot.start + this.shot.length) {
      this.shot = this.plan(now);
      this.held = null;
      cut = true;
    }
    const shot = this.shot;
    const target = hotspot(scene, shot.team, now) ?? this.focus ?? { x: 0, y: scene.ground(0, 0) || 0, z: 0 };
    if (cut || !this.focus) this.focus = { ...target };
    else {
      const k = 1 - Math.exp(-Math.max(0, dt) / showcaseRules.focusLag);
      this.focus = {
        x: this.focus.x + (target.x - this.focus.x) * k,
        y: this.focus.y + (target.y - this.focus.y) * k,
        z: this.focus.z + (target.z - this.focus.z) * k,
      };
    }
    if (shot.kind === "shoulder" && shot.subject === undefined) shot.subject = this.chooseSubject(scene, shot.team);
    this.step = { dt: Math.max(0, dt), cut };
    const desired = this.place(scene, shot, this.focus, clamp((now - shot.start) / shot.length, 0, 1), dt, cut);
    if (cut || !this.camera) this.camera = desired;
    else {
      const k = 1 - Math.exp(-Math.max(0, dt) / showcaseRules.cameraLag),
        c = this.camera;
      this.camera = {
        x: c.x + (desired.x - c.x) * k,
        y: c.y + (desired.y - c.y) * k,
        z: c.z + (desired.z - c.z) * k,
        tx: c.tx + (desired.tx - c.tx) * k,
        ty: c.ty + (desired.ty - c.ty) * k,
        tz: c.tz + (desired.tz - c.tz) * k,
        fov: c.fov + (desired.fov - c.fov) * k,
      };
    }
    // Easing between two good places can still dip into a hillside.
    const g = this.enclosed ? Number.NaN : scene.ground(this.camera.x, this.camera.z);
    if (Number.isFinite(g)) this.camera.y = Math.max(this.camera.y, g + 1.4);
    return { ...this.camera };
  }

  // The soldier to ride with: one of the side's leaders, not already at
  // bayonet range, so the shot looks ahead at the enemy.
  private chooseSubject(scene: ShowcaseScene, team: ShowTeam) {
    const distances = contactDistances(scene.soldiers);
    const front = frontOf(scene, team, distances) ?? frontOf(scene, other(team), distances);
    const pool = front?.leaders.filter((s) => distances.get(s.id)! > 8) ?? [];
    const pick = (pool.length ? pool : (front?.leaders ?? []))[Math.floor(this.next() * Math.max(1, pool.length))];
    if (pick) this.subjectYaw = pick.yaw;
    return pick?.id;
  }

  private place(scene: ShowcaseScene, shot: Shot, f: V3, u: number, dt: number, cut: boolean): FilmShot {
    const own = scene.spawn[shot.team],
      enemy = scene.spawn[other(shot.team)];
    let ax = enemy.x - own.x,
      az = enemy.z - own.z;
    const len = Math.hypot(ax, az) || 1;
    ax /= len;
    az /= len;
    // Across the front, and the way this shot travels along it.
    const lx = -az * shot.turn,
      lz = ax * shot.turn;
    const base = (x: number, z: number) => {
      const g = scene.ground(x, z);
      return Number.isFinite(g) ? g : f.y;
    };
    const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number, fov: number, anchor?: V3) =>
      anchor
        ? this.settle(scene, { x, y, z, tx, ty, tz, fov }, anchor)
        : compose(this.settle(scene, { x, y, z, tx, ty, tz, fov }, { x: tx, y: ty, z: tz }));
    switch (shot.kind) {
      case "establish": {
        // High and wide from the attacker's rear quarter, slowly coming in.
        const d = 62 - 16 * ease(u),
          h = 32 - 9 * ease(u),
          a = 0.55 * shot.turn;
        const dx = -(ax * Math.cos(a) - az * Math.sin(a)),
          dz = -(az * Math.cos(a) + ax * Math.sin(a));
        const x = f.x + dx * d,
          z = f.z + dz * d;
        return look(x, base(x, z) + h, z, f.x, f.y + 2, f.z, 48);
      }
      case "crane": {
        const a = shot.angle + shot.turn * 0.035 * u * shot.length,
          d = 34;
        const x = f.x + Math.cos(a) * d,
          z = f.z + Math.sin(a) * d;
        return look(x, Math.max(base(x, z), f.y) + 15 - 3 * u, z, f.x, f.y + 1.5, f.z, 50);
      }
      case "track": {
        // Low behind the side's leading men, moving along the line.
        const along = -9 + 18 * ease(u),
          back = 15;
        const x = f.x - ax * back + lx * along,
          z = f.z - az * back + lz * along;
        return look(x, base(x, z) + 2.6, z, f.x + lx * 3 + ax * 6, f.y + 1.3, f.z + lz * 3 + az * 6, 52);
      }
      case "sweep": {
        const along = -30 + 60 * u,
          back = 24;
        const x = f.x - ax * back + lx * along,
          z = f.z - az * back + lz * along;
        return look(x, Math.max(base(x, z), f.y) + 11, z, f.x + lx * (along * 0.3), f.y + 1, f.z + lz * (along * 0.3), 50);
      }
      case "shoulder": {
        const s = scene.soldiers.find((p) => p.id === shot.subject);
        if (!s || s.hp <= 0) {
          // He fell: the camera stays where it was and looks on.
          if (!this.held && this.camera) this.held = { ...this.camera };
          if (this.held) return { ...this.held };
          const x = f.x - ax * 6,
            z = f.z - az * 6;
          return look(x, base(x, z) + 2.4, z, f.x, f.y + 1.2, f.z, 56);
        }
        // Follow his heading, smoothed: men turn faster than a camera should.
        const k = cut ? 1 : 1 - Math.exp(-Math.max(0, dt) / 1.1);
        let turn = s.yaw - this.subjectYaw;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        this.subjectYaw += turn * k;
        // A soldier at yaw 0 faces -z (src/simulation.ts aims the same way).
        const forward = { x: Math.sin(this.subjectYaw), z: -Math.cos(this.subjectYaw) };
        const right = { x: Math.cos(this.subjectYaw), z: Math.sin(this.subjectYaw) };
        // The camera rides off his left shoulder, so he stands right of centre,
        // clear of the title on the left of the page.
        const back = this.enclosed ? 3.1 : 4.4,
          up = this.enclosed ? 1.6 : 1.85,
          side = this.enclosed ? -0.5 : -1.3;
        const x = s.x - forward.x * back + right.x * side,
          z = s.z - forward.z * back + right.z * side;
        const head = { x: s.x, y: s.y + 1.6, z: s.z };
        return look(
          x,
          s.y + up,
          z,
          s.x + forward.x * 18 + right.x * side,
          s.y + 1.45,
          s.z + forward.z * 18 + right.z * side,
          this.enclosed ? 62 : 56,
          head,
        );
      }
    }
  }

  // A critically damped spring towards `goal`: it gathers speed and settles
  // without a kick at either end. Quicker when the view is blocked (`urgent`).
  private glide(state: { at: number; rate: number }, goal: number, urgent: boolean) {
    const { dt, cut } = this.step;
    if (cut) {
      state.at = goal;
      state.rate = 0;
      return goal;
    }
    const w = 2.2 / (urgent ? showcaseRules.pullIn : showcaseRules.pullOut);
    // Solved exactly, so any frame time is stable.
    const c1 = state.at - goal,
      c2 = state.rate + w * c1,
      e = Math.exp(-w * dt);
    state.at = goal + (c1 + c2 * dt) * e;
    state.rate = (c2 - w * (c1 + c2 * dt)) * e;
    return state.at;
  }

  // Keep the camera out of walls, roofs and hills, and inside the battlefield,
  // with a clear view of what it films.
  private settle(scene: ShowcaseScene, c: FilmShot, anchor: V3): FilmShot {
    const reach = { x: scene.extent.x + 40, z: scene.extent.z + 40 };
    c.x = clamp(c.x, -reach.x, reach.x);
    c.z = clamp(c.z, -reach.z, reach.z);
    const span = Math.hypot(c.x - anchor.x, c.y - anchor.y, c.z - anchor.z) || 1;
    // On wide shots, look past the edges of the lens as well as its middle,
    // so a wall or tree just beside the camera counts too.
    let blocked = scene.ray(anchor, c);
    if (!this.enclosed && span > 8) {
      const fx = (c.x - anchor.x) / span,
        fz = (c.z - anchor.z) / span,
        flat = Math.hypot(fx, fz) || 1;
      const sx = (-fz / flat) * 0.8,
        sz = (fx / flat) * 0.8;
      for (const [ox, oy, oz] of [
        [sx, 0, sz],
        [-sx, 0, -sz],
        [0, 0.6, 0],
      ])
        blocked = Math.min(blocked, scene.ray(anchor, { x: c.x + ox, y: c.y + oy, z: c.z + oz }));
    }
    // Stop well short of the wall or branches, not on them.
    let t = blocked < 1 ? Math.max(0.12, blocked - (this.enclosed ? 0.45 : 1.2) / span) : 1;
    if (!this.enclosed) {
      // Out in the open, glide in and out rather than snap: a moment's
      // glimpse of a wall is better than the camera jumping at it.
      t = this.glide(this.pull, t, t < this.pull.at);
    }
    if (t < 1) {
      c.x = anchor.x + (c.x - anchor.x) * t;
      c.y = anchor.y + (c.y - anchor.y) * t;
      c.z = anchor.z + (c.z - anchor.z) * t;
    }
    if (this.enclosed) {
      // In a passage, keep an arm's length from the walls either side and the roof.
      let dx = c.tx - c.x,
        dz = c.tz - c.z;
      const n = Math.hypot(dx, dz) || 1;
      dx /= n;
      dz /= n;
      const room = 0.7;
      for (const [rx, rz] of [
        [-dz, dx],
        [dz, -dx],
      ]) {
        const f = scene.ray(c, { x: c.x + rx * room, y: c.y, z: c.z + rz * room });
        if (f < 1) {
          c.x -= rx * room * (1 - f);
          c.z -= rz * room * (1 - f);
        }
      }
      const up = scene.ray(c, { x: c.x, y: c.y + 0.45, z: c.z });
      if (up < 1) c.y -= 0.45 * (1 - up);
      return c;
    }
    const g = scene.ground(c.x, c.z);
    if (!Number.isFinite(g)) return c;
    c.y = Math.max(c.y, g + 1.4);
    // Lift over a ridge between the camera and the subject.
    let lift = 0;
    for (let i = 1; i < 8; i++) {
      const s = i / 8,
        x = c.x + (c.tx - c.x) * s,
        z = c.z + (c.tz - c.z) * s;
      const y = c.y + lift * (1 - s) + (c.ty - c.y - lift) * s,
        h = scene.ground(x, z);
      if (Number.isFinite(h) && h + 0.8 > y) lift += (h + 0.8 - y) / (1 - s);
    }
    c.y += this.glide(this.lift, Math.min(lift, 25), lift > this.lift.at);
    return c;
  }
}
