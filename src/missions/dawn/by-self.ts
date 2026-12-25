// The scripted man, in either seat of the Dawn Patrol's machine.
import { angleDelta, turnToward } from "../../awareness";
import { idle, type Command } from "../../command";
import type { V3 } from "../../engine/vec";
import { aerodrome, tunnelAt } from "../../flight/land";
import { toward } from "../../flight/model";
import type { Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { MissionState } from "../types";
import { apart, flat, lead } from "./planes";
import { balloonsUp, carAt, foes, ours, trainMark } from "./state";
import { patrolRules as R } from "./rules";
import { blocked } from "./seats";
import { bombFall } from "./targets";

/** What the scripted man would do in this one's seat: for tests, and for a page that plays itself. */
export function crewBySelf(g: Game, p: Soldier): Command | undefined {
  const m = g.mission,
    a = m?.air;
  if (!m || !a || !p.aloft) return undefined;
  return p.id === a.pilot ? flyBySelf(g, m, p) : p.id === a.gunner ? gunBySelf(g, m, p) : undefined;
}

export function gunBySelf(g: Game, m: MissionState, p: Soldier): Command {
  const a = m.air!,
    own = ours(m),
    c: Command = { ...idle(), yaw: p.yaw + own.turn, pitch: p.pitch, firstPerson: true };
  const eye = { x: p.x, y: p.y + 1.6, z: p.z },
    near = foes(m)
      .map((q) => ({ q, d: apart(q, eye) }))
      .filter(({ d }) => d < 300)
      .sort((x, y) => x.d - y.d)[0];
  const up = balloonsUp(a)
    .map((q) => ({ q, d: apart(q, eye) }))
    .filter(({ d }) => d < 230)
    .sort((x, y) => x.d - y.d)[0];
  const wagon = m.stage === "train" ? trainMark(a) : undefined,
    car = wagon === undefined ? undefined : carAt(a, wagon),
    train = car && apart(car, eye) < 330 ? { x: car.x, y: car.y + 2, z: car.z } : undefined;
  // The fire before anything.
  if (a.fire?.left) return { ...c, interact: true };
  // The hole in the tank comes first unless there is somebody right on them.
  if (a.leak !== undefined && !(near && near.d < 110)) return { ...c, interact: true };
  if (!near && !up && !train && a.hp < R.mended) return { ...c, interact: true };
  const still = { vx: 0, vy: 0, vz: 0 },
    target = near ? lead(eye, own, near.q) : up || train ? lead(eye, own, { ...(up?.q ?? train!), ...still }) : undefined;
  if (!target) {
    // Nothing about: he watches the sky behind.
    c.yaw = turnToward(p.yaw + own.turn, own.yaw + Math.PI + Math.sin(g.tick / 80) * 0.9, 0.05);
    c.pitch = 0.12;
    return c;
  }
  const way = toward(eye, target),
    miss = onDifficulty(g, { recruit: 0.012, regular: 0.018, veteran: 0.022 });
  c.yaw = turnToward(p.yaw + own.turn, way.yaw + Math.sin(g.tick / 13) * miss, 0.09);
  c.pitch = p.pitch + Math.max(-0.06, Math.min(0.06, way.pitch + Math.sin(g.tick / 9) * miss - p.pitch));
  c.aim = true;
  c.fire =
    Math.abs(angleDelta(c.yaw, way.yaw)) < 0.05 && Math.abs(c.pitch - way.pitch) < 0.05 && !blocked(own, way) && (g.tick + p.id) % 45 < 26;
  return c;
}
const along = (from: V3, to: V3, drop = 0) => {
  const w = toward(from, to);
  return { yaw: w.yaw, pitch: Math.max(-0.55, Math.min(0.45, w.pitch + drop)) };
};
/** Flies her well enough to get the job done, for a player who has taken the gun, and to try the mission out. */
export function flyBySelf(g: Game, m: MissionState, p: Soldier): Command {
  const a = m.air!,
    own = ours(m),
    c: Command = { ...idle(), yaw: a.aim.yaw, pitch: a.aim.pitch, firstPerson: true };
  const throttle = (to: number) => {
    const push = Math.abs(to - a.throttle) < 0.03 ? 0 : Math.sign(to - a.throttle);
    c.x = Math.sin(c.yaw) * push;
    c.z = -Math.cos(c.yaw) * push;
  };
  const look = (w: { yaw: number; pitch: number }) => {
    c.yaw = w.yaw;
    c.pitch = w.pitch;
  };
  // In his place in the squadron there is only the view to see to.
  if (a.rails) {
    look({ yaw: own.yaw, pitch: 0 });
    return c;
  }
  if (a.ground && m.stage !== "home") {
    look({ yaw: aerodrome.start.yaw, pitch: a.speed > 23 ? 0.2 : 0 });
    throttle(1);
    return c;
  }
  const other = m.partner === undefined || !g.humanPlayerIds.length ? undefined : g.players[a.gunner],
    human = !!other && g.humanPlayerIds.includes(other.id);
  if (m.stage === "takeoff" || m.stage === "cross") {
    look({ yaw: aerodrome.start.yaw, pitch: 0.28 });
    throttle(1);
  } else if (m.stage === "balloons") {
    const q = balloonsUp(a).sort((x, y) => flat(x, own) - flat(y, own))[0];
    if (!q) return c;
    const d = flat(q, own),
      way = toward(own, q);
    if (human && d < 260) {
      // Round it at a distance the gun can use, and a little above.
      const out = Math.max(-0.7, Math.min(0.7, (120 - d) / 60));
      look({ yaw: way.yaw - Math.PI / 2 + -out, pitch: Math.max(-0.3, Math.min(0.3, (q.y + 18 - own.y) / 90)) });
      throttle(0.6);
    } else if (m.tally.away) {
      // Past it: out again before he comes round for another go.
      look({ yaw: own.yaw, pitch: Math.max(-0.2, Math.min(0.3, (q.y + 40 - own.y) / 100)) });
      if (d > 330 || g.tick - m.tally.away > 240) delete m.tally.away;
      throttle(1);
    } else {
      look(along(own, q));
      if (d < 55) {
        m.tally.away = g.tick;
        c.yaw = way.yaw + 0.6;
        c.pitch = 0.3;
      }
      c.fire = d < 330 && Math.abs(angleDelta(own.yaw, way.yaw)) < 0.045 && Math.abs(own.pitch - way.pitch) < 0.05;
      throttle(0.9);
    }
  } else if (m.stage === "train") {
    // Up behind it, low and level along the line, and round again.
    const at = trainMark(a);
    if (at === undefined) return c;
    const q = carAt(a, at),
      n = { x: Math.sin(q.yaw), z: -Math.cos(q.yaw) },
      // How far behind it he is, and how far to its right.
      back = (q.x - own.x) * n.x + (q.z - own.z) * n.z,
      aside = -(own.x - q.x) * n.z + (own.z - q.z) * n.x;
    const level = (ahead: number) => ({ x: q.x + n.x * ahead, y: q.y + 85, z: q.z + n.z * ahead });
    if (!m.tally.run) {
      look(along(own, level(-520)));
      if (back > 330 && Math.abs(aside) < 260) m.tally.run = 1;
    } else {
      look(along(own, level(180 - Math.max(0, back))));
      // The guns at its tail first, if they can be shot away on the way in.
      const way = toward(own, { ...q, y: q.y + 2 });
      if (a.train[0] > 0 && back > 150 && back < 380) {
        look(way);
        c.fire = Math.abs(angleDelta(own.yaw, way.yaw)) < 0.04 && Math.abs(own.pitch - way.pitch) < 0.04;
      }
      const fall = bombFall(own, a);
      c.grenade = a.train.some((hp, i) => hp > 0 && a.line.at[i] < tunnelAt && flat(carAt(a, i), fall) < 7);
      if (back < -130) m.tally.run = 0;
    }
    throttle(0.8);
  } else if (m.stage === "melee") {
    // Whoever is on a friend's tail first, then the nearest; round again when he gets too close.
    const by = foes(m)
        .filter((q) => q.kind !== "triplane")
        .sort((x, y) => apart(x, own) - (x.onTail ? 400 : 0) - apart(y, own) + (y.onTail ? 400 : 0))[0],
      d = by ? apart(by, own) : 0;
    if (!by) return c;
    if (m.tally.away || d < 45) {
      m.tally.away ||= g.tick;
      look({ yaw: own.yaw + 0.5, pitch: own.y < 420 ? 0.35 : 0 });
      if (d > 170 || g.tick - m.tally.away > 90) delete m.tally.away;
    } else {
      const mark = d < 300 ? lead(own, own, by) : by,
        way = toward(own, mark);
      look({ yaw: way.yaw, pitch: Math.max(-0.7, Math.min(0.6, way.pitch)) });
      c.fire = d < 260 && Math.abs(angleDelta(own.yaw, way.yaw)) < 0.045 && Math.abs(own.pitch - way.pitch) < 0.05;
    }
    throttle(0.95);
  } else if (m.stage === "home") {
    // Round to the west of the field if need be, then in over the grass with the engine shut.
    const d = flat(own, aerodrome),
      glide = own.y - aerodrome.y;
    if (a.fire?.left) {
      // Straight on for home while somebody is out on the wing.
      look({ yaw: own.yaw + Math.max(-0.12, Math.min(0.12, angleDelta(own.yaw, toward(own, aerodrome).yaw))), pitch: 0.02 });
      throttle(0.9);
    } else if (a.ground) {
      look({ yaw: own.yaw, pitch: 0 });
      throttle(0);
    } else if (d < 760 || m.tally.gliding) {
      m.tally.gliding = 1;
      const edge = { x: aerodrome.x + 150, y: aerodrome.y + 2, z: aerodrome.z },
        past = own.x < edge.x + 20;
      look(past ? { yaw: -Math.PI / 2, pitch: glide > 9 ? -0.16 : -0.05 } : along(own, edge));
      throttle(glide < 60 ? 0 : 0.3);
      // Come in too high: round again.
      if (own.x < aerodrome.x - 200) delete m.tally.gliding;
    } else {
      look(along(own, { x: aerodrome.x + 700, y: aerodrome.y + 150, z: aerodrome.z }));
      if (own.x < aerodrome.x + 400) look(along(own, { x: aerodrome.x + 900, y: aerodrome.y + 160, z: aerodrome.z + 500 }));
      throttle(0.9);
    }
  }
  return c;
}
