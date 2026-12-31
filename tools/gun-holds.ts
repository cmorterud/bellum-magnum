// Works out how the player's hands lie on each gun made in Blender, and writes
// src/gun-holds.json: `npm run holds`, after a gun or the hand has changed.
// One hand serves every gun. It is laid against the gun's own shape until the
// palm touches, then each finger closes joint by joint until it touches, and
// the thumb finds its way over the surface. The game only reads the answers.
// `npm run holds -- webley luger` does some; HOLDS_SAY=1 says more. Look at the
// result with `sectorRenderReview.range.round` (src/app/gun-range.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { type GunHoldNumbers, packHold } from "../src/gun-holds";
import { readGlb } from "../src/glb-read";
import { type Bend, gripFrame, type HandSide, type Skeleton, skeleton } from "../src/view-hand";
import { blenderGuns } from "../src/render/blender-guns";
import { Solid, type V } from "./solid";

const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** How a hand comes to a gun, in the gun's own frame: x to the right, y up, -z to the muzzle. */
interface Reach {
  /** A point the hand closes round: the middle of the wood there. */
  at: V;
  /** The way the fingers leave the wrist, and the way the palm faces. */
  along: V;
  palm: V;
  /** How far from the wrist, along the palm, the wood crosses it. */
  cross?: number;
  /** The way the thumb would like to lie: its three bones. */
  thumb: [V, V, V];
  /** The first finger goes to the trigger: the middle of the blade's front. */
  trigger?: V;
  /** How far each joint may bend. */
  most?: V;
}
interface Hold {
  bend: Bend;
  wrist: V;
  x: V;
  y: V;
  z: V;
}

/** Skin sinks in this much where it presses. */
const press = 0.0015;

export function solve(solid: Solid, side: HandSide, reach: Reach): Hold {
  const flip = side === "left" ? -1 : 1,
    frame = gripFrame(side, { along: reach.along, palm: reach.palm, hold: [0, 0, -(reach.cross ?? 0.066)], at: reach.at });
  const { x, y, z } = frame;
  let wrist = frame.wrist;
  const toGun = (p: V): V => add(add(add(wrist, x, p[0] * flip), y, p[1]), z, p[2]),
    toHand = (d: V): V => [dot(d, x) * flip, dot(d, y), dot(d, z)];
  /** How deep a ball of the hand is in the gun. */
  const deep = (p: V, r: number) => r - solid.at(toGun(p));
  const along = (a: V, b: V, ra: number, rb: number, from = 0) => {
    let most = -Infinity;
    for (let i = 0; i <= 6; i++) {
      const t = from + ((1 - from) * i) / 6;
      most = Math.max(most, deep(mix(a, b, t), ra + (rb - ra) * t));
    }
    return most;
  };
  const fingers: [number, number, number][] = [0, 1, 2, 3].map(() => [0, 0, 0]),
    lean = [0, 0, 0, 0];
  let thumb: [V, V, V] = reach.thumb.map((d) => toHand(unit(d))) as [V, V, V],
    nail: V = [-0.5, 0.6, 0.6];
  const bend = (): Bend => ({
    fingers: fingers as unknown as Bend["fingers"],
    thumb,
    nail,
    lean: [lean[0], lean[1], lean[2], lean[3]],
  });
  const bones = (): Skeleton => skeleton(bend());
  // Back off along the way the palm faces, then come in until it touches.
  const out = unit(y),
    palm = bones().palm.filter((_, i) => i < 9);
  const start = wrist;
  for (let d = 0.09; d > -0.05; d -= 0.0005) {
    wrist = add(start, out, d);
    if (Math.max(...palm.map((b) => along(b.a, b.b, b.ra, b.rb))) > press) break;
  }
  const most = reach.most ?? [78, 100, 58];
  const close = (f: number) => {
    for (let j = 0; j < 3; j++) {
      const least = j === 0 ? -8 : j === 1 ? 4 : Math.max(4, fingers[f][1] * 0.25);
      for (let a = least; a <= most[j]; a += 1) {
        fingers[f][j] = a;
        // What comes after it is half bent while this one closes, so that a wide thing is met by the whole finger.
        const b = bones().digits[f][j];
        if (along(b.a, b.b, b.ra, b.rb, j ? 0.35 : 0.5) > press) break;
      }
    }
  };
  for (let f = reach.trigger ? 1 : 0; f < 4; f++) close(f);
  if (reach.trigger) {
    let best = Infinity;
    const keep: [number, number, number, number] = [0, 0, 0, 0];
    const attempt = (a: number, b: number, c: number, s: number) => {
      fingers[0] = [a, b, c];
      lean[0] = s;
      const chain = bones().digits[0],
        tip = chain[2],
        pad = add(mix(tip.a, tip.b, 0.55), tip.back!, -tip.rb * 0.85),
        miss = Math.hypot(...add(toGun(pad), reach.trigger!, -1)),
        // Its first joint keeps clear of the stock; the last may touch the blade.
        inside = Math.max(
          0,
          along(chain[0].a, chain[0].b, chain[0].ra, chain[0].rb, 0.4) - press,
          along(chain[1].a, chain[1].b, chain[1].ra, chain[1].rb) - press,
        ),
        tipIn = Math.max(0, along(tip.a, tip.b, tip.ra, tip.rb) - 0.003);
      const cost = miss + inside * 3 + tipIn * 1.5 + Math.abs(s) * 0.00012 + Math.abs(c - b * 0.6) * 0.00006;
      if (cost < best) {
        best = cost;
        keep.splice(0, 4, a, b, c, s);
      }
    };
    for (let a = -8; a <= 80; a += 6)
      for (let b = 4; b <= 95; b += 7) for (let c = 4; c <= 60; c += 9) for (let s = -24; s <= 16; s += 5) attempt(a, b, c, s);
    for (const step of [3, 1.5, 1]) {
      const [a, b, c, s] = keep;
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++)
          for (let k = -2; k <= 2; k++)
            for (let l = -2; l <= 2; l++)
              attempt(
                Math.max(-9, a + i * step),
                Math.max(2, b + j * step),
                Math.max(2, c + k * step),
                Math.max(-26, Math.min(18, s + l * step)),
              );
    }
    fingers[0] = [keep[0], keep[1], keep[2]];
    lean[0] = keep[3];
    if (process.env.HOLDS_SAY) console.log("   trigger missed by", (best * 1000).toFixed(1), keep.map(Math.round).join(" "));
  }
  // The thumb, bone by bone: as near the way it would like as lets it lie on the surface.
  for (let i = 0; i < 3; i++) {
    const want = unit(reach.thumb[i]);
    let best = Infinity,
      kept = thumb[i];
    const before = i ? thumb[i - 1] : undefined;
    for (let a = -80; a <= 80; a += 4)
      for (let b = -80; b <= 80; b += 4) {
        const side1 = unit([want[1] || 0.001, -want[0], 0.001]),
          side2: V = [
            want[1] * side1[2] - want[2] * side1[1],
            want[2] * side1[0] - want[0] * side1[2],
            want[0] * side1[1] - want[1] * side1[0],
          ];
        const dir = unit(add(add(want, side1, Math.tan((a * Math.PI) / 190)), side2, Math.tan((b * Math.PI) / 190))),
          local = toHand(dir);
        const turn = before ? Math.acos(Math.max(-1, Math.min(1, dot(local, before)))) : 0;
        if (turn > (i === 1 ? 0.75 : 0.9)) continue;
        // The root keeps to what a thumb can do: out to the side and forward, never back.
        if (!i && (local[0] > -0.2 || local[2] > -0.15)) continue;
        thumb = thumb.map((d, k) => (k === i ? local : d)) as [V, V, V];
        const bone = bones().digits[4][i],
          depth = along(bone.a, bone.b, bone.ra, bone.rb, i ? 0.3 : 0.6),
          end = deep(bone.b, bone.rb);
        const off = Math.acos(Math.max(-1, Math.min(1, dot(dir, want))));
        const cost = off * 0.006 + Math.max(0, depth - press) * 6 + Math.max(0, -end) * (i ? 0.9 : 0.25) + turn * 0.002;
        if (cost < best) {
          best = cost;
          kept = local;
        }
      }
    thumb = thumb.map((d, k) => (k === i ? kept : d)) as [V, V, V];
  }
  // The nail looks away from what the thumb lies on.
  nail = toHand(solid.out(toGun(bones().digits[4][2].b)));
  return { bend: bend(), wrist, x, y, z };
}

/** How the hand lies: how deep each part is in the gun, in millimetres, for the eye. */
export function touches(solid: Solid, side: HandSide, hold: Hold) {
  const flip = side === "left" ? -1 : 1,
    toGun = (p: V): V => add(add(add(hold.wrist, hold.x, p[0] * flip), hold.y, p[1]), hold.z, p[2]),
    s = skeleton(hold.bend);
  const depth = (b: { a: V; b: V; ra: number; rb: number }) =>
    Math.max(...[0, 0.25, 0.5, 0.75, 1].map((t) => b.ra + (b.rb - b.ra) * t - solid.at(toGun(mix(b.a, b.b, t))))) * 1000;
  return { palm: Math.max(...s.palm.slice(0, 9).map(depth)), digits: s.digits.map((d) => d.map(depth)) };
}

const under = (z: number, y: number, more: Partial<Reach> = {}): Reach => ({
  at: [0, y, z],
  along: [0.74, 0.1, -0.66],
  palm: [0.3, 1, 0],
  cross: 0.07,
  thumb: [
    [-0.5, 0.75, -0.45],
    [-0.05, 0.5, -0.87],
    [0.05, 0.18, -0.98],
  ],
  ...more,
});
/** Round the small of the stock, from the right: the thumb over the top, the first finger at the trigger. */
const stock = (z: number, y: number, trigger: V, more: Partial<Reach> = {}): Reach => ({
  at: [0, y, z],
  along: [-0.36, -0.52, -0.77],
  palm: [-1, 0.1, 0.1],
  cross: 0.066,
  thumb: [
    [-0.5, 0.45, -0.62],
    [-0.95, 0, -0.3],
    [-0.75, -0.6, -0.3],
  ],
  trigger,
  ...more,
});
/** Round a grip that stands up, from the right and behind. */
const butt = (z: number, y: number, trigger: V, more: Partial<Reach> = {}): Reach => ({
  at: [0, y, z],
  along: [-0.1, 0, -0.99],
  palm: [-1, 0, -0.25],
  cross: 0.062,
  thumb: [
    [-0.55, 0.15, -0.8],
    [-0.6, -0.12, -0.78],
    [-0.2, -0.2, -0.96],
  ],
  trigger,
  ...more,
});
/** The left hand round a grip that stands up under the barrel. */
const post = (z: number, y: number, more: Partial<Reach> = {}): Reach => ({
  at: [0, y, z],
  along: [0.12, 0.1, -0.98],
  palm: [1, 0, -0.25],
  cross: 0.062,
  thumb: [
    [0.5, 0.5, -0.7],
    [0.6, 0.1, -0.75],
    [0.5, -0.1, -0.86],
  ],
  ...more,
});

interface Plan {
  left?: Reach;
  /** The left hand lies over the right one. */
  over?: Reach;
  right: Reach;
}
/** The left hand over the right one, round a pistol. */
const over = (z: number, y: number, more: Partial<Reach> = {}): Reach =>
  post(z, y, {
    along: [0.42, 0.12, -0.9],
    palm: [0.9, 0.1, -0.4],
    thumb: [
      [0.1, 0.6, -0.75],
      [0.05, 0.15, -0.98],
      [0.05, 0, -0.99],
    ],
    ...more,
  });
const mauser: Plan = { left: under(-0.17, 0.05), right: stock(0.232, 0.018, [0, -0.008, 0.145]) },
  berthier: Plan = { left: under(-0.17, 0.05), right: stock(0.23, 0.025, [0, -0.002, 0.142]) };
/** Where on each gun, read off its own shape. */
export const plans: Record<string, Plan> = {
  smle: { left: under(-0.17, 0.05), right: stock(0.236, 0.014, [0, -0.01, 0.136]) },
  gewehr98: mauser,
  kar98az: mauser,
  mauser1903: mauser,
  berthier,
  berthier_carbine: berthier,
  lebel: { left: under(-0.17, 0.05), right: stock(0.225, 0.028, [0, 0.003, 0.136]) },
  tankgewehr: { left: under(-0.3, 0.06), right: butt(0.217, -0.052, [0, -0.02, 0.158]) },
  webley: { over: over(0.07, -0.078), right: butt(0.095, -0.064, [0, -0.025, 0.034]) },
  luger: { over: over(0.07, -0.055), right: butt(0.085, -0.045, [0, -0.018, 0.012]) },
  ruby: { over: over(0.05, -0.066), right: butt(0.07, -0.055, [0, -0.018, 0.01]) },
  c96: { over: over(0.078, -0.082), right: butt(0.077, -0.058, [0, -0.02, 0.018]) },
  mg0815: { left: under(-0.22, 0.03), right: butt(0.134, -0.08, [0, -0.04, 0.08]) },
  chauchat: { left: post(-0.27, -0.075), right: butt(0.145, -0.082, [0, -0.04, 0.085]) },
  farquhar: { left: under(-0.26, 0.045), right: stock(0.232, 0.014, [0, -0.014, 0.14]) },
  mondragon: { left: under(-0.26, 0.045), right: stock(0.235, 0.012, [0, -0.014, 0.136]) },
  winchester: { left: under(-0.24, 0.04), right: stock(0.23, 0.012, [0, -0.015, 0.128]) },
  trench_gun: { left: under(-0.3, 0), right: stock(0.225, -0.014, [0, -0.035, 0.118]) },
  mp18: {
    left: under(-0.13, 0.01),
    right: stock(0.246, 0, [0, -0.03, 0.13], {
      // Its round breech end is where the thumb would cross: it lies along the side.
      thumb: [
        [-0.25, 0.55, -0.8],
        [-0.1, 0.1, -0.99],
        [-0.1, -0.05, -0.99],
      ],
    }),
  },
  flame_lance: { left: post(-0.22, -0.05), right: butt(0.065, -0.07, [0, -0.02, 0.01]) },
  lewis: { left: under(-0.22, 0.02), right: butt(0.138, -0.072, [0, -0.035, 0.078]) },
};

/** A bomb in the right hand, in the frame of its grip: where src/render/held-bomb.ts and src/render/first-person.ts put it. */
interface Bomb {
  reach: Reach;
  move: V;
  scale: number;
  /** Degrees about x, then z. */
  lean?: [number, number];
}
const fist = (y: number, more: Partial<Reach> = {}): Reach => ({
  at: [0, y, -0.025],
  along: [-0.3, 0.25, -0.9],
  palm: [-1, 0, -0.1],
  cross: 0.066,
  thumb: [
    [-0.5, 0.45, -0.7],
    [-0.75, 0.15, -0.65],
    [-0.55, -0.05, -0.83],
  ],
  ...more,
});
/** By the bomb's shape (src/grenade-look.ts), and the smoke canister. */
export const bombs: Record<string, Bomb> = {
  egg: { reach: fist(0.05), move: [0, 0.05, -0.025], scale: 1.2 },
  pineapple: { reach: fist(0.05), move: [0, 0.05, -0.025], scale: 1.2 },
  tin: { reach: fist(0.05), move: [0, 0.05, -0.025], scale: 1.2 },
  ball: { reach: fist(0.055, { most: [56, 100, 58] }), move: [0, 0.05, -0.025], scale: 0.92 },
  canister: { reach: fist(0.05), move: [0, 0.06, -0.025], scale: 1.2 },
  stick: {
    reach: fist(0.03, { at: [-0.012, 0.035, -0.018], along: [-0.33, -0.07, -0.94], palm: [-0.98, 0.21, -0.1] }),
    move: [0, 0.09, -0.035],
    scale: 1,
    lean: [-18, -14],
  },
};
export async function solidBomb(shape: string, { move, scale, lean = [0, 0], reach }: Bomb) {
  const raw = readFileSync("public/models/explosives.glb"),
    parts = await readGlb(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer),
    [a, b] = lean.map((d) => (d * Math.PI) / 180),
    put = ([x, y, z]: V): V => {
      const v: V = [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      return add(move, [v[0] * Math.cos(b) - v[1] * Math.sin(b), v[0] * Math.sin(b) + v[1] * Math.cos(b), v[2]], scale);
    };
  const triangles = parts
    .filter((part) => part.group === shape)
    .flatMap(({ positions, indices }) =>
      Array.from({ length: indices.length / 3 }, (_, t) =>
        [0, 1, 2].map((k) => put(Array.from(positions.subarray(indices[t * 3 + k] * 3, indices[t * 3 + k] * 3 + 3)) as unknown as V)),
      ),
    );
  if (!triangles.length) throw Error(`No ${shape} among the bombs`);
  return new Solid(triangles, reach.at);
}

/** The gun as it is at rest, without the rounds and clips that come and go. */
export async function solidGun(file: string, middle: V) {
  const raw = readFileSync(`public/models/${file}.glb`),
    parts = await readGlb(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
  const triangles: V[][] = [];
  for (const p of parts) {
    if (["clip", "rounds", "loader", "cover"].includes(p.group)) continue;
    const at = (i: number): V => [p.positions[p.indices[i] * 3], p.positions[p.indices[i] * 3 + 1], p.positions[p.indices[i] * 3 + 2]];
    for (let i = 0; i < p.indices.length; i += 3) triangles.push([at(i), at(i + 1), at(i + 2)]);
  }
  return new Solid(triangles, middle);
}

async function main(only: string[]) {
  const path = "src/gun-holds.json",
    all = JSON.parse(readFileSync(path, "utf8")) as Record<string, { left?: GunHoldNumbers; right?: GunHoldNumbers }>;
  const say = (file: string, side: HandSide, solid: Solid, hold: Hold) => {
    const t = touches(solid, side, hold);
    console.log(
      `${file} ${side}: palm ${t.palm.toFixed(1)} mm in; ${t.digits.map((d) => d.map((n) => n.toFixed(0)).join("/")).join("  ")}`,
    );
    if (process.env.HOLDS_SAY) console.log("  ", hold.bend.fingers.map((f) => f.map(Math.round).join(",")).join("  "));
  };
  for (const [shape, bomb] of Object.entries(bombs)) {
    if (only.length && !only.includes(shape)) continue;
    const solid = await solidBomb(shape, bomb),
      right = solve(solid, "right", bomb.reach);
    say(shape, "right", solid, right);
    all[shape] = { right: packHold(right) };
  }
  for (const { file } of blenderGuns) {
    const plan = plans[file];
    if (only.length && !only.includes(file)) continue;
    if (!plan) throw Error(`Say in \`plans\` where the hands go on ${file}`);
    const at = await solidGun(file, plan.right.at),
      right = solve(at, "right", plan.right);
    say(file, "right", at, right);
    const entry: (typeof all)[string] = { right: packHold(right) };
    if (plan.left) {
      const wood = await solidGun(file, plan.left.at),
        left = solve(wood, "left", plan.left);
      say(file, "left", wood, left);
      entry.left = packHold(left);
    } else if (plan.over) {
      const wood = await solidGun(file, plan.over.at),
        { palm, digits } = skeleton(right.bend),
        toGun = (p: V): V => add(add(add(right.wrist, right.x, p[0]), right.y, p[1]), right.z, p[2]);
      for (const b of [...palm, ...digits.flat()]) wood.round(toGun(b.a), toGun(b.b), b.ra, b.rb);
      const left = solve(wood, "left", plan.over);
      say(file, "left", wood, left);
      entry.left = packHold(left);
    }
    all[file] = entry;
  }
  writeFileSync(path, `${JSON.stringify(all)}\n`);
}
if (process.argv[1]?.includes("gun-holds")) await main(process.argv.slice(2));
