// The riders nobody steers: where each of them is, worked out from the clock
// alone, so a hundred horses cost the co-op room nothing to send. The room says
// only which of them have fallen, and when. The shells are timed the same way.
import { clamp, wrapAngle } from "../engine/vec";
import { horseRules, paces } from "./horse";
import { trenchAt, type ChargeSetting } from "./setting";

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
export const courseRules = {
  // Past the first trench the riders stay and fight: round and round over both trenches, each half of
  // the field wheeling outward. So far on to the west, a half turn this wide, back past the first
  // trench by so much, and round again. All of one size, so that a line stays a line.
  wheelAt: 6,
  on: 24,
  back: 14,
  wheel: 24,
  // They ease from a gallop to this share of it, over about so many metres.
  eased: 0.68,
  easing: 45,
  // Each line goes this much faster than the one before, to be spread round the field in a while, and in
  // a lane of its own, so that nobody rides through another.
  apart: 0.08,
  lane: 1.13,
  // How much of a length each horse gains and loses on the others at a gallop.
  stray: 2.6,
  // A jump begins and ends this far from the middle of the trench, and rises this high.
  leap: 3.6,
  height: 0.95,
  // How far a horse slides when he goes down, in seconds of his speed.
  slide: 0.55,
  // Shells land this near a trench, or a gun, or anywhere behind.
  wide: 9,
};
const C = courseRules;

/** How far the players' line has come and how fast it goes, so many seconds after the whistle. */
export interface Ride {
  metres: Float32Array;
  speed: Float32Array;
  /** When each leg begins, in seconds. */
  legs: number[];
}
const step = 0.1;
const rides = new WeakMap<ChargeSetting, Ride>();
export function rideOf(s: ChargeSetting): Ride {
  let ride = rides.get(s);
  if (ride) return ride;
  const n = 2400,
    metres = new Float32Array(n),
    speed = new Float32Array(n),
    legs = [0],
    ends = s.legs.map((_, i) => s.legs.slice(0, i + 1).reduce((sum, l) => sum + l.metres, 0));
  let d = 0,
    v = 0,
    leg = 0;
  for (let i = 0; i < n; i++) {
    metres[i] = d;
    speed[i] = v;
    v = Math.min(paces[s.legs[leg].pace], v + horseRules.quicken * 0.55 * step);
    d += v * step;
    if (leg < s.legs.length - 1 && d >= ends[leg]) legs[++leg] = (i + 1) * step;
  }
  ride = { metres, speed, legs };
  rides.set(s, ride);
  return ride;
}
const along = (table: Float32Array, seconds: number) => {
  const at = clamp(seconds / step, 0, table.length - 1.001),
    i = Math.floor(at);
  return table[i] + (table[i + 1] - table[i]) * (at - i);
};
/** Metres covered, on past the end of the table. */
const covered = (ride: Ride, seconds: number) => {
  const end = (ride.metres.length - 1.001) * step;
  return along(ride.metres, seconds) + Math.max(0, seconds - end) * ride.speed[ride.speed.length - 1];
};
/** How far round the fight a rider is who has come `over` metres past the first trench, from there: metres west and outward, and his turn. */
function lap(over: number, wheel: number) {
  const { on, back } = C,
    half = Math.PI * wheel;
  let d = over % (2 * (on + back + half));
  if (d < on) return { west: d, out: 0, turn: 0 };
  d -= on;
  if (d < half) return { west: on + wheel * Math.sin(d / wheel), out: wheel * (1 - Math.cos(d / wheel)), turn: d / wheel };
  d -= half;
  if (d < on + back) return { west: on - d, out: 2 * wheel, turn: Math.PI };
  d -= on + back;
  if (d < half) return { west: -back - wheel * Math.sin(d / wheel), out: wheel * (1 + Math.cos(d / wheel)), turn: Math.PI + d / wheel };
  return { west: d - half - back, out: 0, turn: 2 * Math.PI };
}
/** Where the players' line is, and how fast it goes. */
export const lineAt = (s: ChargeSetting, seconds: number) => s.start - along(rideOf(s).metres, seconds);
export const lineSpeed = (s: ChargeSetting, seconds: number) => (seconds <= 0 ? 0 : along(rideOf(s).speed, seconds));
/** Which leg of the ride it is, -1 before the whistle. */
export const legAt = (s: ChargeSetting, seconds: number) => (seconds < 0 ? -1 : rideOf(s).legs.filter((t) => t <= seconds).length - 1);
/** When the players' line comes to this x. */
export function secondsTo(s: ChargeSetting, x: number) {
  const { metres } = rideOf(s),
    want = s.start - x;
  let low = 0,
    high = metres.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (metres[mid] < want) low = mid + 1;
    else high = mid;
  }
  return low * step;
}

export const riderCount = (s: ChargeSetting) => s.lines.count * s.lines.men;
/** The line the players ride in: behind the first, so that they see a charge and not an empty plain. */
const playersLine = 1;
/** How far behind the players' line this one rides, less than 0 ahead of it. */
export const lineBack = (s: ChargeSetting, line: number) => (line < playersLine ? -s.lines.ahead : (line - playersLine) * s.lines.behind);
/** Places in the middle of their line that are kept for the players. */
export const playerPlaces = 4;
const slotZ = (s: ChargeSetting, man: number) => (man - (s.lines.men - 1) / 2) * s.lines.apart;
export const playerPlace = (s: ChargeSetting, seat: number) => {
  // From the middle outward, so a player alone rides in the centre.
  const order = [0, 1, -1, 2][seat % playerPlaces];
  return { x: s.start, z: slotZ(s, s.lines.men / 2 + order) };
};
export const isPlayerPlace = (s: ChargeSetting, i: number) => Math.abs(i - s.lines.men * playersLine - (s.lines.men / 2 + 0.5)) < 2;

export interface CourseRider {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Metres covered, for his horse's legs. */
  run: number;
  /** Through the first trench, and fighting. */
  through?: true;
  /** How far into a jump, 0 to 1, and how high. */
  leap?: number;
  up: number;
  /** Seconds since he fell. */
  down?: number;
  own: number;
}
/** Where rider `i` is, `seconds` after the whistle; `fell` is when he went down. */
export function riderAt(s: ChargeSetting, i: number, seconds: number, fell?: number): CourseRider {
  const at = fell !== undefined ? Math.min(seconds, fell) : seconds,
    { men } = s.lines,
    line = Math.floor(i / men),
    own = hash(i * 3.17 + 5),
    z0 = slotZ(s, i % men) + (hash(i * 7.7) - 0.5) * 1.3,
    ride = rideOf(s),
    // The lines behind set off a breath later.
    late = line * 1.1 + own * 0.5,
    t = Math.max(0, at - late),
    gallop = along(ride.speed, t),
    loose = clamp(gallop / paces[4], 0, 1),
    stray = C.stray * loose * Math.sin(t * (0.17 + 0.12 * own) + own * 40),
    far = covered(ride, t) + stray;
  let pace = gallop,
    run = far,
    x = s.start + lineBack(s, line) + (hash(i * 5.3) - 0.5) * 1.6 - far,
    z = z0 + 0.9 * loose * Math.sin(t * 0.23 + own * 17),
    yaw = -Math.PI / 2;
  const first = trenchAt(s.trenches[0], clamp(z0, -s.half + 0.5, s.half - 0.5))!,
    over = first - C.wheelAt - x;
  if (over > 0) {
    const share = Math.exp(-over / C.easing),
      lane = line - (s.lines.count - 1) / 2,
      eased = C.eased + lane * C.apart,
      gone = eased * over + (1 - eased) * C.easing * (1 - share),
      side = z0 < 0 ? -1 : 1,
      at = lap(gone, C.wheel - lane * C.lane);
    run += gone - over;
    pace *= eased + (1 - eased) * share;
    x = first - C.wheelAt - at.west;
    z += side * (at.out + lane * C.lane * (1 - share));
    yaw = wrapAngle(-Math.PI / 2 - side * at.turn);
  }
  const out: CourseRider = { x, z, yaw, speed: t > 0 ? pace : 0, run, up: 0, own };
  if (over > 0) out.through = true;
  for (const trench of s.trenches) {
    const tx = trenchAt(trench, z);
    if (tx === undefined) continue;
    const west = (tx + C.leap - x) / (C.leap * 2),
      share = Math.sin(yaw) < 0 ? west : 1 - west;
    if (share > 0 && share < 1) {
      out.leap = share;
      out.up = C.height * 4 * share * (1 - share);
    }
  }
  if (fell !== undefined && seconds > fell) {
    out.down = seconds - fell;
    const slid = pace * C.slide * (1 - Math.exp(-out.down / 0.45));
    out.x += Math.sin(yaw) * slid;
    out.z -= Math.cos(yaw) * slid;
    out.leap = undefined;
    out.up *= Math.max(0, 1 - out.down * 2.5);
  }
  return out;
}

export interface ShellFall {
  x: number;
  z: number;
  /** Height above the ground it bursts at: the enemy's shrapnel bursts over the riders. */
  up: number;
  ours: boolean;
}
/** When our guns open, when they lift off the first trench, and when they stop. */
export function gunTimes(s: ChargeSetting) {
  const first = Math.max(...s.trenches[0].pieces.map((p) => p.x)),
    lifts = secondsTo(s, first + s.guns.lift);
  return { open: rideOf(s).legs[1] ?? 0, lifts, stop: lifts + 14 };
}
/** The shells that land between two moments of the ride. */
export function shellsBetween(s: ChargeSetting, from: number, to: number, seed: number): ShellFall[] {
  const out: ShellFall[] = [],
    { open, lifts, stop } = gunTimes(s),
    rate = s.guns.rate;
  for (let k = Math.max(0, Math.ceil((from - open) * rate)); k < (Math.min(to, stop) - open) * rate; k++) {
    const t = open + k / rate,
      a = hash(k * 1.7 + seed),
      b = hash(k * 2.9 + seed * 3) * 2 - 1,
      c = hash(k * 4.3 + seed * 7) * 2 - 1;
    let x: number, z: number;
    if (t < lifts) {
      // Three in five on the first trench, and the rest on the second and the guns.
      const on = a < 0.6 ? s.trenches[0] : (s.trenches[1] ?? s.trenches[0]);
      z = b * (s.half - 4);
      x = (trenchAt(on, z) ?? on.pieces[0].x) + c * C.wide;
      if (a > 0.85) {
        const post = s.posts[k % s.posts.length];
        x = post.x + 6 + c * 11;
        z = post.z + b * 12;
      }
    } else {
      // Over the riders' heads, between the second trench and the guns behind it.
      z = b * s.half;
      x = Math.min(...s.posts.map((p) => p.x)) - 16 + c * 8;
    }
    out.push({ x, z, up: 0, ours: true });
  }
  // The enemy's field guns find the range as the lines break into a canter, and lose it at a gallop.
  const theirs = 0.62,
    hush = secondsTo(s, 330);
  for (let k = Math.max(0, Math.ceil((from - open + 3) * theirs)); k < (Math.min(to, hush) - open + 3) * theirs; k++) {
    const t = open - 3 + k / theirs;
    out.push({
      x: lineAt(s, t) - 26 + hash(k * 3.3 + seed) * 74,
      z: (hash(k * 5.9 + seed) * 2 - 1) * s.half,
      up: 6 + hash(k * 8.1) * 5,
      ours: false,
    });
  }
  return out;
}
