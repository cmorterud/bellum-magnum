// Rounds and shells in flight, and the wake each leaves in the air: a pale
// thread behind a bullet (plainer behind the player's own), an ember line and a ribbon of smoke behind a
// tracer, a churned grey trail behind a shell. A wake is one straight ribbon
// worked out from where its round is, how fast it goes and how long ago each
// point of the line was passed, so it costs one quad a round, no particles,
// and hangs for a moment after the round has struck.
import type { FxQuads } from "./engine/render/fx-quads";
import type { V3 } from "./engine/vec";
import { flashFrames, smokeFrames } from "./muzzle-blast";

export type StreakKind = "tracer" | "own" | "ball" | "snap" | "shell" | "shot";
// A streak drawn this frame only: a round or shell in flight.
// `width` thickens it (a far shell is drawn wider so it stays a visible speck).
export type Streak = {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  length: number;
  kind: StreakKind;
  width?: number;
  // Rounds with an id leave a wake: metres a second, and metres flown so far.
  id?: number;
  speed?: number;
  flown?: number;
};

// How rounds show in flight: a hot orange streak and head in a thin dark rim.
// The rim is what shows against a pale sky, the fire against dark ground. A
// streak is `width` metres across close up and never under `minAngle` radians
// (0.0013 is a pixel at 1080p), so every shot can be followed to where it
// lands; `head` is how many times wider its bright point is, and `rim` the
// radians its dark edge adds. The player's own is by far the plainest: he
// sees it from behind, as little but its head.
export const roundRules = {
  own: { width: 0.05, minAngle: 0.006, head: 2.1, rim: 0.0045 },
  tracer: { width: 0.05, minAngle: 0.004, head: 1.8, rim: 0.0035 },
  ball: { width: 0.03, minAngle: 0.0032, head: 1.6, rim: 0.0035 },
  snap: { width: 0.045, minAngle: 0.0032, head: 1.6, rim: 0.0035 },
};

export interface WakeLook {
  /** Seconds the air stays marked behind the round. */
  life: number;
  /** Metres across at the round and where the wake dies. */
  from: number;
  to: number;
  alpha: number;
  /** Grey, 0 to 1 on screen. */
  shade: number;
  /** Never thinner than this many radians across. */
  minAngle: number;
}
export const wakeLooks: Record<StreakKind, WakeLook> = {
  own: { life: 0.45, from: 0.05, to: 0.16, alpha: 0.5, shade: 0.97, minAngle: 0.0022 },
  ball: { life: 0.3, from: 0.04, to: 0.13, alpha: 0.3, shade: 0.93, minAngle: 0.0016 },
  snap: { life: 0.36, from: 0.04, to: 0.18, alpha: 0.34, shade: 0.95, minAngle: 0.0014 },
  tracer: { life: 0.85, from: 0.06, to: 0.3, alpha: 0.26, shade: 0.84, minAngle: 0.0018 },
  shot: { life: 1.3, from: 0.22, to: 1.3, alpha: 0.62, shade: 0.84, minAngle: 0.003 },
  shell: { life: 0.9, from: 0.24, to: 1.1, alpha: 0.5, shade: 0.8, minAngle: 0.003 },
};
/** Bullets, falling shells, gun shells and the batteries' flights each count their own ids; so do the two that leave trails. */
export const wakeId = {
  round: (id: number) => id * 4,
  shell: (id: number) => id * 4 + 1,
  gun: (id: number) => id * 4 + 2,
  battery: (id: number) => id * 4 + 3,
  bomb: (id: number) => id * 4,
  mortar: (id: number) => id * 4 + 1,
};
// Rounds in flight and just landed, at most; past it the newest leave none.
export const wakeCap = 260;
const nearWake = 2.5;
/** The smoke of a burning fuse behind a hand bomb, and of a bomb shot from a cup or a tube. */
export const fuseTrail: WakeLook = { life: 0.7, from: 0.03, to: 0.15, alpha: 0.45, shade: 0.9, minAngle: 0.002 };
export const firedTrail: WakeLook = { life: 1.1, from: 0.05, to: 0.3, alpha: 0.45, shade: 0.84, minAngle: 0.0024 };
// Metres between a trail's points, and the most it keeps.
const trailStep = 0.7,
  trailPoints = 40;
/** Quads set aside for them. */
export const trailRoom = 600;

type Wake = {
  look: WakeLook;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  speed: number;
  flown: number;
  since: number;
};
const lin = (c: number) => Math.max(0, c) ** 2.2;
const distance = (a: V3, b: V3) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
const behind = (s: Streak, metres: number) => ({ x: s.x - s.dx * metres, y: s.y - s.dy * metres, z: s.z - s.dz * metres });

export class RoundWakes {
  private wakes = new Map<number, Wake>();
  get size() {
    return this.wakes.size;
  }
  /** Carries the wakes on `dt` seconds and ties them to this frame's rounds. */
  advance(dt: number, streaks: readonly Streak[], wind: { x: number; z: number }) {
    this.advanceTrails(dt, wind);
    for (const [id, w] of this.wakes) {
      w.since += dt;
      w.x += wind.x * dt;
      w.z += wind.z * dt;
      if (w.since >= w.look.life) this.wakes.delete(id);
    }
    for (const s of streaks) {
      if (s.id === undefined || !s.speed) continue;
      const w = this.wakes.get(s.id);
      if (w) {
        // A near miss marks the air harder once it has gone by.
        w.look = wakeLooks[s.kind];
        w.x = s.x;
        w.y = s.y;
        w.z = s.z;
        w.dx = s.dx;
        w.dy = s.dy;
        w.dz = s.dz;
        w.speed = s.speed;
        w.flown = s.flown ?? Infinity;
        w.since = 0;
      } else if (this.wakes.size < wakeCap)
        this.wakes.set(s.id, {
          look: wakeLooks[s.kind],
          x: s.x,
          y: s.y,
          z: s.z,
          dx: s.dx,
          dy: s.dy,
          dz: s.dz,
          speed: s.speed,
          flown: s.flown ?? Infinity,
          since: 0,
        });
    }
  }
  /** Runs a round's wake on to where it struck: it is gone before it is drawn there. */
  end(id: number, at: V3) {
    const w = this.wakes.get(id);
    if (!w) return;
    const on = (at.x - w.x) * w.dx + (at.y - w.y) * w.dy + (at.z - w.z) * w.dz;
    // One frame's flight at most: a round that skipped or went through is another matter.
    if (on <= 0 || on > w.speed / 12) return;
    w.x += w.dx * on;
    w.y += w.dy * on;
    w.z += w.dz * on;
    w.flown += on;
  }
  write(smoke: FxQuads, eye: V3, shade: V3) {
    this.writeTrails(smoke, eye, shade);
    for (const w of this.wakes.values()) {
      const { life, from, to, alpha, minAngle } = w.look;
      // The tail is where the round was `life` ago, or the muzzle.
      const length = Math.min(w.flown, w.speed * (life - w.since));
      if (length <= 0.05) continue;
      const tail = { x: w.x - w.dx * length, y: w.y - w.dy * length, z: w.z - w.dz * length };
      if (!smoke.inView((w.x + tail.x) / 2, (w.y + tail.y) / 2, (w.z + tail.z) / 2, length / 2 + to)) continue;
      const headAge = w.since / life,
        tailAge = Math.min(1, headAge + length / w.speed / life);
      // Air right at the eye would draw a beam across the screen: a wake that
      // goes by within a couple of metres is thinner and fainter there.
      const along = Math.max(0, Math.min(length, (eye.x - tail.x) * w.dx + (eye.y - tail.y) * w.dy + (eye.z - tail.z) * w.dz)),
        gone = Math.min(1, distance({ x: tail.x + w.dx * along, y: tail.y + w.dy * along, z: tail.z + w.dz * along }, eye) / nearWake);
      const width = (age: number, at: V3) => Math.max((from + (to - from) * Math.sqrt(age)) * gone, distance(at, eye) * minAngle);
      const tint = { x: lin(w.look.shade * shade.x), y: lin(w.look.shade * shade.y), z: lin(w.look.shade * shade.z) };
      smoke.ribbon(
        tail,
        w,
        width(tailAge, tail),
        width(headAge, w),
        smokeFrames.thread,
        tint,
        alpha * gone * (1 - tailAge),
        alpha * gone * (1 - headAge),
      );
    }
  }
  clear() {
    this.wakes.clear();
    this.trails.clear();
  }

  // Bombs thrown and lobbed curve too much for one straight line: their fuse
  // smoke runs through the last places they were.
  private trails = new Map<number, { look: WakeLook; points: { x: number; y: number; z: number; age: number }[] }>();
  /** Adds where a bomb is now to the smoke behind it. */
  trail(id: number, at: V3, look: WakeLook = fuseTrail) {
    let t = this.trails.get(id);
    if (!t) this.trails.set(id, (t = { look, points: [] }));
    const last = t.points[t.points.length - 1];
    if (last && distance(last, at) < 0.02) return;
    // The newest point rides with the bomb until it is far enough on to stay.
    const before = t.points[t.points.length - 2];
    if (last && before && distance(before, at) < trailStep) Object.assign(last, { x: at.x, y: at.y, z: at.z, age: 0 });
    else t.points.push({ x: at.x, y: at.y, z: at.z, age: 0 });
    if (t.points.length > trailPoints) t.points.shift();
  }
  private advanceTrails(dt: number, wind: { x: number; z: number }) {
    for (const [id, t] of this.trails) {
      for (const p of t.points) {
        p.age += dt;
        p.x += wind.x * dt * 0.6;
        p.z += wind.z * dt * 0.6;
        p.y += 0.15 * dt;
      }
      while (t.points.length && t.points[0].age >= t.look.life) t.points.shift();
      if (!t.points.length) this.trails.delete(id);
    }
  }
  private writeTrails(smoke: FxQuads, eye: V3, shade: V3) {
    for (const { look, points } of this.trails.values()) {
      const tint = { x: lin(look.shade * shade.x), y: lin(look.shade * shade.y), z: lin(look.shade * shade.z) };
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i];
        const width = (p: { x: number; y: number; z: number; age: number }) =>
            Math.max(look.from + (look.to - look.from) * Math.sqrt(p.age / look.life), distance(p, eye) * look.minAngle),
          alpha = (p: { age: number }) => look.alpha * (1 - p.age / look.life);
        smoke.ribbon(a, b, width(a), width(b), smokeFrames.thread, tint, alpha(a), alpha(b));
      }
    }
  }
}

const orange = { x: 1, y: lin(0.42), z: lin(0.1) },
  // Dim enough to stay orange: the glow material brightens it several times.
  ember = { x: 0.18, y: 0.055, z: 0 },
  heart = { x: 0.3, y: 0.17, z: 0.01 },
  ink = { x: lin(0.16), y: lin(0.12), z: lin(0.1) };

/** Draws this frame's rounds and shells into the fire and smoke quads. */
export function writeStreaks(streaks: readonly Streak[], fire: FxQuads, smoke: FxQuads, eye: V3) {
  for (const s of streaks) {
    const d = distance(s, eye);
    if (s.kind !== "shell" && s.kind !== "shot") {
      const look = roundRules[s.kind],
        w = Math.max(s.width ?? look.width, d * look.minAngle),
        head = w * look.head,
        tail = behind(s, s.length);
      const lit = flashFrames.spark,
        dark = smokeFrames.thread,
        edge = d * look.rim;
      if (smoke.ribbon(tail, s, w * 0.3 + edge, w + edge, dark, ink, 0, 0.9)) smoke.flat(dark);
      if (fire.glowRibbon(tail, s, w * 0.3, w, lit, ember, 1)) fire.flat(lit);
      // Three squares, each turned a little from the last, make a round enough point.
      for (const roll of [0, Math.PI / 6, Math.PI / 3]) {
        if (smoke.sprite(s.x, s.y, s.z, head + edge, head + edge, roll, dark, ink.x, ink.y, ink.z, 0.9)) smoke.flat(dark);
        if (fire.sprite(s.x, s.y, s.z, head, head, roll, lit, ember.x, ember.y, ember.z, 1)) fire.flat(lit);
      }
      if (fire.sprite(s.x, s.y, s.z, head * 0.4, head * 0.4, 0, lit, heart.x, heart.y, heart.z, 1)) fire.flat(lit);
    } else {
      // A dark shell body ahead of a hot shimmer: the shape of a shell
      // blurred along its flight, warm enough to pick out against the sky.
      const w = s.width ?? 1,
        shot = s.kind === "shot",
        body = Math.min(s.length, 0.9 * w);
      const tail = behind(s, s.length),
        base = behind(s, body);
      if (shot) fire.glowRibbon(tail, base, 0.12 * w, 0.44 * w, flashFrames.glow, orange, 0.8);
      else fire.glowRibbon(tail, base, 0.1 * w, 0.34 * w, flashFrames.glow, { x: lin(0.8), y: lin(0.45), z: lin(0.16) }, 0.35);
      // Nose and driving band: a solid dark dart, its base still glowing.
      smoke.axial(base.x, base.y, base.z, s.dx, s.dy, s.dz, body, 0.3 * w, smokeFrames.clod, lin(0.16), lin(0.15), lin(0.13), 1);
      fire.sprite(
        base.x,
        base.y,
        base.z,
        0.42 * w,
        0.42 * w,
        0,
        flashFrames.spark,
        shot ? 1 : 0.5,
        shot ? lin(0.75) : lin(0.4),
        shot ? lin(0.4) : lin(0.18),
        shot ? 1 : 0.5,
      );
    }
  }
}
