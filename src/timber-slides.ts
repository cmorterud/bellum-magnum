import { supportHeight, type MapDefinition } from "./map";
import type { Command } from "./command";
import type { V3, Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

// Timber slides: the log tracks Vosges woodcutters rode their loaded sledges
// (schlittes) down. Sawmill Valley has one on each ridge, from above a
// blockhouse to the mill (src/sawmill-map.ts). Whoever walks onto the head of
// one takes a sledge, sits, and is run down it in the open; he keeps his
// rifle, a flag carrier keeps the flag, and a jump throws him off.
//
// Where a rider is follows from the tick he set off alone (Soldier.slide), so
// the room and every page put him in the same place.

export interface TimberSlide {
  id: string;
  name: string;
  /** The track from its head to its foot, at the height a sledge's runners run. */
  points: V3[];
  /** The covered way to its head, for a bot who sets out from its other end. */
  approach?: Vec[];
}
export interface SlideRide {
  /** Index into MapDefinition.slides. */
  id: number;
  since: number;
}

export const slideRules = {
  // Metres a second: pushed off at, gathering to, and let off at.
  start: 2,
  top: 12.5,
  foot: 4.5,
  // Metres a second, each second.
  gather: 4,
  brake: 5,
  // He takes a sledge this close to the head, metres.
  board: 1.4,
  // One sledge leaves this many ticks after the last.
  gap: 24,
  // How high the seat stands over the runners.
  seat: 0.28,
};

interface Measured {
  /** Metres run by each point. */
  at: number[];
  length: number;
  /** Seconds to the end of gathering, of the run and of the braking. */
  gathered: number;
  braking: number;
  seconds: number;
  peak: number;
}
const measured = new WeakMap<TimberSlide, Measured>();
function measure(slide: TimberSlide): Measured {
  let m = measured.get(slide);
  if (m) return m;
  const r = slideRules,
    at = [0];
  for (let i = 1; i < slide.points.length; i++) {
    const a = slide.points[i - 1],
      b = slide.points[i];
    at.push(at[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const length = at[at.length - 1];
  // A short track never reaches the top speed.
  const peak = Math.min(
    r.top,
    Math.sqrt((2 * length * r.gather * r.brake + r.start ** 2 * r.brake + r.foot ** 2 * r.gather) / (r.gather + r.brake)),
  );
  const gathered = (peak - r.start) / r.gather,
    slowing = (peak - r.foot) / r.brake;
  const run = length - ((peak + r.start) / 2) * gathered - ((peak + r.foot) / 2) * slowing;
  const braking = gathered + run / peak;
  measured.set(slide, (m = { at, length, gathered, braking, seconds: braking + slowing, peak }));
  return m;
}
/** Seconds from the head to the foot. */
export const slideSeconds = (slide: TimberSlide) => measure(slide).seconds;

/** Where a sledge is so many seconds after it set off, and which way it runs. */
export function slidePose(slide: TimberSlide, seconds: number) {
  const r = slideRules,
    m = measure(slide),
    t = Math.max(0, Math.min(m.seconds, seconds)),
    early = Math.min(t, m.gathered),
    late = Math.max(0, t - m.braking);
  const run =
    r.start * early +
    (r.gather * early * early) / 2 +
    m.peak * Math.max(0, Math.min(t, m.braking) - m.gathered) +
    m.peak * late -
    (r.brake * late * late) / 2;
  const speed = late ? m.peak - r.brake * late : r.start + r.gather * early;
  let i = 1;
  while (i < m.at.length - 1 && m.at[i] < run) i++;
  const a = slide.points[i - 1],
    b = slide.points[i],
    span = m.at[i] - m.at[i - 1] || 1,
    k = Math.max(0, Math.min(1, (run - m.at[i - 1]) / span)),
    flat = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return {
    x: a.x + (b.x - a.x) * k,
    y: a.y + (b.y - a.y) * k,
    z: a.z + (b.z - a.z) * k,
    yaw: Math.atan2(b.x - a.x, -(b.z - a.z)),
    pitch: Math.atan2(b.y - a.y, flat),
    speed,
    along: { x: (b.x - a.x) / flat, z: (b.z - a.z) / flat },
    done: seconds >= m.seconds,
  };
}

/** The slide whose head a soldier stands at, if a sledge is free to take him. */
export function slideAt(g: Pick<Game, "map" | "players" | "tick">, p: Soldier): number | undefined {
  const index = (g.map.slides ?? []).findIndex(
    ({ points: [head] }) => Math.hypot(head.x - p.x, head.z - p.z) < slideRules.board && Math.abs(head.y - p.y) < 1.2,
  );
  if (index < 0) return undefined;
  return g.players.some((q) => q.slide?.id === index && g.tick - q.slide.since < slideRules.gap) ? undefined : index;
}

/** Whether a man stands near enough to the head of a slide to be told of it. */
export const nearSlide = (map: Pick<MapDefinition, "slides">, p: V3) =>
  !!map.slides?.some(({ points: [head] }) => Math.hypot(head.x - p.x, head.z - p.z) < 6 && Math.abs(head.y - p.y) < 2);

function letOff(p: Soldier, pose: ReturnType<typeof slidePose>) {
  p.slide = undefined;
  p.crouched = false;
  p.vx = pose.along.x * pose.speed;
  p.vz = pose.along.z * pose.speed;
  p.path = [];
}

/**
 * A soldier's step on a slide, or onto one: he walks onto the head of the
 * track down its line and is off. Returns whether the sledge moves him, in
 * place of his feet.
 */
export function rideSlide(g: Game, p: Soldier, c: Command): boolean {
  if (!g.map.slides) return false;
  if (!p.slide) {
    if (p.downed || p.mantle || p.hop || p.fall || p.melee || p.carrying || p.tending || p.sidecar !== undefined) return false;
    const id = slideAt(g, p);
    if (id === undefined) return false;
    const { along } = slidePose(g.map.slides[id], 0);
    if (g.humanPlayerIds.includes(p.id) ? c.x * along.x + c.z * along.z < 0.3 : !takesSlide(g, p, id)) return false;
    p.slide = { id, since: g.tick };
    p.prone = false;
    p.dash = undefined;
  }
  const pose = slidePose(g.map.slides[p.slide.id], (g.tick - p.slide.since) / 30);
  if (c.mantle && g.tick - p.slide.since > 10) {
    letOff(p, pose);
    return false;
  }
  p.x = pose.x;
  p.z = pose.z;
  p.y = pose.y + slideRules.seat;
  p.crouched = true;
  p.vx = p.vz = 0;
  p.mode = "On the slide";
  if (pose.done) letOff(p, pose);
  return true;
}

/** Hit and down, or dead: he comes off the sledge and to the ground under the track. */
export function fallOffSlide(g: Pick<Game, "map">, p: Soldier) {
  if (!p.slide) return;
  p.slide = undefined;
  p.y = supportHeight(p.x, p.z, g.map, p.y, 0.45);
}

// ---- Bots --------------------------------------------------------------------

const walk = 4.5;
/** Seconds of walking, over ground that is never quite straight. */
const onFoot = (a: Vec, b: Vec) => (Math.hypot(a.x - b.x, a.z - b.z) * 1.1) / walk;

/** The slide that is worth its climb on the way from here to there: its index, or undefined. */
export function slideTowards(map: Pick<MapDefinition, "slides">, from: Vec, to: Vec): number | undefined {
  let best: number | undefined,
    quickest = onFoot(from, to) * 1.05;
  (map.slides ?? []).forEach((slide, i) => {
    const total = onFoot(from, slide.points[0]) + slideSeconds(slide) + onFoot(slide.points[slide.points.length - 1], to);
    if (total < quickest) {
      quickest = total;
      best = i;
    }
  });
  return best;
}
/** Whether a bot at the head of a slide means to ride it: he has the flag, and it runs his way. */
function takesSlide(g: Game, p: Soldier, id: number) {
  const home = g.ctf?.flags.some((f) => f.state === "carried" && f.carrier === p.id) && g.ctf.drops[p.team];
  return !!home && slideTowards(g.map, p, home) === id;
}
