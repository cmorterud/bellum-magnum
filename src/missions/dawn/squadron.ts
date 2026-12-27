// The rest of the squadron in the Dawn Patrol: five more Bristol Fighters. They
// take off with the players and cross the lines with them, all of it on rails
// but for a little room in the pilot's place; then they stay about overhead,
// go for the enemy, and can be lost.
import { angleDelta } from "../../awareness";
import type { Command } from "../../command";
import { aerodrome, landHeight } from "../../flight/land";
import { handling, toward, type Flying } from "../../flight/model";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { FlightCrew, MissionState, Plane } from "../types";
import { comeHome } from "./fire";
import { hunt } from "./foes";
import { advance, apart, burst, falls, flat, flying, mate, newPlane, news } from "./planes";
import { crewPlanes, flyingCrews, foes, mates } from "./state";
import { patrolRules as R, rails, slots } from "./rules";

type Place = { right: number; up: number; back: number };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const start = aerodrome.start;
// Where the leader stands on the grass, so that the players' machine is where the map has always had it.
const front = { x: start.x + slots[1].back, z: start.z - slots[1].right };
const numbers = Object.keys(slots).map(Number);

/** A place kept beside another machine, as the world has it. */
function beside(p: Pick<Plane, "x" | "y" | "z" | "yaw">, s: Place) {
  const c = Math.cos(p.yaw),
    n = Math.sin(p.yaw);
  return { x: p.x + c * s.right - n * s.back, y: p.y + s.up, z: p.z + n * s.right + c * s.back };
}
/** All six of them; the players then take the ones they fly (seats.ts). */
export function musterSquadron(g: Game, m: MissionState) {
  for (const id of numbers) {
    const at = beside({ ...front, y: aerodrome.y + 1.75, yaw: start.yaw }, { ...slots[id], up: 0 });
    m.planes!.push(newPlane(id, "friends", "brisfit", { ...at, yaw: start.yaw }, R.mateHp, g.tick));
    m.tally[`speed${id}`] = 0;
  }
}
/** Seconds since the players' go began; less than nothing while the match is still being introduced. */
export const patrolSeconds = (m: Pick<MissionState, "began">, tick: number) => (m.began ? (tick - m.began) / 30 : -1);
/** When each machine starts to roll: the leader, then the players, then the rest. */
const rollsAt = (id: number) => rails.roll + rails.apart * (id === 2 ? 0 : id === 1 ? 1 : id - 1);

/** Holds a machine in its place beside another that is flying: `f` is flown a tick on. */
function keep(p: Plane, f: Flying, by: Plane, bySpeed: number, s: Place) {
  const to = beside(by, s),
    dx = to.x - p.x,
    dz = to.z - p.z,
    n = Math.sin(by.yaw),
    c = Math.cos(by.yaw),
    along = dx * n - dz * c,
    right = dx * c + dz * n;
  f.throttle = 0.7;
  const speed = bySpeed + clamp(along * 0.3, -9, 10);
  f.speed += clamp(speed - f.speed, -0.25, 0.25);
  return {
    yaw: by.yaw + by.turn * 12 + clamp(right / 85, -0.55, 0.55),
    pitch: clamp(by.pitch + clamp((to.y - p.y) / 70, -0.3, 0.35), -0.4, 0.45),
  };
}
/** One of them on the grass, or just off it: his turn to roll, then up. */
function rollOut(g: Game, m: MissionState, p: { id: number }, f: Flying) {
  const go = patrolSeconds(m, g.tick) >= rollsAt(p.id);
  f.throttle = go ? 1 : 0.12;
  if (!go) f.speed = 0;
  return { yaw: start.yaw, pitch: f.speed > 24 ? 0.24 : 0 };
}
const low = (p: Pick<Plane, "x" | "y" | "z">) => p.y < landHeight(p.x, p.z) + 14;
const leads = (m: MissionState) => (mates(m).find((p) => !crewPlanes.includes(p.id)) ?? mates(m)[0]) as Plane | undefined;

/** The leader finds the way; the enemy and the lines wait along it. */
function guide(g: Game, m: MissionState, p: Plane, f: Flying) {
  const t = m.tally,
    leg = t.leg ?? 0,
    to = rails.way[leg];
  if (f.ground || low(p)) return rollOut(g, m, p, f);
  if (flat(to, p) < 90) {
    t.leg = leg + 1;
    if (t.leg >= rails.way.length) letGo(g, m);
  }
  const way = toward(p, rails.way[Math.min(t.leg ?? 0, rails.way.length - 1)]);
  f.throttle = 0.8;
  f.speed += clamp(rails.cruise - f.speed, -0.12, 0.12);
  // A wide turn, so that five more can come round with him.
  return { yaw: p.yaw + clamp(angleDelta(p.yaw, way.yaw), -0.24, 0.24), pitch: clamp(way.pitch, -0.2, 0.26) };
}
/** Over the lines: he waves them off, and every machine is its own pilot's. */
export function letGo(g: Game, m: MissionState) {
  const a = m.air!;
  if (!a.rails) return;
  a.rails = false;
  for (const { c, own } of flyingCrews(m)) Object.assign(c, { drift: { side: 0, up: 0 }, aim: { yaw: own.yaw, pitch: 0 }, throttle: 0.85 });
  m.tally.freed = g.tick;
  const by = leads(m);
  if (by) burst(g, "green", by);
  news(g, "free");
}
/** A machine of the players' in its place, on the grass and in the air. */
export function rideRails(g: Game, m: MissionState, a: FlightCrew, own: Plane) {
  const by = leads(m),
    f = flying(own, a.speed, a.throttle, a.ground);
  if (!by) {
    letGo(g, m);
    return;
  }
  const s = slots[own.id],
    aim =
      f.ground || low(own)
        ? rollOut(g, m, own, f)
        : keep(own, f, by, m.tally[`speed${by.id}`], { right: s.right + a.drift.side, up: s.up + a.drift.up, back: s.back });
  advance(own, f, aim, "brisfit", g.tick);
  a.speed = f.speed;
  a.ground = !!f.ground;
  a.throttle = patrolSeconds(m, g.tick) < rails.swing ? 0 : f.throttle;
}
/** What the pilot's keys do there: a little to either side, and up and down. */
export function drift(a: FlightCrew, own: Plane, c: Pick<Command, "x" | "z" | "yaw">) {
  if (low(own)) return;
  // The keys are a soldier's own forward and right, turned by where he looks.
  const n = Math.sin(c.yaw),
    k = Math.cos(c.yaw),
    ahead = c.x * n - c.z * k,
    right = c.x * k + c.z * n,
    step = rails.drift / 30;
  if (Math.abs(right) > 0.2) a.drift.side = clamp(a.drift.side + Math.sign(right) * step, -rails.side, rails.side);
  if (Math.abs(ahead) > 0.2) a.drift.up = clamp(a.drift.up + Math.sign(ahead) * step * 0.7, -rails.height, rails.height);
}
/** The leader's lights: up to start, and again when they are over. */
export function signals(g: Game, m: MissionState) {
  const p = leads(m);
  if (p && m.stage === "takeoff" && m.began && g.tick - m.began === Math.round(rails.light * 30)) burst(g, "green", p);
}

// Over the players and to either side of them, clear of both their guns.
const overhead: Record<number, Place> = {
  1: { right: 105, up: 62, back: 46 },
  2: { right: -70, up: 42, back: -10 },
  3: { right: -105, up: 62, back: 46 },
  4: { right: 105, up: 62, back: 46 },
  5: { right: 72, up: 42, back: -10 },
  6: { right: 0, up: 84, back: 96 },
};
export function flySquadron(g: Game, m: MissionState) {
  const t = m.tally,
    a = m.air!,
    // With two crews up they share themselves out between them.
    up = flyingCrews(m),
    home = up.find(({ c }) => c.landed !== undefined),
    wanted = foes(m),
    met = new Set<Plane>();
  if (m.result === "won" && home && comeHome(g, m, home.own)) return;
  let helpers = onDifficulty(g, R.helps);
  for (const p of m.planes!.filter((q) => q.side === "friends")) {
    if (p.down !== undefined) {
      falls(g, m, p);
      continue;
    }
    const s = `speed${p.id}`,
      f = flying(p, t[s], 0.8, !t[`up${p.id}`]);
    const lead = leads(m)!,
      by = up.length ? up[p.id % up.length] : undefined,
      own = by?.own ?? p;
    let aim: { yaw: number; pitch: number };
    if (a.rails)
      aim = p === lead ? guide(g, m, p, f) : f.ground || low(p) ? rollOut(g, m, p, f) : keep(p, f, lead, t[`speed${lead.id}`], slots[p.id]);
    else {
      const chased = wanted.some((q) => q.prey === p.id && q.onTail !== undefined);
      // One of them to an enemy who is after somebody else, and never more at it than the level allows.
      const quarry = chased || helpers <= 0 ? undefined : wanted.find((q) => q.prey !== p.id && !met.has(q));
      if (quarry) {
        helpers--;
        met.add(quarry);
        hunt(g, m, p, quarry, t[`speed${quarry.id}`] ?? 45, {
          turns: 0.9,
          gain: 14,
          rest: 90,
          spread: 0.03,
          damage: R.mateRound,
          actor: mate,
          sticks: true,
        });
        continue;
      }
      if (chased) {
        // He throws her about, and hopes for help.
        const jink = Math.sin(g.tick / 26 + p.id * 2);
        aim = { yaw: p.yaw + jink * 0.9, pitch: clamp((own.y + 30 - p.y) / 160 + Math.sin(g.tick / 19 + p.id) * 0.2, -0.3, 0.3) };
        const back = angleDelta(p.yaw, toward(p, own).yaw);
        if (flat(p, own) > 350) aim.yaw = p.yaw + clamp(back, -0.9, 0.9);
      } else aim = station(m, p, f, own, by?.c);
    }
    advance(p, f, aim, "brisfit", g.tick);
    t[s] = f.speed;
    if (!f.ground) t[`up${p.id}`] = 1;
  }
}
/** With nobody to fight he keeps over the players, or over the field while they land. */
function station(m: MissionState, p: Plane, f: Flying, own: Plane, c?: FlightCrew) {
  const landing = c?.ground || (m.stage === "home" && flat(own, aerodrome) < 700),
    to = landing
      ? {
          x: aerodrome.x + Math.sin(p.at / 200 + p.id * 1.26) * 330,
          y: aerodrome.y + 130 + p.id * 14,
          z: aerodrome.z - Math.cos(p.at / 200 + p.id * 1.26) * 330,
        }
      : beside(own, overhead[p.id]);
  if (!landing && apart(to, p) < 160 && Math.abs(angleDelta(p.yaw, own.yaw)) < 1) return keep(p, f, own, c?.speed ?? 45, overhead[p.id]);
  const way = toward(p, to),
    floor = landHeight(p.x, p.z) + 45;
  // Left behind, he opens her up.
  const speed = landing ? 44 : Math.min(handling.brisfit.top + 12, (c?.speed ?? 45) + 14);
  f.speed += clamp(speed - f.speed, -0.2, 0.2);
  return { yaw: way.yaw, pitch: p.y < floor ? 0.35 : clamp(way.pitch, -0.3, 0.35) };
}
