// How a cloak moves: two strings of three points hang from the shoulder
// blades, pulled by gravity, held back by the air and pushed off the legs and
// the ground. The vertex shader (src/cloak-shader.ts) bends the whole cloth
// along them, so a man's cloak costs the page six points and no vertices.
// Render-only; nothing here allocates once a cloak exists.

/** Where the strings hang from and how they rest, in the upper body's space (metres; -z is the front). */
export const cloakChain = {
  points: 3,
  /** Half the distance between the strings. */
  half: 0.28,
  top: 0.3,
  /** Behind the spine: on the cloth's own back sheet. */
  back: 0.2,
  /** How much farther back it hangs at each point down. */
  drape: 0.022,
};

export const cloakRules = {
  gravity: 9.8,
  /** Pull of the air on the cloth per metre a second of difference. */
  drag: 1.15,
  /** The most the air can pull, metres a second squared: past it the cloth spills the wind. */
  gust: 8.5,
  /** How far below the shoulders each point must hang, as a share of its length: heavy cloth never stands up. */
  heavy: 0.55,
  /** Metres a second the wind blows at strength 1. */
  windSpeed: 3,
  /** How fast swinging dies away, per second. */
  damping: 0.5,
  /** Longest step; more time than `forget` and the cloak is hung afresh. */
  step: 1 / 45,
  maxSteps: 4,
  forget: 0.5,
  /** Metres the shoulders may jump in a frame before the cloak is hung afresh. */
  jump: 1.2,
  rounds: 3,
  /** The cloth's distance from the bones of the leg. */
  leg: 0.15,
  /** Behind the spine at each point: clear of the belt and what hangs on it. */
  clear: [0.25, 0.285, 0.22],
  /** How far each point may swing to a side: near the hips the kit holds the cloth. */
  aside: [0.04, 0.12, 0.3],
  /** Lying down the cloth settles along his back: how fast, per second, with him flat. */
  settle: 14,
  /** Seconds after a fallen man has stopped moving when his cloak begins to come to rest, and when it has. */
  rest: { from: 0.3, to: 1.3 },
};

export interface CloakState {
  /** Left string's three points, then the right's: x, y, z in the world. */
  at: Float32Array;
  speed: Float32Array;
  before: Float32Array;
  /** Shoulders last frame, to spot a respawn. */
  x: number;
  y: number;
  z: number;
  hung: boolean;
  /** How hard the cloth flutters, 0..1, eased. */
  flutter: number;
  clock: number;
  /** Seconds a fallen man has lain still (settleCloak). */
  still: number;
}

export const newCloak = (seed = 0): CloakState => ({
  at: new Float32Array(18),
  speed: new Float32Array(18),
  before: new Float32Array(18),
  x: 0,
  y: 0,
  z: 0,
  hung: false,
  flutter: 0,
  clock: (seed * 1.37) % 7,
  still: 0,
});

export interface CloakSurroundings {
  windX: number;
  windZ: number;
  /** The ground under the man. */
  ground: number;
  /** The ground anywhere, for one lying down; undefined on his feet. */
  groundAt?: (x: number, z: number) => number;
  /** Hip, knee and ankle of the left leg, then of the right: x, y, z in the world. Undefined when unknown. */
  legs?: Float32Array;
}

const anchors = new Float32Array(6);
/** The two shoulder points in the world, from the upper body's matrix (column-major, 16). */
function hangFrom(m: ArrayLike<number>) {
  for (let i = 0; i < 2; i++) {
    const x = i ? cloakChain.half : -cloakChain.half,
      y = cloakChain.top,
      z = cloakChain.back;
    for (let a = 0; a < 3; a++) anchors[i * 3 + a] = m[a] * x + m[4 + a] * y + m[8 + a] * z + m[12 + a];
  }
}

/** Hangs the cloak at rest down the wearer's back. */
export function hangCloak(c: CloakState, m: ArrayLike<number>, link: number) {
  hangFrom(m);
  for (let i = 0; i < 2; i++)
    for (let k = 0; k < 3; k++)
      for (let a = 0; a < 3; a++)
        c.at[i * 9 + k * 3 + a] = anchors[i * 3 + a] - m[4 + a] * link * (k + 1) + m[8 + a] * cloakChain.drape * (k + 1);
  c.speed.fill(0);
  c.hung = true;
}

/** Pushes a point off the bone from a to b, toward the wearer's back. */
function offBone(at: Float32Array, o: number, legs: Float32Array, a: number, b: number, bx: number, by: number, bz: number) {
  const ax = legs[a],
    ay = legs[a + 1],
    az = legs[a + 2],
    dx = legs[b] - ax,
    dy = legs[b + 1] - ay,
    dz = legs[b + 2] - az;
  const along = ((at[o] - ax) * dx + (at[o + 1] - ay) * dy + (at[o + 2] - az) * dz) / Math.max(1e-5, dx * dx + dy * dy + dz * dz);
  if (along < -0.1 || along > 1.1) return;
  const t = along < 0 ? 0 : along > 1 ? 1 : along;
  // Only how far behind the bone it is counts: the cloth spans both legs.
  const behind = (at[o] - ax - dx * t) * bx + (at[o + 1] - ay - dy * t) * by + (at[o + 2] - az - dz * t) * bz,
    push = cloakRules.leg - behind;
  if (push <= 0) return;
  at[o] += bx * push;
  at[o + 1] += by * push;
  at[o + 2] += bz * push;
}

/** Lifts a point onto the bone from a to the next joint, where it lies across one. */
function overBone(at: Float32Array, o: number, legs: Float32Array, a: number, radius: number) {
  const dx = legs[a + 3] - legs[a],
    dz = legs[a + 5] - legs[a + 2],
    along = ((at[o] - legs[a]) * dx + (at[o + 2] - legs[a + 2]) * dz) / Math.max(1e-5, dx * dx + dz * dz),
    t = along < 0 ? 0 : along > 1 ? 1 : along,
    x = at[o] - legs[a] - dx * t,
    z = at[o + 2] - legs[a + 2] - dz * t,
    over = radius * radius - x * x - z * z;
  if (over <= 0) return;
  const top = legs[a + 1] + (legs[a + 4] - legs[a + 1]) * t + Math.sqrt(over);
  if (at[o + 1] < top) at[o + 1] = top;
}

const lain = new Float32Array(18);
/** Moves the cloak of a fallen man: once he lies still it comes to rest within moments, and stays as it lies. */
export function settleCloak(c: CloakState, m: ArrayLike<number>, link: number, s: CloakSurroundings, dt: number) {
  const moved = Math.abs(m[12] - c.x) + Math.abs(m[13] - c.y) + Math.abs(m[14] - c.z);
  c.still = moved > 0.15 * dt ? 0 : c.still + dt;
  const { from, to } = cloakRules.rest,
    free = Math.min(1, Math.max(0, (to - c.still) / (to - from)));
  if (c.hung && free === 0) {
    c.flutter = 0;
    return;
  }
  lain.set(c.at);
  const held = c.hung;
  moveCloak(c, m, link, s, dt);
  if (!held || free === 1) return;
  for (let i = 0; i < 18; i++) {
    c.at[i] = lain[i] + (c.at[i] - lain[i]) * free;
    c.speed[i] *= free;
  }
  c.flutter *= free;
}

/**
 * Moves a cloak on by `dt` seconds. `m` is the wearer's upper body in the
 * world (column-major, unscaled) and `link` the length of cloth between points.
 */
export function moveCloak(c: CloakState, m: ArrayLike<number>, link: number, s: CloakSurroundings, dt: number) {
  const moved = Math.abs(m[12] - c.x) + Math.abs(m[13] - c.y) + Math.abs(m[14] - c.z);
  c.x = m[12];
  c.y = m[13];
  c.z = m[14];
  if (!c.hung || dt > cloakRules.forget || moved > cloakRules.jump) hangCloak(c, m, link);
  if (dt <= 0) return;
  hangFrom(m);
  const { at, speed, before } = c,
    steps = Math.min(cloakRules.maxSteps, Math.max(1, Math.ceil(dt / cloakRules.step))),
    h = Math.min(dt / steps, cloakRules.step * 2),
    width = cloakChain.half * 2,
    floor = s.ground + 0.025,
    // 0 upright or bent forward, 1 lying down: his weight and the ground hold the cloth to him.
    lies = Math.min(1, Math.max(0, (0.6 - m[5]) / 0.4)),
    hold = lies > 0 ? 1 - Math.exp(-cloakRules.settle * lies * h) : 0,
    // Head down over his knees, keeping it from his neck would hold it up in the air like a tent: it falls instead.
    level = Math.min(1, Math.max(0, 1 + m[5] * 2)),
    // On his side, the upper half of it slides down behind him.
    spread = 1 - m[1] * m[1] * lies,
    keep = Math.exp(-(cloakRules.damping + 6 * lies) * h);
  c.clock += dt;
  let rush = 0;
  for (let n = 0; n < steps; n++) {
    for (let i = 0; i < 2; i++)
      for (let k = 0; k < 3; k++) {
        const o = i * 9 + k * 3,
          rx = s.windX - speed[o],
          ry = -speed[o + 1],
          rz = s.windZ - speed[o + 2],
          air = Math.sqrt(rx * rx + ry * ry + rz * rz);
        if (k === 2) rush = Math.max(rush, air);
        // The air never holds still: a slow uneven shove, stronger the faster it goes by.
        const pull = air * cloakRules.drag > cloakRules.gust ? cloakRules.gust / air : cloakRules.drag,
          shove = Math.min(air, 6) * 0.55 * Math.sin(c.clock * (3.1 + k * 0.9) + i * 1.9 + k);
        before[o] = at[o];
        before[o + 1] = at[o + 1];
        before[o + 2] = at[o + 2];
        speed[o] = (speed[o] + (rx * pull + m[8] * shove) * h) * keep;
        speed[o + 1] = (speed[o + 1] + (ry * pull * 0.6 - cloakRules.gravity) * h) * keep;
        speed[o + 2] = (speed[o + 2] + (rz * pull + m[10] * shove) * h) * keep;
        at[o] += speed[o] * h;
        at[o + 1] += speed[o + 1] * h;
        at[o + 2] += speed[o + 2] * h;
        const high = anchors[i * 3 + 1] - link * (k + 1) * cloakRules.heavy * (1 - lies);
        if (lies < 1 && at[o + 1] > high) at[o + 1] += (high - at[o + 1]) * 0.6;
        if (hold > 0) {
          // Never bunched up at his neck, and spread across him; how it drops is the weight's affair.
          const dx = anchors[i * 3] - at[o],
            dy = anchors[i * 3 + 1] - at[o + 1],
            dz = anchors[i * 3 + 2] - at[o + 2],
            down = Math.min(0, dx * m[4] + dy * m[5] + dz * m[6] - link * (k + 1) * 0.92) * hold * level,
            across = (dx * m[0] + dy * m[1] + dz * m[2]) * hold * spread;
          for (let a = 0; a < 3; a++) at[o + a] += m[4 + a] * down + m[a] * across;
        }
      }
    for (let round = 0; round < cloakRules.rounds; round++) {
      // The cloth keeps its width between the strings.
      for (let k = 0; k < 3; k++) {
        const l = k * 3,
          r = 9 + k * 3,
          dx = at[r] - at[l],
          dy = at[r + 1] - at[l + 1],
          dz = at[r + 2] - at[l + 2],
          d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5,
          pull = ((d - width) / d) * 0.5;
        at[l] += dx * pull;
        at[l + 1] += dy * pull;
        at[l + 2] += dz * pull;
        at[r] -= dx * pull;
        at[r + 1] -= dy * pull;
        at[r + 2] -= dz * pull;
      }
      for (let i = 0; i < 2; i++)
        for (let k = 0; k < 3; k++) {
          const o = i * 9 + k * 3;
          // Never in front of his back...
          const lx = at[o] - m[12],
            ly = at[o + 1] - m[13],
            lz = at[o + 2] - m[14],
            up = lx * m[4] + ly * m[5] + lz * m[6],
            back = lx * m[8] + ly * m[9] + lz * m[10],
            across = lx * m[0] + ly * m[1] + lz * m[2] - (i ? cloakChain.half : -cloakChain.half),
            room = cloakRules.aside[k],
            aside = (across > room ? room - across : across < -room ? -room - across : 0) * spread,
            clear = cloakRules.clear[k] * (1 - 0.3 * lies),
            short = up > (lies > 0 ? -0.2 : -0.35) && back < clear ? clear - back : 0;
          at[o] += m[8] * short + m[0] * aside;
          at[o + 1] += m[9] * short + m[1] * aside;
          at[o + 2] += m[10] * short + m[2] * aside;
          // ...nor through his legs...
          if (s.legs && k > 0) {
            const leg = i * 9;
            if (lies > 0.3) {
              for (let j = 0; j < 4; j++) overBone(at, o, s.legs, (j >> 1) * 9 + (j & 1) * 3, 0.13);
            } else {
              offBone(at, o, s.legs, leg, leg + 3, m[8], m[9], m[10]);
              offBone(at, o, s.legs, leg + 3, leg + 6, m[8], m[9], m[10]);
            }
          }
          // ...nor longer than it was cut.
          const up3 = k ? o - 3 : -1,
            px = k ? at[up3] : anchors[i * 3],
            py = k ? at[up3 + 1] : anchors[i * 3 + 1],
            pz = k ? at[up3 + 2] : anchors[i * 3 + 2],
            dx = at[o] - px,
            dy = at[o + 1] - py,
            dz = at[o + 2] - pz,
            d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5,
            off = (d - link) / d,
            share = k ? 0.35 : 0;
          if (k) {
            at[up3] += dx * off * share;
            at[up3 + 1] += dy * off * share;
            at[up3 + 2] += dz * off * share;
          }
          at[o] -= dx * off * (1 - share);
          at[o + 1] -= dy * off * (1 - share);
          at[o + 2] -= dz * off * (1 - share);
        }
    }
    for (let i = 0; i < 2; i++)
      for (let k = 0; k < 3; k++) {
        const o = i * 9 + k * 3,
          low = s.groundAt ? s.groundAt(at[o], at[o + 2]) + 0.03 : floor;
        const drags = at[o + 1] < low;
        if (drags) at[o + 1] = low;
        // Dragging on the ground, the cloth stays where it lies.
        const grip = drags ? 0.4 : 1;
        for (let a = 0; a < 3; a++) {
          const v = ((at[o + a] - before[o + a]) / h) * grip;
          speed[o + a] = v > 14 ? 14 : v < -14 ? -14 : v;
        }
        // Pushed off the legs of a man lying down it only comes to rest on them: with any speed from that it kept on hopping.
        if (speed[o + 1] > 0) speed[o + 1] *= 1 - lies;
      }
  }
  // A point that is nowhere would stay so for the rest of his life, and some graphics cards draw it as a sheet up to the sky.
  let sum = rush;
  for (let i = 0; i < 18; i++) sum += at[i];
  if (!Number.isFinite(sum)) {
    hangCloak(c, m, link);
    return;
  }
  const target = Math.min(1, rush / 7);
  c.flutter += (target - c.flutter) * (1 - Math.exp(-5 * dt));
}
