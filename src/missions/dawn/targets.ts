// What rounds and bombs do in the Dawn Patrol: to balloons, the winches that
// haul them down, wagons, gun posts and machines in the air.
import type { V3 } from "../../engine/vec";
import { airGuns, balloonSites, landHeight, trainCars } from "../../flight/land";
import type { Game } from "../../simulation";
import type { AirState, MissionState, Plane } from "../types";
import { shaken } from "./foes";
import { burst, enemy, flat, hurt, mate, news, shownAt, sights, struck } from "./planes";
import { foes } from "./state";
import { patrolRules as R } from "./rules";

export function rounds(g: Game, m: MissionState, own: Plane) {
  const a = m.air!;
  for (const b of g.projectiles) {
    if (b.remaining <= 0) continue;
    if (b.actor === enemy) {
      if (a.hp > 0 && struck(b, own, R.planeSize)) {
        hurt(g, m, b.damage ?? 1);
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
    // Into the ground: a gun crew or a wagon in the way of it has it.
    const floor = landHeight(s.x, s.z);
    if (b.remaining > 0 && s.y < floor + 0.3) {
      b.remaining = 0;
      airGuns.forEach((q, i) => {
        if (a.guns[i] > 0 && flat(q, s) < 4.5) a.guns[i] -= 12;
      });
      balloonSites.forEach((q, i) => {
        if (flat(q, s) < 5) hitWinch(g, a, i, 12);
      });
    } else if (b.remaining > 0 && s.y < floor + 4)
      trainCars.forEach((q, i) => {
        if (b.remaining > 0 && a.train[i] > 0 && Math.abs(s.x - q.x) < 3 && Math.abs(s.z - q.z) < 6) {
          b.remaining = 0;
          hitWagon(g, m, i, 3);
        }
      });
  }
}
function hitWinch(g: Game, a: AirState, i: number, amount: number) {
  if (a.winches[i] <= 0) return;
  a.winches[i] = Math.max(0, a.winches[i] - amount);
  if (a.winches[i] > 0) return;
  burst(g, "crash", { ...balloonSites[i], y: landHeight(balloonSites[i].x, balloonSites[i].z) });
  if (a.balloons[i].burnt === undefined) news(g, "winch");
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
  g.emit(q.kind === "triplane" ? { type: "mission", phase: "air", news: "aceDown" } : { type: "mission", phase: "downedScout" });
}
function hitWagon(g: Game, m: MissionState, i: number, amount: number) {
  const a = m.air!;
  if (a.train[i] <= 0) return;
  a.train[i] -= amount;
  if (a.train[i] > 0) return;
  a.train[i] = 0;
  burst(g, "wagon", trainCars[i]);
  // Shells go up, and take the next wagon with them a moment later.
  if (!trainCars[i].engine) m.tally[`chain${i}`] = g.tick + 20 + Math.floor(g.random() * 25);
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
    trainCars.forEach((q, i) => {
      const d = Math.max(0, Math.hypot(Math.max(0, Math.abs(b.x - q.x) - 1.5), Math.max(0, Math.abs(b.z - q.z) - 5)));
      if (d < R.bombReach) hitWagon(g, m, i, 110 * (1 - d / R.bombReach) + 10);
    });
  }
  for (let i = 0; i < a.train.length; i++)
    if (m.tally[`chain${i}`] && g.tick >= m.tally[`chain${i}`]) {
      delete m.tally[`chain${i}`];
      for (const j of [i - 1, i + 1]) if (a.train[j] > 0) hitWagon(g, m, j, 60);
    }
}
export function drop(g: Game, m: MissionState, own: Plane) {
  const a = m.air!;
  if (a.bombs <= 0 || a.ground || g.tick < (m.tally.bombAt ?? 0)) return;
  a.bombs--;
  m.tally.bombAt = g.tick + R.bombEvery;
  a.falling.push({
    id: ++m.tally.dropped || (m.tally.dropped = 1),
    x: own.x,
    y: own.y - 1.4,
    z: own.z,
    vx: own.vx * 30,
    vy: own.vy * 30,
    vz: own.vz * 30,
  });
}
/** Where a bomb let go now would fall. */
export function bombFall(own: Pick<Plane, "x" | "y" | "z" | "vx" | "vy" | "vz">): V3 {
  let y = own.y - 1.4,
    vy = own.vy * 30;
  let x = own.x,
    z = own.z;
  for (let i = 0; i < 400 && y > landHeight(x, z); i++) {
    vy -= 9.81 / 15;
    x += own.vx * 2;
    y += vy / 15;
    z += own.vz * 2;
  }
  return { x, y: landHeight(x, z), z };
}
