// What rounds and bombs do in the Dawn Patrol: to balloons, the winches that
// haul them down, wagons, gun posts and machines in the air.
import type { V3 } from "../../engine/vec";
import { airGuns, balloonSites, landHeight } from "../../flight/land";
import type { Game } from "../../simulation";
import type { AirState, FlightCrew, MissionState, Plane } from "../types";
import { aceDown, isAce } from "./ace";
import { bombField, shotField } from "./airfield";
import { shaken } from "./foes";
import { burst, enemy, flat, hurt, mate, news, shownAt, sights, struck } from "./planes";
import { carAt, flyingCrews, foes } from "./state";
import { patrolRules as R } from "./rules";
import { hitWagon } from "./train";

export function rounds(g: Game, m: MissionState) {
  const a = m.air!,
    up = flyingCrews(m);
  for (const b of g.projectiles) {
    if (b.remaining <= 0) continue;
    if (b.actor === enemy) {
      const hit = up.find(({ c, own }) => c.hp > 0 && struck(b, own, R.planeSize));
      if (hit) {
        hurt(g, m, hit.c, b.damage ?? 1);
        b.remaining = 0;
        burst(g, "hit", b);
      }
      continue;
    }
    // A round just fired is still at the muzzle.
    if (b.bornAt === g.tick) continue;
    const sight = sights.get(b),
      s = sight ? { x: b.x + sight.dx, y: b.y + sight.dy, z: b.z + sight.dz, vx: b.vx, vy: b.vy, vz: b.vz } : b;
    for (const q of b.actor === mate ? [] : a.balloons)
      if (q.burnt === undefined && struck(s, q, R.balloonSize)) {
        q.hp -= b.damage ?? 5;
        b.remaining = 0;
        burst(g, "hit", b);
        if (q.hp <= 0) burnBalloon(g, m, q);
        break;
      }
    if (b.remaining > 0)
      for (const q of foes(m)) {
        const seen = sight ? shownAt(m, q, g.tick - sight.lag) : q;
        if (!struck(s, seen, R.planeSize)) continue;
        q.hp = (q.hp ?? 0) - (b.damage ?? 5);
        b.remaining = 0;
        // The splinters fly from him, wherever he has got to.
        burst(g, "hit", q);
        if (q.hp <= 0) downed(g, m, q, b.actor);
        if (b.actor !== mate) shaken(g, m, q);
        break;
      }
    // Into the train or the ground: a wagon or a gun crew in the way of it has it.
    const floor = landHeight(s.x, s.z);
    if (b.remaining > 0 && s.y < floor + 6) {
      const i = a.train.findIndex((hp, k) => hp > 0 && through(s, carAt(a, k)));
      if (i >= 0) {
        b.remaining = 0;
        burst(g, "hit", b);
        hitWagon(g, m, i, R.train.round);
      }
    }
    if (b.remaining > 0 && s.y < floor + 2.6 && shotField(g, m, s)) {
      b.remaining = 0;
      burst(g, "hit", b);
    }
    if (b.remaining > 0 && s.y < floor + 0.3) {
      b.remaining = 0;
      airGuns.forEach((q, i) => {
        if (a.guns[i] > 0 && flat(q, s) < 4.5) a.guns[i] -= 12;
      });
      balloonSites.forEach((q, i) => {
        if (flat(q, s) < 5) hitWinch(g, a, i, 12);
      });
    }
  }
}
/** How far a place is beside a wagon and beyond its ends, from the middle of it. */
function beside(q: { x: number; z: number }, car: { x: number; z: number; yaw: number }) {
  const dx = q.x - car.x,
    dz = q.z - car.z,
    sin = Math.sin(car.yaw),
    cos = Math.cos(car.yaw);
  return { side: Math.abs(dx * cos + dz * sin), along: Math.abs(dx * sin - dz * cos) };
}
/** Whether a round went through a wagon on its way here since the last tick. */
function through(s: V3 & { vx: number; vy: number; vz: number }, car: ReturnType<typeof carAt>) {
  for (let back = 0; back < 1; back += 0.2) {
    const k = back / 30,
      at = { x: s.x - s.vx * k, z: s.z - s.vz * k },
      up = s.y - s.vy * k - car.y,
      off = beside(at, car);
    if (up > -0.5 && up < 4.4 && off.side < 2.2 && off.along < 6) return true;
  }
  return false;
}
function hitWinch(g: Game, a: AirState, i: number, amount: number) {
  if (a.winches[i] <= 0) return;
  a.winches[i] = Math.max(0, a.winches[i] - amount);
  if (a.winches[i] > 0) return;
  burst(g, "crash", { ...balloonSites[i], y: landHeight(balloonSites[i].x, balloonSites[i].z) });
  if (a.balloons.some((b) => b.id === i && b.burnt === undefined)) news(g, "winch");
}
function burnBalloon(g: Game, m: MissionState, q: AirState["balloons"][number]) {
  q.hp = 0;
  q.burnt = g.tick;
  burst(g, "balloon", q);
  m.tally.score += 1;
}
function downed(g: Game, m: MissionState, q: Plane, by: number) {
  q.hp = 0;
  q.down = g.tick;
  m.tally.down = (m.tally.down ?? 0) + 1;
  // What each of the players shot down, for the page at the end; the squadron's own are theirs.
  if (by >= 0) {
    m.tally.kills++;
    m.tally[`by${by}`] = (m.tally[`by${by}`] ?? 0) + 1;
  }
  burst(g, "plane", q);
  if (isAce(q)) aceDown(g, m);
  else g.emit({ type: "mission", phase: "downedScout" });
}
export function bombs(g: Game, m: MissionState) {
  const a = m.air!;
  for (const b of [...a.falling]) {
    b.vy -= 9.81 / 30;
    b.x += b.vx / 30;
    b.y += b.vy / 30;
    b.z += b.vz / 30;
    if (b.y > landHeight(b.x, b.z)) continue;
    a.falling = a.falling.filter((q) => q !== b);
    b.y = landHeight(b.x, b.z);
    burst(g, "bomb", b);
    airGuns.forEach((q, i) => {
      if (flat(q, b) < R.bombReach * 0.8) a.guns[i] = 0;
    });
    balloonSites.forEach((q, i) => {
      if (flat(q, b) < R.bombReach) hitWinch(g, a, i, R.winchHp);
    });
    bombField(g, m, b);
    a.train.forEach((_, i) => {
      const off = beside(b, carAt(a, i)),
        d = Math.hypot(Math.max(0, off.side - 1.5), Math.max(0, off.along - 5));
      if (d < R.bombReach) hitWagon(g, m, i, 110 * (1 - d / R.bombReach) + 10);
    });
  }
}
export function drop(g: Game, m: MissionState, c: FlightCrew, own: Plane) {
  if (c.bombs <= 0 || c.ground || g.tick < c.bombAt) return;
  c.bombs--;
  c.bombAt = g.tick + R.bombEvery;
  m.air!.falling.push({
    id: ++m.tally.dropped || (m.tally.dropped = 1),
    x: own.x,
    y: own.y - 1.4,
    z: own.z,
    vx: own.vx * 30,
    vy: own.vy * 30,
    vz: own.vz * 30,
  });
}
/**
 * Where a bomb let go now would fall. With the train near, drawn back by as far as
 * that will have run by then: a mark on a wagon now is a bomb on it.
 */
export function bombFall(own: Pick<Plane, "x" | "y" | "z" | "vx" | "vy" | "vz">, a?: AirState): V3 {
  let y = own.y - 1.4,
    vy = own.vy * 30;
  let x = own.x,
    z = own.z;
  let i = 0;
  for (; i < 400 && y > landHeight(x, z); i++) {
    vy -= 9.81 / 15;
    x += own.vx * 2;
    y += vy / 15;
    z += own.vz * 2;
  }
  if (a) {
    let near = 260;
    const fell = { x, z };
    a.train.forEach((hp, k) => {
      const q = carAt(a, k),
        d = hp > 0 ? flat(q, fell) : near;
      if (d >= near) return;
      near = d;
      x = fell.x - (Math.sin(q.yaw) * a.line.speed[k] * i) / 15;
      z = fell.z + (Math.cos(q.yaw) * a.line.speed[k] * i) / 15;
    });
  }
  return { x, y: landHeight(x, z), z };
}
