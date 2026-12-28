// The scripted man, in either seat of the Dawn Patrol's machine.
import { angleDelta, turnToward } from "../../awareness";
import { idle, type Command } from "../../command";
import type { V3 } from "../../engine/vec";
import { aerodrome, foeField, parkedAt, tunnelAt } from "../../flight/land";
import { toward } from "../../flight/model";
import type { Soldier } from "../../sim-types";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { FlightCrew, MissionState, Plane } from "../types";
import { isAce } from "./ace";
import { fieldMark } from "./airfield";
import { apart, flat, lead } from "./planes";
import { balloonsUp, carAt, crewOf, flyingCrews, foes, planeOf, trainMark } from "./state";
import { patrolRules as R } from "./rules";
import { blocked } from "./seats";
import { bombFall } from "./targets";

/** What the scripted man would do in this one's seat: for tests, and for a page that plays itself. */
export function crewBySelf(g: Game, p: Soldier): Command | undefined {
  const m = g.mission,
    c = crewOf(m, p.id),
    own = m && planeOf(m, c);
  if (!m || !c || !p.aloft) return undefined;
  // Without a machine there is nothing to do but wait.
  if (!own) return { ...idle(), yaw: p.yaw, firstPerson: true };
  return p.id === c.pilot ? flyBySelf(g, m, c, own) : gunBySelf(g, m, c, own, p);
}

function gunBySelf(g: Game, m: MissionState, a: FlightCrew, own: Plane, p: Soldier): Command {
  const air = m.air!,
    c: Command = { ...idle(), yaw: p.yaw + own.turn, pitch: p.pitch, firstPerson: true };
  const eye = { x: p.x, y: p.y + 1.6, z: p.z },
    near = foes(m)
      .map((q) => ({ q, d: apart(q, eye) }))
      .filter(({ d }) => d < 300)
      .sort((x, y) => x.d - y.d)[0];
  const up = balloonsUp(air)
    .map((q) => ({ q, d: apart(q, eye) }))
    .filter(({ d }) => d < 230)
    .sort((x, y) => x.d - y.d)[0];
  const wagon = m.stage === "train" ? trainMark(air) : undefined,
    car = wagon === undefined ? undefined : carAt(air, wagon),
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
/** The other crew's machine is on fire or hardly flying, and there is an enemy about to keep off it. */
const escorts = (m: MissionState, a: FlightCrew, own: Plane) =>
  m.stage === "home" &&
  !a.fire &&
  !a.engine &&
  !a.ground &&
  flyingCrews(m).some(({ c, own: she }) => c !== a && !!(c.fire || c.engine) && apart(she, own) < 1200) &&
  foes(m).some((q) => m.tally[`flees${q.id}`] === undefined && apart(q, own) < 900);
const along = (from: V3, to: V3, drop = 0) => {
  const w = toward(from, to);
  return { yaw: w.yaw, pitch: Math.max(-0.55, Math.min(0.45, w.pitch + drop)) };
};
/** Flies her well enough to get the job done, for a player who has taken the gun, and to try the mission out. */
function flyBySelf(g: Game, m: MissionState, a: FlightCrew, own: Plane): Command {
  const air = m.air!,
    { auto } = a,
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
  if (air.rails) {
    look({ yaw: own.yaw, pitch: 0 });
    return c;
  }
  if (a.ground && m.stage !== "home") {
    look({ yaw: aerodrome.start.yaw, pitch: a.speed > 23 ? 0.2 : 0 });
    throttle(1);
    return c;
  }
  // A player on the gun behind a scripted pilot is flown round things rather than at them.
  const human = !!m.crewmen?.includes(a.pilot) && g.humanPlayerIds.includes(a.gunner),
    other = flyingCrews(m).find((q) => q.c !== a)?.own;
  if (m.stage === "takeoff" || m.stage === "cross") {
    look({ yaw: aerodrome.start.yaw, pitch: 0.28 });
    throttle(1);
  } else if (m.stage === "balloons") {
    // The nearest, unless the other crew is on it.
    const up = balloonsUp(air).sort((x, y) => flat(x, own) - flat(y, own)),
      q = up.find((b) => !other || flat(b, own) < flat(b, other)) ?? up.at(-1);
    if (!q) return c;
    const d = flat(q, own),
      way = toward(own, q);
    if (human && d < 260) {
      // Round it at a distance the gun can use, and a little above.
      const out = Math.max(-0.7, Math.min(0.7, (120 - d) / 60));
      look({ yaw: way.yaw - Math.PI / 2 + -out, pitch: Math.max(-0.3, Math.min(0.3, (q.y + 18 - own.y) / 90)) });
      throttle(0.6);
    } else if (auto.away) {
      // Past it: out again before he comes round for another go.
      look({ yaw: own.yaw, pitch: Math.max(-0.2, Math.min(0.3, (q.y + 40 - own.y) / 100)) });
      if (d > 330 || g.tick - auto.away > 240) delete auto.away;
      throttle(1);
    } else {
      look(along(own, q));
      if (d < 55) {
        auto.away = g.tick;
        c.yaw = way.yaw + 0.6;
        c.pitch = 0.3;
      }
      c.fire = d < 330 && Math.abs(angleDelta(own.yaw, way.yaw)) < 0.045 && Math.abs(own.pitch - way.pitch) < 0.05;
      throttle(0.9);
    }
  } else if (m.stage === "train" || m.stage === "field") {
    // Up behind it, low and level along the line of them, and round again.
    const at = trainMark(air),
      stands = fieldMark(air, own),
      // Down the rows from whichever end he is at, and straight on once he is on his way.
      south = auto.run ? Math.cos(own.yaw) < 0 : own.z < foeField.z;
    if (at === undefined && !stands) return c;
    const q = at === undefined ? { ...stands!, yaw: south ? Math.PI : 0 } : carAt(air, at),
      n = { x: Math.sin(q.yaw), z: -Math.cos(q.yaw) },
      // How far behind it he is, and how far to its right.
      back = (q.x - own.x) * n.x + (q.z - own.z) * n.z,
      aside = -(own.x - q.x) * n.z + (own.z - q.z) * n.x;
    const level = (ahead: number) => ({ x: q.x + n.x * ahead, y: q.y + 85, z: q.z + n.z * ahead });
    if (!auto.run) {
      look(along(own, level(stands ? -400 : -520)));
      if (back > (stands ? 250 : 330) && Math.abs(aside) < 260) auto.run = true;
    } else {
      look(along(own, level(180 - Math.max(0, back))));
      // The guns at its tail first, if they can be shot away on the way in.
      const way = toward(own, { ...q, y: q.y + 2 });
      if (air.train[0] > 0 && back > 150 && back < 380) {
        look(way);
        c.fire = Math.abs(angleDelta(own.yaw, way.yaw)) < 0.04 && Math.abs(own.pitch - way.pitch) < 0.04;
      }
      const fall = bombFall(own, air);
      c.grenade =
        air.train.some((hp, i) => hp > 0 && air.line.at[i] < tunnelAt && flat(carAt(air, i), fall) < 7) ||
        air.parked.some((hp, i) => hp > 0 && flat(parkedAt(i), fall) < 11);
      if (back < -130) delete auto.run;
    }
    throttle(0.8);
  } else if (m.stage === "melee" || escorts(m, a, own)) {
    // Whoever is on a friend's tail first, then the nearest; round again when he gets too close.
    const by = foes(m)
        .filter((q) => (m.stage === "home" || !isAce(q)) && m.tally[`flees${q.id}`] === undefined)
        .sort((x, y) => apart(x, own) - (x.onTail ? 400 : 0) - apart(y, own) + (y.onTail ? 400 : 0))[0],
      d = by ? apart(by, own) : 0;
    if (!by) return c;
    if (auto.away || d < 45) {
      auto.away ||= g.tick;
      look({ yaw: own.yaw + 0.5, pitch: own.y < 420 ? 0.35 : 0 });
      if (d > 170 || g.tick - auto.away > 90) delete auto.away;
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
    } else if (d < 760 || auto.gliding) {
      auto.gliding = true;
      const edge = { x: aerodrome.x + 150, y: aerodrome.y + 2, z: aerodrome.z },
        past = own.x < edge.x + 20;
      look(past ? { yaw: -Math.PI / 2, pitch: glide > 9 ? -0.16 : -0.05 } : along(own, edge));
      throttle(glide < 60 ? 0 : 0.3);
      // Come in too high: round again.
      if (own.x < aerodrome.x - 200) delete auto.gliding;
    } else {
      look(along(own, { x: aerodrome.x + 700, y: aerodrome.y + 150, z: aerodrome.z }));
      if (own.x < aerodrome.x + 400) look(along(own, { x: aerodrome.x + 900, y: aerodrome.y + 160, z: aerodrome.z + 500 }));
      throttle(0.9);
    }
  }
  return c;
}
