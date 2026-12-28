// The enemy in the air and on the ground in the Dawn Patrol: scouts and the man who
// leads them, each after the players or one of their squadron, Archie and the
// machine guns.
import { angleDelta } from "../../awareness";
import { inCloud } from "../../flight/clouds";
import { airGuns, airspace, landHeight } from "../../flight/land";
import { handling, heading, toward } from "../../flight/model";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { V3 } from "../../engine/vec";
import type { FlightCrew, MissionState, Plane } from "../types";
import { aceHp, aceHunts, aceHurt, isAce, type Ace } from "./ace";
import { takeOff } from "./airfield";
import { idles } from "./melee";
import { advance, apart, burst, enemy, falls, flying, hurt, lead, newPlane, news, shoot } from "./planes";
import { flyingCrews, foes, mates, ours } from "./state";
import { patrolRules as R } from "./rules";

/** Brings enemies on behind the players and above them, after them or after the ones of ours named in `after`. */
export function callScouts(
  g: Game,
  m: MissionState,
  own: Plane,
  n: number,
  kind: "albatros" | Ace = "albatros",
  after: (number | undefined)[] = [],
  from: { back: number; up: number; side?: number } = { back: 520, up: 90 },
) {
  for (let i = 0; i < n; i++) {
    const id = ++m.tally.planes,
      off = own.yaw + (from.side ?? 0) + Math.PI * (0.75 + 0.5 * (n > 1 ? i / (n - 1) : 0.5));
    const at = {
      x: own.x + Math.sin(off) * from.back,
      z: own.z - Math.cos(off) * from.back,
      y: Math.min(airspace.ceiling - 30, own.y + from.up + i * 22),
      yaw: 0,
    };
    at.yaw = toward(at, own).yaw;
    const p = newPlane(id, "theirs", kind, at, kind === "albatros" ? onDifficulty(g, R.scoutHp) : aceHp(g, kind), g.tick);
    if (after[i] !== undefined) p.prey = after[i];
    else m.tally[`for${id}`] = own.id;
    m.planes!.push(p);
    m.tally[`speed${id}`] = 45;
    m.tally[`rest${id}`] = g.tick;
  }
  news(g, kind === "albatros" ? "scouts" : "ace", n);
}

/** How one fighter goes for another: how hard he turns and catches up, how long he stays away between passes, and how he shoots. */
export interface Hunter {
  turns: number;
  gain: number;
  rest: number;
  spread: number;
  damage: number;
  actor: number;
  /** He settles behind the other man instead of running past him. */
  sticks?: boolean;
  /** How far above the other man he waits for his next go. */
  high?: number;
}
// He comes in on the other's tail from above, shoots while his nose is on him,
// breaks off underneath and climbs away for another go.
export function hunt(g: Game, m: MissionState, p: Plane, prey: Plane, preySpeed: number, k: Hunter) {
  const t = m.tally,
    s = `speed${p.id}`,
    f = flying(p, t[s] ?? 45, 1),
    d = apart(p, prey),
    resting = g.tick < (t[`rest${p.id}`] ?? 0);
  let aim: { yaw: number; pitch: number };
  if (resting) {
    // Away and up, to one side or the other.
    const side = (p.id % 2 ? 1 : -1) * 0.9,
      away = toward(prey, p);
    // Far enough off he keeps him company, waiting for his next go, rather than flying out of the fight.
    aim = {
      yaw: d > 260 ? prey.yaw - side * 0.3 : away.yaw + side * Math.min(1, 200 / Math.max(80, d)),
      pitch: p.y < prey.y + (k.high ?? 60) ? 0.3 : 0,
    };
  } else {
    const n = heading(prey),
      far = Math.min(90, d * 0.3),
      tail = d > 190 ? { x: prey.x - n.x * far, y: prey.y + 14, z: prey.z - n.z * far } : lead(p, p, prey);
    aim = toward(p, tail);
    // Too close: he breaks off before he flies into him.
    if (d < 34) t[`rest${p.id}`] = g.tick + k.rest * (0.8 + g.random() * 0.5);
  }
  const floor = landHeight(p.x, p.z) + 45;
  if (p.y < floor) aim.pitch = Math.max(aim.pitch, 0.35);
  if (p.y > airspace.ceiling) aim.pitch = Math.min(aim.pitch, -0.1);
  // Nobody is outrun: the further behind, the harder he comes after him.
  const h = handling[p.kind!],
    behind = Math.max(0, Math.min(1, (d - 130) / 200)),
    top = Math.max(h.top * k.turns, behind ? preySpeed + k.gain * behind : 0);
  advance(p, f, aim, p.kind!, g.tick, { top, pull: h.pull * (1 + behind), turns: h.turns * k.turns });
  // He throttles back behind the other rather than running past.
  t[s] = resting || d >= 110 ? f.speed : Math.max(preySpeed + (k.sticks && d < 75 ? -2 : 5), f.speed - 0.5);
  const way = toward(p, lead(p, p, prey)),
    off = Math.hypot(angleDelta(p.yaw, way.yaw), way.pitch - p.pitch),
    firing = !resting && d < 210 && off < 0.11 && (g.tick + p.id * 11) % 50 < 32;
  if (firing && g.tick % (k.sticks ? 6 : 4) === 0) shoot(g, p, way, k.spread, p, k.damage, k.actor);
  return { d, resting };
}

/** The players' machine he is after: the one he was sent at while it flies, or else the nearest. */
function quarry(m: MissionState, p: Plane) {
  const key = `for${p.id}`,
    up = flyingCrews(m).filter(({ c }) => !c.safe),
    at = up.find(({ own }) => own.id === m.tally[key]) ?? up.sort((x, y) => apart(x.own, p) - apart(y.own, p))[0];
  if (!at) return { own: ours(m), speed: 45 };
  m.tally[key] = at.own.id;
  return { own: at.own, speed: at.c.speed };
}
export function flyFoes(g: Game, m: MissionState) {
  const t = m.tally,
    skill: Hunter = {
      turns: onDifficulty(g, R.foeTurns),
      gain: onDifficulty(g, R.foeGain),
      rest: onDifficulty(g, R.foeRest),
      spread: onDifficulty(g, R.foeSpread),
      damage: onDifficulty(g, R.foeRound),
      actor: enemy,
    };
  for (const p of [...m.planes!]) {
    if (p.side !== "theirs") continue;
    if (p.down !== undefined) {
      falls(g, m, p);
      continue;
    }
    if (t[`rolls${p.id}`]) {
      takeOff(m, p, g.tick);
      continue;
    }
    if (t[`flees${p.id}`]) {
      flee(g, m, p);
      continue;
    }
    if (idles(m, p)) {
      wheel(g, m, p);
      continue;
    }
    const friend = p.prey === undefined ? undefined : mates(m).find((q) => q.id === p.prey);
    if (!friend) {
      p.prey = p.onTail = undefined;
      // The man he was after is gone: he waits to be given another.
      if (idles(m, p)) {
        wheel(g, m, p);
        continue;
      }
      const { own, speed } = quarry(m, p);
      // They have gone into a cloud: he has lost them, and casts about outside it.
      if (inCloud(m.air!.sky, own)) t[`rest${p.id}`] = Math.max(t[`rest${p.id}`] ?? 0, g.tick + R.loses);
      hunt(g, m, p, own, speed, isAce(p) ? aceHunts(m, p, skill) : skill);
      continue;
    }
    // His rounds at one of ours are for the eye: how long the man lasts goes by the clock, so that there is time to help him.
    const { d, resting } = hunt(g, m, p, friend, t[`speed${friend.id}`] ?? 45, { ...skill, damage: 0, sticks: true });
    if (resting || d > 190) {
      p.onTail = undefined;
      continue;
    }
    if (p.onTail === undefined) {
      // In the big fight only one or two are ever really dangerous, with a little time between them.
      if (
        m.stage === "melee" &&
        (g.tick < (t.huntAt ?? 0) ||
          foes(m).filter((q) => q.onTail !== undefined).length >= onDifficulty(g, R.deadly) + (m.air!.crews.length - 1) * R.pair.deadly)
      )
        continue;
      p.onTail = g.tick;
      if (friend.hp === R.mateHp) news(g, "hunted");
    }
    friend.hp = friend.hp! - R.mateHp / (onDifficulty(g, R.hunted) * 30);
    if (friend.hp > 0) continue;
    friend.hp = 0;
    friend.down = g.tick;
    t.huntAt = g.tick + 240;
    p.prey = p.onTail = undefined;
    t.mourned = (t.mourned ?? 0) + 1;
    burst(g, "plane", friend);
    news(g, "mateDown", mates(m).length);
  }
}
// Round and round over one place, high up, where he can be seen from a long way off.
function wheel(g: Game, m: MissionState, p: Plane) {
  const s = `speed${p.id}`,
    f = flying(p, m.tally[s] ?? 45, 0.75),
    high = isAce(p) ? 470 : 360 + (p.id % 4) * 24;
  advance(p, f, { yaw: p.yaw + 0.42, pitch: Math.max(-0.25, Math.min(0.25, (high - p.y) / 90)) }, p.kind!, g.tick);
  m.tally[s] = f.speed;
}
// He has had enough, and makes for his own side of the lines.
function flee(g: Game, m: MissionState, p: Plane) {
  const s = `speed${p.id}`,
    f = flying(p, m.tally[s] ?? 45, 1);
  advance(p, f, { yaw: Math.PI / 2 + ((p.id % 5) - 2) * 0.16, pitch: p.y < 220 ? 0.2 : -0.04 }, p.kind!, g.tick, { top: 58 });
  m.tally[s] = f.speed;
  if (m.planes!.some((q) => q.side === "ours" && apart(p, q) < 1300) && g.tick - m.tally[`flees${p.id}`] < 1200) return;
  m.planes = m.planes!.filter((q) => q !== p);
}
/** One of the players' rounds has met him: hurt enough, he leaves the man he is after alone. */
export function shaken(g: Game, m: MissionState, p: Plane) {
  if (isAce(p)) return aceHurt(g, m, p);
  if (p.prey === undefined) return;
  const gone = p.hp! <= 0;
  if (!gone && p.hp! > onDifficulty(g, m.stage === "melee" ? R.meleeHp : R.scoutHp) * R.letsGo) return;
  if (p.onTail !== undefined || mates(m).some((q) => q.id === p.prey && q.hp! < R.mateHp)) {
    m.tally.saved = (m.tally.saved ?? 0) + 1;
    m.tally.huntAt = g.tick + 180;
    news(g, "saved");
  }
  p.prey = p.onTail = undefined;
  m.tally[`rest${p.id}`] = g.tick + onDifficulty(g, R.foeRest);
}

// From the ground: Archie bursting round her when she is high, machine guns when she is low.
export function groundFire(g: Game, m: MissionState) {
  const a = m.air!,
    up = flyingCrews(m);
  for (const q of up) archie(g, m, q.c, q.own);
  if (!up.length) return;
  airGuns.forEach((q, i) => {
    if (a.guns[i] <= 0 || (g.tick + i * 23) % 110 > 60 || g.tick % 5) return;
    const from = { x: q.x, y: landHeight(q.x, q.z) + 1.5, z: q.z },
      { c, own } = nearest(up, from);
    if (apart(from, own) > 330 || c.ground || inCloud(a.sky, own)) return;
    shoot(g, from, toward(from, lead(from, { vx: 0, vy: 0, vz: 0 }, own)), 0.034, undefined, onDifficulty(g, R.gunRound), enemy);
  });
}
/** The players' machine a gun on the ground shoots at. */
export const nearest = <T extends { own: Plane }>(up: readonly T[], from: V3) =>
  up.reduce((x, y) => (apart(y.own, from) < apart(x.own, from) ? y : x));
function archie(g: Game, m: MissionState, c: FlightCrew, own: Plane) {
  const together = m.air!.rails;
  // Over the lines together: bursts all about the squadron, to be seen and heard more than felt.
  if (together && m.stage === "cross" && own.x < 260 && g.tick >= c.archieAt) {
    c.archieAt = g.tick + (8 + Math.round(g.random() * 14)) * m.air!.crews.length;
    const by = g.random() * 2 * Math.PI,
      wide = 24 + g.random() * 70;
    burst(g, "archie", {
      x: own.x + own.vx * 20 + Math.sin(by) * wide,
      y: own.y + (g.random() - 0.6) * 40,
      z: own.z + own.vz * 20 - Math.cos(by) * wide,
    });
  }
  // The longer she holds one course the better they have her range.
  c.steady =
    Math.abs(own.turn) < 0.006 && Math.abs(own.nod ?? 0) < 0.006 ? Math.min(1, c.steady + 1 / 300) : Math.max(0, c.steady - 1 / 60);
  // Out of sight they have to find her range all over again.
  if (inCloud(m.air!.sky, own)) c.steady = 0;
  if (own.x <= 60 || inCloud(m.air!.sky, own) || c.ground || together || own.y <= 90 || g.tick < c.archieAt) return;
  c.archieAt = g.tick + Math.round(onDifficulty(g, R.archie) * (0.5 + g.random()));
  const wide = 58 - 40 * c.steady,
    at = {
      x: own.x + own.vx * 8 + (g.random() - 0.5) * wide * 1.6,
      y: own.y + own.vy * 8 + (g.random() - 0.5) * wide,
      z: own.z + own.vz * 8 + (g.random() - 0.5) * wide * 1.6,
    };
  burst(g, "archie", at);
  const near = apart(at, own);
  if (near < 17) hurt(g, m, c, 9 * (1 - near / 17) + 1);
}
